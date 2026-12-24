import { effectScope } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { CheckCircle2 } from '@lucide/vue'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { useFileImport } from '../src/features/products/composables/useFileImport'
import ProductPriceStatusImportWorkspace from '../src/features/products/components/ProductPriceStatusImportWorkspace.vue'
import ProductGroupImportWorkspace from '../src/features/products/components/ProductGroupImportWorkspace.vue'
import * as products from '../src/features/products/services/products'
import { useProductPriceStatusImport } from '../src/features/products/composables/useProductPriceStatusImport'
import { useProductGroupImport } from '../src/features/products/composables/useProductGroupImport'
import { calculateImportProgress } from '../src/features/products/utils/importProgress'
import type { ProductImport } from '../src/features/products/types/product.types'
import {
  PRODUCT_IMAGE_IMPORT_MAX_BYTES,
  PRODUCT_IMPORT_MAX_BYTES,
  validateXlsxImport,
  validateZipImport,
} from '../src/features/products/validation/importFiles'

type TestJob = {
  id: number
  status: 'pending' | 'processing' | 'completed' | 'failed'
}

vi.mock('../src/features/products/services/products', () => ({
  uploadProductPriceStatusImport: vi.fn(),
  getProductPriceStatusImport: vi.fn(),
  getProductPriceStatusImportErrors: vi.fn(),
  getProductPriceStatusTemplate: vi.fn(),
  uploadProductGroupImport: vi.fn(),
  getProductGroupImport: vi.fn(),
  getProductGroupImportErrors: vi.fn(),
  getProductGroupImportTemplate: vi.fn(),
}))

const pendingJob = {
  id: 1,
  status: 'pending',
  total_rows: 0,
  processed_rows: 0,
  updated_rows: 0,
  failed_rows: 0,
  has_error_file: false,
} as ProductImport

