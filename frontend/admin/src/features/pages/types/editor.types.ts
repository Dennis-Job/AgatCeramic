import type { Ref, ShallowUnwrapRef } from 'vue'

export type PageEditorBindings = {
  save: () => Promise<void>
  publish: () => Promise<void>
  dirty: Readonly<Ref<boolean>>
  pending: Readonly<Ref<boolean>>
  busy: Readonly<Ref<boolean>>
  resourceDirty: Ref<boolean>
}

export type PageEditorHandle = ShallowUnwrapRef<PageEditorBindings>

export type HomePageWorkspaceBindings = {
  editor: Ref<PageEditorHandle | null>
}

export type HomePageWorkspaceHandle =
  ShallowUnwrapRef<HomePageWorkspaceBindings>
