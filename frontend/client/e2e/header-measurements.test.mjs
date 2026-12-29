import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createRenderer,
  createSSRApp,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useSiteHeaderMeasurements } from '../app/composables/useSiteHeaderMeasurements.ts'
import { useSiteHeaderHeight } from '../app/composables/useSiteHeaderHeight.ts'
import { useSiteHeaderAreaHeight } from '../app/composables/useSiteHeaderAreaHeight.ts'

Object.assign(globalThis, {
  ref,
  watch,
  onMounted,
  onUnmounted,
  useSiteHeaderHeight,
  useSiteHeaderAreaHeight,
})

function sharedState() {
  const state = new Map()
  globalThis.useState = (key, initial) => {
    if (!state.has(key)) state.set(key, ref(initial()))
    return state.get(key)
  }
  return state
}

test('SSR keeps the shared defaults, local geometry and separate request state without browser globals', async () => {
  for (let request = 0; request < 2; request++) {
    const state = sharedState()
    const app = createSSRApp({
      setup() {
        const measurements = useSiteHeaderMeasurements()
        assert.equal(measurements.headerBottom.value, 0)
        assert.equal(measurements.scrolled.value, false)
        assert.equal(measurements.desktopViewport.value, false)
        return () => null
      },
    })
    await renderToString(app)
    assert.equal(state.get('site-header-height').value, 0)
    assert.equal(state.get('site-header-area-height').value, 104)
    state.get('site-header-height').value = 92
    state.get('site-header-area-height').value = 170
  }
})

test('mount, geometry changes, late topbar refs and remount own exactly one set of subscriptions', async () => {
  const listeners = new Map()
  const observers = []
  let width = 1024
  let height = 64
  let bottom = 104
  globalThis.window = {
    scrollY: 0,
    matchMedia: () => ({ matches: width <= 1024 }),
    addEventListener(event, callback, options) {
      assert.equal(listeners.has(event), false)
      if (event === 'scroll') assert.equal(options.passive, true)
      listeners.set(event, callback)
    },
    removeEventListener(event, callback) {
      assert.equal(listeners.get(event), callback)
      listeners.delete(event)
    },
  }
  globalThis.ResizeObserver = class {
    targets = new Set()
    constructor(callback) {
      this.callback = callback
      observers.push(this)
    }
    observe(element, options) {
      assert.equal(options.box, 'border-box')
      this.targets.add(element)
    }
    disconnect() {
      this.targets.clear()
    }
  }
  const renderer = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    parentNode: () => null,
    nextSibling: () => null,
  })

  try {
    for (let mount = 0; mount < 2; mount++) {
      const state = sharedState()
      let measurements
      const app = renderer.createApp({
        setup() {
          measurements = useSiteHeaderMeasurements()
          measurements.header.value = {
            getBoundingClientRect: () => ({ height, bottom }),
          }
          return () => null
        },
      })
      width = 1024
      height = 64
      bottom = 104
      window.scrollY = 0
      app.mount({})
      const observer = observers.at(-1)
      assert.equal(listeners.size, 2)
      assert.equal(observer.targets.size, 1)
      assert.equal(state.get('site-header-area-height').value, 64)
      assert.equal(measurements.desktopViewport.value, false)

      measurements.topbar.value = {
        getBoundingClientRect: () => ({ height: 40 }),
      }
      await nextTick()
      const oldTopbar = measurements.topbar.value
      assert.equal(observer.targets.size, 2)
      assert.equal(state.get('site-header-area-height').value, 104)
      measurements.topbar.value = {
        getBoundingClientRect: () => ({ height: 78 }),
      }
      await nextTick()
      assert.equal(observer.targets.has(oldTopbar), false)
      assert.equal(state.get('site-header-area-height').value, 142)

      window.scrollY = 10
      bottom = 94
      listeners.get('scroll')()
      assert.equal(measurements.scrolled.value, false)
      window.scrollY = 11
      bottom = 93
      listeners.get('scroll')()
      assert.equal(measurements.scrolled.value, true)
      assert.equal(measurements.headerBottom.value, 93)
      assert.equal(state.get('site-header-area-height').value, 142)

      height = 92
      bottom = 92
      observer.callback()
      assert.equal(state.get('site-header-height').value, 92)
      assert.equal(state.get('site-header-area-height').value, 170)
      width = 1025
      listeners.get('resize')()
      assert.equal(measurements.desktopViewport.value, true)
      measurements.topbar.value = null
      await nextTick()
      assert.equal(observer.targets.size, 1)
      assert.equal(state.get('site-header-area-height').value, 92)

      app.unmount()
      assert.equal(listeners.size, 0)
      assert.equal(observer.targets.size, 0)
      measurements.topbar.value = oldTopbar
      await nextTick()
      assert.equal(observer.targets.size, 0)
      assert.equal(state.get('site-header-area-height').value, 92)
    }
  } finally {
    delete globalThis.window
    delete globalThis.ResizeObserver
  }
})
