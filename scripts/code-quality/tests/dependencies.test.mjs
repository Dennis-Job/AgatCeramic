import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectFrontend } from '../frontend.mjs'
import { forbiddenDependency } from '../dependencies.mjs'
import { compareFindings } from '../analyze.mjs'

const shared = 'frontend/client/app/components/ui/UiFixture.vue'

test('static, type-only, re-export, dynamic import and require obey identical boundaries', () => {
  const variants = [
    "import type { Item } from '~/features/catalog/types/item'",
    "export { Item } from '@/features/catalog/types/item'",
    "const load = () => import('../../features/catalog/types/item')",
    "const item = require('~~/app/features/catalog/types/item')",
    "type Item = import('@@/app/features/catalog/types/item').Item",
    "import Item = require('~/features/catalog/types/item')",
  ]
  for (const statement of variants) {
    const findings = inspectFrontend(
      shared,
      `<script setup lang="ts">\n${statement}\n</script>`,
    ).findings
    assert.equal(findings.length, 1, statement)
    assert.equal(findings[0].blocking, true)
    assert.match(findings[0].subject, /^frontend\/client\/app\/features\//)
  }
})

test('Vue external script src is checked', () => {
  const findings = inspectFrontend(
    shared,
    '<script src="~/features/catalog/runtime.ts"></script>',
  ).findings
  assert.equal(findings[0].blocking, true)
})

test('old forbidden edges are debt, new edges block even alongside existing debt', () => {
  const old = inspectFrontend(
    'frontend/shared/example.ts',
    "import { ref } from 'vue'",
  ).findings
  const shifted = inspectFrontend(
    'frontend/shared/example.ts',
    "\n\nimport { ref } from 'vue'",
  ).findings
  assert.equal(compareFindings(old, shifted).introduced.length, 0)
  const current = inspectFrontend(
    'frontend/shared/example.ts',
    "import { ref } from 'vue'; import { app } from '../client/app/app'",
  ).findings
  assert.equal(
    compareFindings(old, current).introduced.filter((item) => item.blocking)
      .length,
    1,
  )
})

test('separate applications, pure shared runtime and service/component boundaries', () => {
  assert.ok(
    forbiddenDependency(
      'frontend/admin/src/utils/test.ts',
      '../../../client/app/components/ui/UiButton.vue',
    ),
  )
  assert.ok(forbiddenDependency('frontend/shared/test.ts', '#imports'))
  assert.ok(
    forbiddenDependency(
      'frontend/client/app/services/api.ts',
      '../components/ui/UiButton.vue',
    ),
  )
  assert.equal(
    forbiddenDependency(
      'frontend/admin/src/features/pages/components/Editor.vue',
      '../../homepage/services/api',
    ),
    null,
  )
  assert.equal(
    forbiddenDependency(
      'frontend/admin/src/features/pages/components/Editor.vue',
      '../../homepage/types/home',
    ),
    null,
  )
  assert.equal(
    forbiddenDependency(
      'frontend/client/app/features/catalog/components/Item.vue',
      '~/components/ui/UiButton.vue',
    ),
    null,
  )
  assert.equal(
    forbiddenDependency(
      'frontend/admin/src/utils/phone.ts',
      '../../../shared/phone',
    ),
    null,
  )
})

test('known framework/state/HTTP imports and business stores cannot enter pure shared layers', () => {
  for (const dependency of [
    'pinia',
    'vue-router',
    'ofetch',
    'axios',
    '@vueuse/core',
    '#components',
  ]) {
    assert.ok(
      forbiddenDependency('frontend/shared/example.ts', dependency),
      dependency,
    )
  }
  assert.ok(
    forbiddenDependency(
      'frontend/client/app/components/ui/UiFixture.vue',
      '~/stores/cart',
    ),
  )
})

test('domain editor reuse across Admin features requires review rather than automatic rejection', () => {
  const source =
    '<script setup lang="ts">import Editor from "../../media/components/MediaImageEditor.vue"</script>'
  const findings = inspectFrontend(
    'frontend/admin/src/features/pages/components/Editor.vue',
    source,
  ).findings
  assert.equal(findings[0].rule, 'dependency.review')
  assert.equal(findings[0].blocking, false)
})

test('comment text, strings and calls without import arguments do not create edges', () => {
  assert.deepEqual(
    inspectFrontend(
      'frontend/shared/test.ts',
      `// import { x } from 'vue'\nconst text = "import('vue')"; require();`,
    ).findings,
    [],
  )
})