for (const scenario of [
  {
    name: 'prices',
    component: ProductPriceStatusImportWorkspace,
    upload: products.uploadProductPriceStatusImport,
    status: products.getProductPriceStatusImport,
  },
  {
    name: 'groups',
    component: ProductGroupImportWorkspace,
    upload: products.uploadProductGroupImport,
    status: products.getProductGroupImport,
  },
]) {
  describe(`${scenario.name} Excel workspace`, () => {
    test.each([
      { status: 'completed', failed_rows: 0, title: 'Обработка завершена' },
      {
        status: 'completed',
        failed_rows: 1,
        title: 'Обработка завершена с ошибками',
      },
    ] as const)(
      'preserves $title and the selected filename',
      async (outcome) => {
        vi.mocked(scenario.upload).mockResolvedValue(pendingJob)
        vi.mocked(scenario.status).mockResolvedValue({
          ...pendingJob,
          ...outcome,
          processed_rows: 3,
          total_rows: 3,
          updated_rows: 2,
        })
        const wrapper = mount(scenario.component, {
          global: { stubs: { teleport: true } },
        })
        const input = wrapper.get('input[type="file"]')
        Object.defineProperty(input.element, 'files', {
          value: [new File(['xlsx'], 'catalog.xlsx')],
        })
        await input.trigger('change')
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(wrapper.text()).toContain(outcome.title)
        expect(wrapper.text()).toContain('catalog.xlsx')
        expect(wrapper.text()).toContain('Изменено: 2. Ошибок:')
        wrapper.unmount()
      },
    )

    test.each([
      { failed_rows: 0, has_error_file: true },
      { failed_rows: 2, has_error_file: false },
    ])(
      'failed jobs use the report flag ($has_error_file) and never show success',
      async (outcome) => {
        vi.mocked(scenario.upload).mockResolvedValue(pendingJob)
        vi.mocked(scenario.status).mockResolvedValue({
          ...pendingJob,
          ...outcome,
          status: 'failed',
          error_message: 'Обработка остановлена.',
        })
        const wrapper = mount(scenario.component, {
          global: { stubs: { teleport: true } },
        })
        try {
          const input = wrapper.get('input[type="file"]')
          Object.defineProperty(input.element, 'files', {
            value: [new File(['xlsx'], 'catalog.xlsx')],
          })
          await input.trigger('change')
          await wrapper.get('form').trigger('submit')
          await flushPromises()
          expect(wrapper.text()).toContain('Обработка не завершена')
          expect(wrapper.text()).toContain('Обработка остановлена.')
          expect(wrapper.findComponent(CheckCircle2).exists()).toBe(false)
          const report = wrapper
            .findAll('button')
            .find((button) =>
              button.text().includes('Скачать Excel с ошибками'),
            )
          expect(Boolean(report)).toBe(outcome.has_error_file)
        } finally {
          wrapper.unmount()
        }
      },
    )
  })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('import progress for Excel and ZIP', () => {
  test.each([
    { status: undefined, total: 0, processed: 0, progress: 0 },
    { status: 'pending', total: 0, processed: 0, progress: undefined },
    { status: 'processing', total: 0, processed: 0, progress: undefined },
    { status: 'processing', total: 3, processed: 1, progress: 33 },
    { status: 'processing', total: 3, processed: 5, progress: 100 },
    { status: 'failed', total: 5, processed: 2, progress: 40 },
    { status: 'completed', total: 0, processed: 0, progress: 100 },
  ] as const)(
    'shows $progress for $status with $processed of $total',
    ({ status, processed, total, progress }) => {
      expect(calculateImportProgress(status, processed, total)).toBe(progress)
      expect(
        calculateImportProgress(status, processed, total, true),
      ).toBeUndefined()
    },
  )
})

for (const scenario of [
  {
    name: 'prices',
    useImport: useProductPriceStatusImport,
    getTemplate: products.getProductPriceStatusTemplate,
    getErrors: products.getProductPriceStatusImportErrors,
  },
  {
    name: 'groups',
    useImport: useProductGroupImport,
    getTemplate: products.getProductGroupImportTemplate,
    getErrors: products.getProductGroupImportErrors,
  },
]) {
  test(`${scenario.name} downloads its own template and available report, and recovers after failure`, async () => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:test'),
      revokeObjectURL: vi.fn(),
    })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      () => undefined,
    )
    const template = vi.mocked(scenario.getTemplate).mockResolvedValue({
      blob: new Blob(['template']),
      filename: 'template.xlsx',
    })
    const report = vi
      .mocked(scenario.getErrors)
      .mockRejectedValueOnce(new Error('Ошибка отчёта.'))
      .mockResolvedValueOnce({
        blob: new Blob(['errors']),
        filename: 'errors.xlsx',
      })
    const scope = effectScope()
    const workflow = scope.run(() => scenario.useImport(vi.fn()))!
    try {
      await workflow.downloadTemplate()
      expect(template).toHaveBeenCalledOnce()
      expect(workflow.notice.value).not.toBe('')
      workflow.result.value = {
        ...pendingJob,
        status: 'failed',
        has_error_file: false,
      }
      await workflow.downloadTemplate(true)
      expect(report).not.toHaveBeenCalled()
      workflow.result.value = {
        ...pendingJob,
        status: 'failed',
        has_error_file: true,
      }
      await workflow.downloadTemplate(true)
      expect(workflow.error.value).toBe('Ошибка отчёта.')
      expect(workflow.downloading.value).toBe(false)
      await workflow.downloadTemplate(true)
      expect(workflow.error.value).toBe('')
      expect(workflow.notice.value).toBe('Отчёт с ошибками скачан.')
      expect(report).toHaveBeenLastCalledWith(1)
    } finally {
      scope.stop()
    }
  })
}

