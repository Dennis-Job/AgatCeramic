import { reactive, shallowRef, toRefs } from 'vue'
import type {
  PageRequest,
  PaginatedResponse,
  PaginationMeta,
} from '../services/pagination'
import { usePaginatedCollection } from './usePaginatedCollection'

type ActivityLoader<T> = (
  id: number,
  request: PageRequest,
) => Promise<PaginatedResponse<T>>

type ActivityComment = { id: number; created_at: string; body: string }

function compareComments(
  left: ActivityComment,
  right: ActivityComment,
): number {
  return (
    Date.parse(left.created_at) - Date.parse(right.created_at) ||
    left.id - right.id
  )
}

async function findCommentPage<T extends ActivityComment>(
  load: (page: number) => Promise<PaginatedResponse<T>>,
  startPage: number,
  comment: T,
): Promise<PaginatedResponse<T>> {
  let page = startPage
  let lower = 1
  let upper = Infinity
  while (true) {
    const response = await load(page)
    const { data, meta } = response
    upper = Math.min(upper, meta.last_page)
    if (page > meta.last_page) {
      page = meta.last_page
      continue
    }

    const first = data[0]
    const last = data.at(-1)
    if (!first || !last || data.some(({ id }) => id === comment.id))
      return response

    // The API orders by creation time and ID. Later comments can already
    // occupy a new last page by the time the POST response reaches the client.
    if (compareComments(comment, first) < 0) upper = page - 1
    else if (compareComments(comment, last) > 0) lower = page + 1
    else return response
    if (lower > upper) return response
    page = Math.ceil((lower + upper) / 2)
  }
}

export type RecordActivityPage<T> = {
  items: T[]
  pagination: PaginationMeta | null
  loading: boolean
  error: string
  goToPage: (page: number) => Promise<void>
  reload: () => Promise<PaginatedResponse<T> | null>
}

export type RecordCommentsPage<T> = RecordActivityPage<T> & {
  savedComment: T | null
}

function useActivityPage<T>(
  getRecordId: () => number | undefined,
  getPage: ActivityLoader<T>,
  errorMessage: string,
) {
  const collection = usePaginatedCollection<T>(errorMessage)

  function fetch(
    id: number,
    page = collection.pagination.value?.current_page ?? 1,
  ) {
    return getPage(id, { page, perPage: 25 })
  }

  async function goToPage(page: number): Promise<void> {
    const id = getRecordId()
    if (id !== undefined && !collection.loading.value)
      await collection.load(page, (requestedPage) => fetch(id, requestedPage))
  }

  return {
    fetch,
    replacePage: collection.replacePage,
    load: collection.load,
    view: reactive({
      items: collection.items,
      pagination: collection.pagination,
      loading: collection.loading,
      error: collection.error,
      goToPage,
      reload: collection.reload,
    }) as RecordActivityPage<T>,
  }
}

export function useRecordActivity<THistory, TComment extends ActivityComment>(
  getRecordId: () => number | undefined,
  getHistory: ActivityLoader<THistory>,
  getComments: ActivityLoader<TComment>,
) {
  const history = useActivityPage(
    getRecordId,
    getHistory,
    'Не удалось загрузить историю статусов.',
  )
  const comments = useActivityPage(
    getRecordId,
    getComments,
    'Не удалось загрузить комментарии.',
  )
  const savedComment = shallowRef<TComment | null>(null)

  function fetchSnapshot(id: number) {
    return Promise.all([history.fetch(id), comments.fetch(id)])
  }

  function replaceSnapshot(
    snapshot?: Awaited<ReturnType<typeof fetchSnapshot>>,
  ): void {
    history.replacePage(snapshot?.[0])
    comments.replacePage(snapshot?.[1])
    savedComment.value = null
  }

  async function showComment(id: number, comment: TComment): Promise<void> {
    savedComment.value = comment
    const knownLastPage = comments.view.pagination?.last_page ?? 1
    const response = await comments.load(knownLastPage, (page) =>
      findCommentPage(
        (requestedPage) => comments.fetch(id, requestedPage),
        page,
        comment,
      ),
    )
    if (response) savedComment.value = null
  }

  return {
    history: history.view,
    comments: reactive({
      ...toRefs(comments.view),
      savedComment,
      async goToPage(page: number) {
        savedComment.value = null
        await comments.view.goToPage(page)
      },
      async reload() {
        const response = await comments.view.reload()
        if (response) savedComment.value = null
        return response
      },
    }) as RecordCommentsPage<TComment>,
    fetchSnapshot,
    replaceSnapshot,
    showComment,
  }
}
