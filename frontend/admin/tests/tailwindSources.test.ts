// @vitest-environment node
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { build } from 'vite'
import { expect, test } from 'vitest'

const adminRoot = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(import.meta.url)

async function writeFixture(root: string, path: string, content: string) {
  const target = join(root, path)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, content)
}

async function buildCss(root: string) {
  const result = await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        tailwindcss: dirname(require.resolve('tailwindcss/package.json')),
      },
    },
    build: { write: false },
  })
  const outputs = Array.isArray(result) ? result : [result]
  const css = outputs.flatMap((output) => {
    if (!('output' in output))
      throw new Error('Expected a completed Vite build')
    return output.output.filter(
      (asset) => asset.type === 'asset' && asset.fileName.endsWith('.css'),
    )
  })
  expect(css).toHaveLength(1)
  const asset = css[0]!
  if (asset.type !== 'asset') throw new Error('Expected CSS asset')
  return String(asset.source)
}

async function createProductionSources(root: string) {
  await cp(join(adminRoot, 'src/styles'), join(root, 'src/styles'), {
    recursive: true,
  })
  await cp(
    join(adminRoot, 'src/assets/fonts'),
    join(root, 'src/assets/fonts'),
    {
      recursive: true,
    },
  )
  await writeFixture(
    root,
    'index.html',
    '<link rel="stylesheet" href="/src/styles/index.css"><div class="w-[12341px]"></div>',
  )
  await writeFixture(
    root,
    'src/Canary.vue',
    '<template><div class="w-[12342px]"></div></template>',
  )
  await writeFixture(
    root,
    'src/canary.ts',
    'export const width = "w-[12343px]"',
  )
  // Compose exposes Admin's ignore file but not the repository's parent ignore.
  await cp(join(adminRoot, '.gitignore'), join(root, '.gitignore'))
}

test('builds CSS only from production sources regardless of QA artifacts or parent ignores', async () => {
  const workspace = await mkdtemp(join(tmpdir(), 'admin-css-sources-'))
  const root = join(workspace, 'admin')
  try {
    await createProductionSources(root)
    const clean = await buildCss(root)
    for (const width of [12341, 12342, 12343]) {
      expect(clean).toContain(`width:${width}px`)
    }

    const artifactPaths = [
      '.tmp/qa.html',
      'test-results/error-context.md',
      'playwright-report/index.html',
      'tests/fixture.ts',
      'e2e/fixture.ts',
      'dev-e2e/fixture.ts',
      'notes.html',
    ]
    for (const [index, path] of artifactPaths.entries()) {
      await writeFixture(root, path, `w-[${12400 + index}px]`)
    }
    expect(await buildCss(root)).toBe(clean)
    await writeFixture(workspace, '.gitignore', '.tmp/\n')
    expect(await buildCss(root)).toBe(clean)
  } finally {
    await rm(workspace, { recursive: true, force: true })
  }
}, 30_000)