describe('product import file validation', () => {
  test('accepts XLSX up to the configured limit and rejects other or oversized files', () => {
    expect(validateXlsxImport(new File(['content'], 'catalog.XLSX'))).toBe('')
    expect(validateXlsxImport(new File(['content'], 'catalog.csv'))).toBe(
      'Прикрепите XLSX-файл размером не более 10 МБ.',
    )
    expect(
      validateXlsxImport(new File(['content'], 'catalog.xlsx'), 'Своя ошибка'),
    ).toBe('')

    const oversized = new File(['content'], 'catalog.xlsx')
    Object.defineProperty(oversized, 'size', {
      value: PRODUCT_IMPORT_MAX_BYTES + 1,
    })
    expect(validateXlsxImport(oversized, 'Своя ошибка')).toBe('Своя ошибка')
  })

  test('accepts ZIP by extension or MIME type and enforces the image archive limit', () => {
    expect(validateZipImport(new File(['content'], 'images.ZIP'))).toBe('')
    expect(
      validateZipImport(
        new File(['content'], 'images.bin', { type: 'application/zip' }),
      ),
    ).toBe('')
    expect(validateZipImport(new File(['content'], 'images.tar'))).toBe(
      'Прикрепите ZIP-архив размером не более 500 МБ.',
    )

    const oversized = new File(['content'], 'images.zip')
    Object.defineProperty(oversized, 'size', {
      value: PRODUCT_IMAGE_IMPORT_MAX_BYTES + 1,
    })
    expect(validateZipImport(oversized)).toBe(
      'Прикрепите ZIP-архив размером не более 500 МБ.',
    )
  })
})

