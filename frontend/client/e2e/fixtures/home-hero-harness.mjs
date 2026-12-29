import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { compileScript, parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import * as Vue from 'vue'

// Compile the actual setup, including its watchers and lifecycle hooks. Template
// events and DOM refs are covered separately by home-hero.spec.ts in Chromium.
const filename = new URL(
  '../../app/features/home/components/HomeHero.vue',
  import.meta.url,
)
const { descriptor } = parse(readFileSync(filename, 'utf8'))
const script = compileScript(descriptor, { id: 'home-hero-test' })
const { outputText } = ts.transpileModule(script.content, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
})
const require = createRequire(import.meta.url)
const imports = (name) =>
  name.endsWith('.vue') ? { default: {} } : require(name)
const autoImports = {
  ref: Vue.ref,
  computed: Vue.computed,
  watch: Vue.watch,
  onMounted: Vue.onMounted,
  onUnmounted: Vue.onUnmounted,
  useSiteHeaderAreaHeight: () => Vue.ref(104),
}
const exports = {}
new Function('require', 'exports', ...Object.keys(autoImports), outputText)(
  imports,
  exports,
  ...Object.values(autoImports),
)
const HomeHero = exports.default
const renderer = Vue.createRenderer({
  createComment: () => ({}),
  insert() {},
  remove() {},
  parentNode: () => null,
  nextSibling: () => null,
})

export const slides = [1, 2, 3].map((id) => ({
  id,
  title: `Slide ${id}`,
  eyebrow: `Collection ${id}`,
  description: '',
  image: null,
  imageAlt: '',
  linkUrl: '/catalog',
  linkLabel: 'Catalog',
}))

function eventTarget(type) {
  const listeners = new Set()
  return {
    listeners,
    addEventListener(eventType, listener) {
      assert.equal(eventType, type)
      assert.equal(listeners.has(listener), false, 'duplicate listener')
      listeners.add(listener)
    },
    removeEventListener(eventType, listener) {
      assert.equal(eventType, type)
      assert.equal(listeners.delete(listener), true, 'unknown listener')
    },
    dispatch(event) {
      for (const listener of listeners) listener(event)
    },
  }
}

export function heroEnvironment(
  t,
  { reducedMotion = false, visible = true } = {},
) {
  const cleanup = []
  const apps = []
  t.after(() => {
    for (const unmount of apps) unmount()
    for (const restore of cleanup) restore()
  })
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 })
  t.mock.method(performance, 'now', () => Date.now())
  const schedule = globalThis.setTimeout
  const cancel = globalThis.clearTimeout
  const timers = new Set()
  const frames = new Set()
  t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
    const id = schedule(() => {
      timers.delete(id)
      callback()
    }, delay)
    timers.add(id)
    return id
  })
  t.mock.method(globalThis, 'clearTimeout', (id) => {
    timers.delete(id)
    cancel(id)
  })
  const document = {
    ...eventTarget('visibilitychange'),
    visibilityState: visible ? 'visible' : 'hidden',
  }
  const motion = { ...eventTarget('change'), matches: reducedMotion }
  const globals = {
    document,
    window: {
      matchMedia(query) {
        assert.equal(query, '(prefers-reduced-motion: reduce)')
        return motion
      },
    },
    Node: class {},
    requestAnimationFrame(callback) {
      const id = schedule(() => {
        frames.delete(id)
        callback(performance.now())
      }, 16)
      frames.add(id)
      return id
    },
    cancelAnimationFrame(id) {
      frames.delete(id)
      cancel(id)
    },
  }
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    cleanup.push(() => {
      if (previous) Object.defineProperty(globalThis, name, previous)
      else delete globalThis[name]
    })
  }

  return {
    timers,
    frames,
    document,
    motion,
    async tick(ms) {
      t.mock.timers.tick(ms)
      await Vue.nextTick()
    },
    async visibility(visible) {
      document.visibilityState = visible ? 'visible' : 'hidden'
      document.dispatch()
      await Vue.nextTick()
    },
    async reducedMotion(matches) {
      motion.matches = matches
      motion.dispatch({ matches })
      await Vue.nextTick()
    },
    mount(initialSlides = slides) {
      const props = Vue.reactive({ slides: initialSlides })
      const progress = []
      let state
      const app = renderer.createApp({
        setup() {
          state = HomeHero.setup(props, { expose() {} })
          state.progressFill.value = {
            style: {
              setProperty: (_name, value) => progress.push(Number(value)),
            },
          }
          return () => null
        },
      })
      app.mount({})
      let mounted = true
      const unmount = () => {
        if (mounted) app.unmount()
        mounted = false
      }
      apps.push(unmount)
      return { state, props, progress, unmount }
    },
  }
}
