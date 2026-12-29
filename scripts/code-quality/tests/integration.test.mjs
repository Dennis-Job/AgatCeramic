import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  readFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyze, compareFindings } from '../analyze.mjs'
import { readBase, readCurrent, resolveBase } from '../snapshots.mjs'

const cli = fileURLToPath(new URL('../check.mjs', import.meta.url))
const sample = (language) =>
  Array.from({ length: 12 }, (_, i) =>
    language === 'php'
      ? `$value${i} = transform(${i}, $source${i}, $target${i});`
      : `const value${i} = transform(${i}, source${i}, target${i});`,
  ).join('\n')

function temporary(t) {
  const directory = mkdtempSync(path.join(tmpdir(), 'agat-quality-test-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  return directory
}

test('new PHP and TS copies are found against unchanged sources; shifted clones remain existing', async (t) => {
  const directory = temporary(t)
  const base = new Map([
    ['backend/app/Support/A.php', `<?php\n${sample('php')}`],
    ['frontend/shared/a.ts', sample('ts')],
  ])
  const current = new Map([
    ...base,
    ['backend/app/Support/B.php', base.get('backend/app/Support/A.php')],
    ['frontend/shared/b.ts', base.get('frontend/shared/a.ts')],
  ])
  const before = await analyze(base, path.join(directory, 'before'))
  const after = await analyze(current, path.join(directory, 'after'))
  const copies = compareFindings(before, after).introduced.filter(
    (item) => item.rule === 'duplication.review',
  )
  assert.ok(copies.some((item) => item.file.endsWith('.php')))
  assert.ok(copies.some((item) => item.file.endsWith('.ts')))
  assert.ok(copies.every((item) => !item.blocking && item.line > 0))
  const shifted = new Map(
    [...current].map(([file, source]) => [
      file,
      `\n\n${source.replaceAll('\n', '\r\n')}`,
    ]),
  )
  const shiftedReport = await analyze(shifted, path.join(directory, 'shifted'))
  assert.equal(compareFindings(after, shiftedReport).introduced.length, 0)
})

test('Vue duplicate scripts, templates and styles are distinct advisory signals across UI kits', async (t) => {
  const directory = temporary(t)
  const vue = `<template>\n${Array.from({ length: 12 }, (_, i) => `<div class="item-${i}"><span>{{ label${i} }}</span></div>`).join('\n')}\n</template>\n<script setup lang="ts">\n${sample('ts')}\n</script>\n<style scoped>\n${Array.from({ length: 12 }, (_, i) => `.item-${i} { color: red; margin: ${i}px; padding: 2px; }`).join('\n')}\n</style>`
  const sources = new Map([
    ['frontend/admin/src/components/ui/UiFixture.vue', vue],
    ['frontend/client/app/components/ui/UiFixture.vue', vue],
  ])
  const report = await analyze(sources, directory)
  const duplicates = report.filter((item) => item.rule === 'duplication.review')
  for (const part of ['script-setup', 'template', 'style-0'])
    assert.ok(
      duplicates.some((item) => item.subject.includes(`:${part}`)),
      part,
    )
  assert.ok(report.every((item) => !item.blocking))
})

test('PHP uses the existing AST guard; new layer violations and worsening complexity are distinguished', async (t) => {
  const directory = temporary(t)
  const file = 'backend/app/Services/Example.php'
  const php = (count, dependency = '') =>
    `<?php\nnamespace App\\Services;\n${dependency}\nclass Example { public function run($value) {\n${Array.from({ length: count }, (_, i) => `if ($value === ${i}) return ${i};`).join('\n')}\n} }`
  const base = await analyze(
    new Map([[file, php(11)]]),
    path.join(directory, 'base'),
  )
  const current = await analyze(
    new Map([[file, php(12, 'use App\\Http\\Requests\\ExampleRequest;')]]),
    path.join(directory, 'current'),
  )
  const introduced = compareFindings(base, current).introduced
  assert.ok(introduced.every((item) => item.file === file))
  assert.ok(
    introduced.some(
      (item) => item.blocking && item.rule === 'dependency.application',
    ),
  )
  assert.ok(
    introduced.some((item) => item.worsened && item.rule === 'php.review'),
  )
})

test('Git snapshots include untracked files, omit deletions and safely resolve explicit bases', async (t) => {
  const root = temporary(t)
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  git('init', '--quiet')
  git('config', 'user.email', 'quality-fixture@example.invalid')
  git('config', 'user.name', 'Code Quality Fixture')
  const put = (file, source) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), source)
  }
  put('frontend/shared/removed.ts', 'export const value = 1')
  put('frontend/shared/kept.ts', 'export const kept = 2')
  git('add', '.')
  git('commit', '--quiet', '-m', 'fixture base')
  const base = resolveBase(root, 'HEAD')
  rmSync(path.join(root, 'frontend/shared/removed.ts'))
  put('frontend/shared/new.ts', 'export const fresh = 3')
  assert.equal(readBase(root, base).size, 2)
  assert.equal(readCurrent(root).has('frontend/shared/removed.ts'), false)
  assert.equal(readCurrent(root).has('frontend/shared/new.ts'), true)
  git('add', 'frontend/shared/new.ts')
  assert.throws(() => resolveBase(root, 'missing-base'))
  const run = (...args) =>
    spawnSync(process.execPath, [cli, '--root', root, ...args], {
      encoding: 'utf8',
    })
  const output = path.join(root, 'report.json')
  const clean = run('--base', base, '--json', output)
  assert.equal(clean.status, 0, clean.stderr)
  assert.match(clean.stdout, /0 new blocking dependencies/)
  assert.equal(JSON.parse(readFileSync(output)).base, base)
  put(
    'frontend/shared/new.ts',
    `export function example(value: number) {\n${Array.from({ length: 11 }, (_, i) => `if (value === ${i}) return ${i};`).join('\n')}\nreturn value;\n}`,
  )
  const advisory = run('--base', base)
  assert.equal(advisory.status, 0, advisory.stderr)
  assert.match(
    advisory.stdout,
    /NEW REVIEW frontend\/shared\/new.ts:1 \[function.review\]/,
  )
  put('frontend/shared/new.ts', "import { ref } from 'vue'")
  const broken = run('--base', base)
  assert.equal(broken.status, 1, broken.stderr)
  assert.match(
    broken.stdout,
    /NEW ERROR frontend\/shared\/new.ts:1 \[dependency.frontend\]/,
  )
  assert.equal(run('--base', 'missing-base').status, 2)
  assert.equal(run().status, 2)
  put('frontend/shared/new.ts', 'export const broken = ;')
  assert.equal(run('--base', base).status, 2)
  const linkBlob = execFileSync('git', ['hash-object', '-w', '--stdin'], {
    cwd: root,
    input: '../external.ts',
    encoding: 'utf8',
  }).trim()
  git(
    'update-index',
    '--add',
    '--cacheinfo',
    `120000,${linkBlob},frontend/shared/link.ts`,
  )
  const tree = git('write-tree')
  const linkCommit = git(
    'commit-tree',
    tree,
    '-p',
    base,
    '-m',
    'source link fixture',
  )
  assert.throws(
    () => readBase(root, linkCommit),
    /Source symlinks are unsupported/,
  )
})