describe('useFileImport', () => {
  test('ignores a download response after disposal', async () => {
    const deliver = vi.fn(() => 'blob:late')
    vi.stubGlobal('URL', { createObjectURL: deliver, revokeObjectURL: vi.fn() })
    let resolve!: (download: { blob: Blob; filename: string }) => void
    const scope = effectScope()
    const workflow = scope.run(() =>
      useFileImport<TestJob>({
        upload: vi.fn(),
        getStatus: vi.fn(),
        validate: () => '',
        uploadError: 'Ошибка',
        onCompleted: vi.fn(),
      }),
    )!
    const download = workflow.download(
      () =>
        new Promise((done) => {
          resolve = done
        }),
      'Скачано.',
      'Ошибка.',
    )
    scope.stop()
    resolve({ blob: new Blob(['report']), filename: 'errors.xlsx' })
    await download
    expect(deliver).not.toHaveBeenCalled()
    expect(workflow.notice.value).toBe('')
    expect(workflow.error.value).toBe('')
  })

  test.each(['pending', 'processing', 'completed', 'failed'] as const)(
    'does not resume work after disposal during a delayed %s upload',
    async (status) => {
      let resolve!: (job: TestJob) => void
      const getStatus = vi.fn(
        async () => ({ id: 8, status: 'completed' }) as TestJob,
      )
      const completed = vi.fn()
      const scope = effectScope()
      const workflow = scope.run(() =>
        useFileImport<TestJob>({
          upload: () =>
            new Promise((done) => {
              resolve = done
            }),
          getStatus,
          validate: () => '',
          uploadError: 'Ошибка',
          onCompleted: completed,
        }),
      )!
      workflow.selectFile(new File(['file'], 'import.xlsx'))
      const uploading = workflow.upload()
      scope.stop()
      resolve({ id: 8, status })
      await uploading
      await flushPromises()
      expect(workflow.result.value).toBeNull()
      expect(getStatus).not.toHaveBeenCalled()
      expect(completed).not.toHaveBeenCalled()
    },
  )

  test('deduplicates retries, clears the previous timer and stops polling after disposal', async () => {
    vi.useFakeTimers()
    let resolve!: (job: TestJob) => void
    const getStatus = vi
      .fn()
      .mockResolvedValueOnce({ id: 9, status: 'processing' })
      .mockImplementationOnce(
        () =>
          new Promise<TestJob>((done) => {
            resolve = done
          }),
      )
    const completed = vi.fn()
    const scope = effectScope()
    const workflow = scope.run(() =>
      useFileImport<TestJob>({
        upload: async () => ({ id: 9, status: 'pending' }),
        getStatus,
        validate: () => '',
        uploadError: 'Ошибка',
        onCompleted: completed,
      }),
    )!
    workflow.selectFile(new File(['file'], 'import.zip'))
    await workflow.upload()
    await flushPromises()
    const retry = workflow.poll(9)
    const duplicate = workflow.poll(9)
    await vi.advanceTimersByTimeAsync(1500)
    expect(getStatus).toHaveBeenCalledTimes(2)
    scope.stop()
    resolve({ id: 9, status: 'completed' })
    await Promise.all([retry, duplicate])
    await vi.advanceTimersByTimeAsync(3000)
    expect(workflow.result.value?.status).toBe('processing')
    expect(getStatus).toHaveBeenCalledTimes(2)
    expect(completed).not.toHaveBeenCalled()
  })

  test.each(['completed', 'failed'] as const)(
    'finishes a terminal upload response (%s) without polling again',
    async (status) => {
      const completed = vi.fn()
      const getStatus = vi.fn()
      const scope = effectScope()
      const workflow = scope.run(() =>
        useFileImport<TestJob>({
          upload: async () => ({ id: 9, status }),
          getStatus,
          validate: () => '',
          uploadError: 'Ошибка',
          onCompleted: completed,
        }),
      )!
      workflow.selectFile(new File(['file'], 'import.xlsx'))
      await workflow.upload()
      await workflow.poll(9)
      expect(completed).toHaveBeenCalledOnce()
      expect(getStatus).not.toHaveBeenCalled()
      scope.stop()
    },
  )

  test('uploads, polls to completion and emits completion outside the component', async () => {
    const upload = vi.fn(async (): Promise<TestJob> => ({
      id: 7,
      status: 'pending',
    }))
    const getStatus = vi.fn(async (): Promise<TestJob> => ({
      id: 7,
      status: 'completed',
    }))
    const completed = vi.fn()
    const scope = effectScope()
    const workflow = scope.run(() =>
      useFileImport({
        upload,
        getStatus,
        validate: () => '',
        uploadError: 'Ошибка загрузки.',
        onCompleted: completed,
        pollInterval: 1,
      }),
    )!

    const file = new File(['content'], 'products.xlsx')
    workflow.selectFile(file)
    await workflow.upload()

    await vi.waitFor(() => expect(workflow.finished.value).toBe(true))
    expect(upload).toHaveBeenCalledWith(file)
    expect(getStatus).toHaveBeenCalledWith(7)
    expect(completed).toHaveBeenCalledOnce()
    expect(workflow.busy.value).toBe(false)
    scope.stop()
  })

  test('keeps a pending job retryable after a polling error', async () => {
    const getStatus = vi
      .fn()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce({ id: 3, status: 'completed' } satisfies TestJob)
    const scope = effectScope()
    const workflow = scope.run(() =>
      useFileImport<TestJob>({
        upload: async () => ({ id: 3, status: 'pending' }),
        getStatus,
        validate: () => '',
        uploadError: 'Ошибка загрузки.',
        onCompleted: vi.fn(),
      }),
    )!

    workflow.selectFile(new File(['content'], 'products.xlsx'))
    await workflow.upload()
    await vi.waitFor(() => expect(workflow.pollingError.value).toBe(true))
    expect(workflow.result.value?.status).toBe('pending')
    expect(workflow.busy.value).toBe(true)

    await workflow.poll(3)
    expect(workflow.pollingError.value).toBe(false)
    expect(workflow.result.value?.status).toBe('completed')
    scope.stop()
  })

  test('stops before transport when validation fails', async () => {
    const upload = vi.fn()
    const scope = effectScope()
    const workflow = scope.run(() =>
      useFileImport<TestJob>({
        upload,
        getStatus: vi.fn(),
        validate: () => 'Некорректный файл.',
        uploadError: 'Ошибка загрузки.',
        onCompleted: vi.fn(),
      }),
    )!

    workflow.selectFile(new File(['content'], 'products.csv'))
    await workflow.upload()
    expect(workflow.error.value).toBe('Некорректный файл.')
    expect(upload).not.toHaveBeenCalled()
    scope.stop()
  })

  test('owns download state, browser delivery and notices', async () => {
    const createObjectURL = vi.fn(() => 'blob:test')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL })
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined)
    const scope = effectScope()
    const workflow = scope.run(() =>
      useFileImport<TestJob>({
        upload: vi.fn(),
        getStatus: vi.fn(),
        validate: () => '',
        uploadError: 'Ошибка загрузки.',
        onCompleted: vi.fn(),
      }),
    )!

    await workflow.download(
      async () => ({ blob: new Blob(['report']), filename: 'errors.xlsx' }),
      'Файл скачан.',
      'Не удалось скачать файл.',
    )

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    expect(workflow.notice.value).toBe('Файл скачан.')
    expect(workflow.downloading.value).toBe(false)
    scope.stop()
    vi.unstubAllGlobals()
  })
})
