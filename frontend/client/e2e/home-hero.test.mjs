import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextTick } from 'vue'
import { heroEnvironment, slides } from './fixtures/home-hero-harness.mjs'

function playing(environment, count) {
  assert.equal(environment.timers.size, count, 'countdown timers')
  assert.equal(environment.frames.size, count, 'progress frames')
}

test('autoplay changes at 6500 ms, updates progress and wraps around', async (t) => {
  const env = heroEnvironment(t)
  const { state, progress } = env.mount()
  playing(env, 1)
  await env.tick(2000)
  assert.equal(state.activeIndex.value, 0)
  assert.equal(progress.at(-1), 2000 / 6500)
  await env.tick(4499)
  assert.equal(state.activeIndex.value, 0)
  await env.tick(1)
  assert.equal(state.activeIndex.value, 1)
  assert.equal(progress.at(-1), 0)
  playing(env, 1)
  await env.tick(6500)
  assert.equal(state.activeIndex.value, 2)
  await env.tick(6500)
  assert.equal(state.activeIndex.value, 0)
  playing(env, 1)
})

for (const reason of ['pointer', 'focus', 'visibility']) {
  test(`${reason} pauses progress and resumes the remaining 4500 ms`, async (t) => {
    const env = heroEnvironment(t)
    const { state, progress } = env.mount()
    await env.tick(2000)
    if (reason === 'pointer') state.onPointerEnter({ pointerType: 'mouse' })
    if (reason === 'focus') state.isFocusInside.value = true
    if (reason === 'visibility') await env.visibility(false)
    playing(env, 0)
    const pausedProgress = progress.at(-1)
    const writes = progress.length
    await env.tick(20_000)
    assert.equal(state.activeIndex.value, 0)
    assert.equal(progress.length, writes)
    assert.equal(pausedProgress, 1 - 4500 / 6500)
    if (reason === 'pointer') state.onPointerLeave({ pointerType: 'mouse' })
    if (reason === 'focus') state.onFocusOut({ relatedTarget: null })
    if (reason === 'visibility') await env.visibility(true)
    playing(env, 1)
    await env.tick(4499)
    assert.equal(state.activeIndex.value, 0)
    await env.tick(1)
    assert.equal(state.activeIndex.value, 1)
  })
}

test('all pause reasons must clear; moving focus within the hero keeps the pause', async (t) => {
  const env = heroEnvironment(t)
  const { state } = env.mount()
  await env.tick(1500)
  state.onPointerEnter({ pointerType: 'pen' })
  state.isFocusInside.value = true
  await env.visibility(false)
  state.onPointerLeave({ pointerType: 'pen' })
  playing(env, 0)
  await env.visibility(true)
  const child = new Node()
  state.onFocusOut({
    relatedTarget: child,
    currentTarget: { contains: () => true },
  })
  playing(env, 0)
  await env.tick(20_000)
  assert.equal(state.activeIndex.value, 0)
  state.onFocusOut({
    relatedTarget: child,
    currentTarget: { contains: () => false },
  })
  playing(env, 1)
  await env.tick(4999)
  assert.equal(state.activeIndex.value, 0)
  await env.tick(1)
  assert.equal(state.activeIndex.value, 1)
})

test('touch does not pause autoplay and manual selection resets the countdown while paused', async (t) => {
  const env = heroEnvironment(t)
  const { state, progress } = env.mount()
  state.onPointerEnter({ pointerType: 'touch' })
  state.onPointerLeave({ pointerType: 'touch' })
  await env.tick(6500)
  assert.equal(state.activeIndex.value, 1)
  state.isFocusInside.value = true
  state.selectSlide(-1)
  assert.equal(state.activeIndex.value, 2)
  assert.equal(progress.at(-1), 0)
  playing(env, 0)
  await env.tick(10_000)
  state.onFocusOut({ relatedTarget: null })
  await env.tick(6499)
  assert.equal(state.activeIndex.value, 2)
  await env.tick(1)
  assert.equal(state.activeIndex.value, 0)
})

