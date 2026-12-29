import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectFrontend, sourceParts } from '../frontend.mjs'
import { compareFindings } from '../analyze.mjs'

const modulePath =
  'frontend/client/app/features/catalog/composables/useExample.ts'
const branchy = (count) =>
  `export function example(value: number) {\n${Array.from({ length: count }, (_, i) => `if (value === ${i}) return ${i};`).join('\n')}\nreturn value;\n}`

test('new complexity and worsened old complexity are advisory; line shifts retain identity', () => {
  const old = inspectFrontend(modulePath, branchy(11)).findings
  const shifted = inspectFrontend(modulePath, `\n\n${branchy(11)}`).findings
  assert.equal(compareFindings(old, shifted).introduced.length, 0)
  const added = compareFindings([], old).introduced
  assert.equal(added[0].metrics.complexity, 12)
  assert.equal(added[0].blocking, false)
  assert.equal(
    compareFindings(old, inspectFrontend(modulePath, branchy(12)).findings)
      .introduced[0].worsened,
    true,
  )
})

test('outer function complexity excludes nested functions and declarative types/config', () => {
  const source = `export function outer() { ${branchy(15).replace('export ', '')}; return example; }`
  const findings = inspectFrontend(modulePath, source).findings
  assert.equal(findings.length, 1)
  assert.match(findings[0].subject, /outer \/ example/)
  const declarative = `export type Options = { ${Array.from({ length: 60 }, (_, i) => `value${i}?: boolean`).join('; ')} };\nexport const config = { title: 'if && ? for', values: [1, 2, 3] }`
  assert.deepEqual(inspectFrontend(modulePath, declarative).findings, [])
})

test('expression-bodied and block-bodied arrows include their root decision', () => {
  const expression =
    Array.from({ length: 10 }, (_, i) => `value === ${i} ? ${i} : `).join('') +
    'value'
  for (const body of [expression, `{ return ${expression}; }`]) {
    const findings = inspectFrontend(
      modulePath,
      `export const choose = (value: number) => ${body}`,
    ).findings
    assert.equal(findings[0].metrics.complexity, 11)
  }
})

test('length and composable thresholds are separate signals', () => {
  const source = `export function longFunction() {\n${'doWork();\n'.repeat(42)}}\n${'// documentation\n'.repeat(160)}`
  const findings = inspectFrontend(modulePath, source).findings
  assert.deepEqual(findings.map((item) => item.rule).sort(), [
    'composable.lines',
    'function.review',
  ])
})

test('Vue SFC blocks retain source lines and styles/template are not TypeScript', () => {
  const source = `<template>\n<div>{{ label ? 'if &&' : 'else' }}</div>\n</template>\n<script setup lang="ts">\n${branchy(11)}\n</script>\n<style scoped>\n.a { color: red; }\n</style>`
  const { findings, parts } = inspectFrontend(
    'frontend/client/app/components/ui/UiFixture.vue',
    source,
  )
  assert.deepEqual(
    parts.map((item) => item.name),
    ['script-setup', 'template', 'style-0'],
  )
  assert.equal(findings.length, 1)
  assert.equal(findings[0].line, 5)
  assert.equal(parts[1].extension, 'html')
  assert.equal(parts[2].extension, 'css')
})

test('Vue file, Nuxt page and setup size signals include block breakdown', () => {
  const source = `<template>\n<div />\n</template>\n<script setup lang="ts">\n${'// explanation\n'.repeat(160)}</script>\n<style scoped>\n${'.a { color: red; }\n'.repeat(160)}</style>`
  const findings = inspectFrontend(
    'frontend/client/app/pages/fixture.vue',
    source,
  ).findings
  assert.deepEqual(
    findings.map((item) => item.rule),
    ['vue.lines', 'vue.setup.lines'],
  )
  assert.match(
    findings[0].message,
    /150 lines; script-setup:.*template:.*style-0:/,
  )
})

test('invalid TS and Vue fail explicitly', () => {
  assert.throws(
    () => inspectFrontend(modulePath, 'export const value = ;'),
    /useExample.ts:/,
  )
  assert.throws(
    () => sourceParts('Broken.vue', '<template><div></template>'),
    /Broken.vue/,
  )
})