test('dynamic reduced motion cancels resources and restarts a full countdown after every pause clears', async (t) => {
  const env = heroEnvironment(t)
  const { state, progress } = env.mount()
  await env.tick(2000)
  await env.reducedMotion(true)
  playing(env, 0)
  assert.equal(progress.at(-1), 0)
  await env.tick(20_000)
  assert.equal(state.activeIndex.value, 0)
  state.selectSlide(1)
  assert.equal(state.activeIndex.value, 1)
  state.isFocusInside.value = true
  await env.reducedMotion(false)
  playing(env, 0)
  state.onFocusOut({ relatedTarget: null })
  playing(env, 1)
  await env.tick(6499)
  assert.equal(state.activeIndex.value, 1)
  await env.tick(1)
  assert.equal(state.activeIndex.value, 2)
})

for (const options of [{ reducedMotion: true }, { visible: false }]) {
  test(`initial ${JSON.stringify(options)} prevents autoplay until enabled`, async (t) => {
    const env = heroEnvironment(t, options)
    const { state } = env.mount()
    playing(env, 0)
    await env.tick(20_000)
    assert.equal(state.activeIndex.value, 0)
    await env.reducedMotion(false)
    await env.visibility(true)
    playing(env, 1)
    await env.tick(6500)
    assert.equal(state.activeIndex.value, 1)
  })
}

test('empty, single and changing slide lists own resources only when needed', async (t) => {
  const env = heroEnvironment(t)
  const { state, props, progress } = env.mount([])
  playing(env, 0)
  state.selectSlide(1)
  assert.equal(state.activeSlide.value, undefined)
  props.slides = slides.slice(0, 1)
  await nextTick()
  playing(env, 0)
  await env.tick(20_000)
  assert.equal(state.activeIndex.value, 0)
  props.slides = slides
  await nextTick()
  playing(env, 1)
  await env.tick(6500)
  assert.equal(state.activeIndex.value, 1)
  await env.tick(2000)
  props.slides = [...slides, { ...slides[0], id: 4 }]
  await nextTick()
  assert.equal(state.activeIndex.value, 1)
  assert.equal(progress.at(-1), 0)
  await env.tick(6499)
  assert.equal(state.activeIndex.value, 1)
  await env.tick(1)
  assert.equal(state.activeIndex.value, 2)
  props.slides = slides.slice(0, 2)
  await nextTick()
  assert.equal(state.activeIndex.value, 0)
  playing(env, 1)
  props.slides = slides.slice(0, 1)
  await nextTick()
  playing(env, 0)
  props.slides = []
  await nextTick()
  assert.equal(state.activeSlide.value, undefined)
  playing(env, 0)
})

test('replacing slides without changing their count preserves the active index and remaining time', async (t) => {
  const env = heroEnvironment(t)
  const { state, props } = env.mount()
  state.selectSlide(1)
  await env.tick(2000)
  props.slides = slides.map((slide) => ({
    ...slide,
    title: `${slide.title} updated`,
  }))
  await nextTick()
  assert.equal(state.activeSlide.value.title, 'Slide 2 updated')
  playing(env, 1)
  await env.tick(4499)
  assert.equal(state.activeIndex.value, 1)
  await env.tick(1)
  assert.equal(state.activeIndex.value, 2)
})

for (const paused of [false, true]) {
  test(`unmount ${paused ? 'paused' : 'playing'} clears timers, frames and listeners; remount owns one set`, async (t) => {
    const env = heroEnvironment(t)
    for (let visit = 0; visit < 2; visit++) {
      const { state, props, progress, unmount } = env.mount()
      assert.equal(env.document.listeners.size, 1)
      assert.equal(env.motion.listeners.size, 1)
      playing(env, 1)
      await env.tick(2000)
      if (paused) state.onPointerEnter({ pointerType: 'mouse' })
      unmount()
      playing(env, 0)
      assert.equal(env.document.listeners.size, 0)
      assert.equal(env.motion.listeners.size, 0)
      const writes = progress.length
      props.slides = slides.slice(0, 2)
      await env.visibility(false)
      await env.visibility(true)
      await env.reducedMotion(true)
      await env.reducedMotion(false)
      await env.tick(20_000)
      assert.equal(state.activeIndex.value, 0)
      assert.equal(progress.length, writes)
      playing(env, 0)
    }
  })
}
