import {
  appendFileSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  mkdirSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { analyze, compareFindings } from './analyze.mjs'
import { readBase, readCurrent, resolveBase } from './snapshots.mjs'

let temporary
try {
  const { values } = parseArgs({
    options: {
      base: { type: 'string' },
      root: { type: 'string' },
      json: { type: 'string' },
      'show-existing': { type: 'boolean' },
    },
  })
  const root = path.resolve(
    values.root ?? fileURLToPath(new URL('../../', import.meta.url)),
  )
  const base = resolveBase(root, values.base)
  temporary = mkdtempSync(path.join(tmpdir(), 'agat-code-quality-'))
  const before = await analyze(
    readBase(root, base),
    path.join(temporary, 'base'),
  )
  const after = await analyze(
    readCurrent(root),
    path.join(temporary, 'current'),
  )
  const report = { base, ...compareFindings(before, after) }
  const blocking = report.introduced.filter((item) => item.blocking)
  const advisory = report.introduced.filter((item) => !item.blocking)
  const summary = `Code quality vs ${base.slice(0, 12)}: ${blocking.length} new blocking dependencies, ${advisory.length} review signals; ${report.existing.length} existing findings.`
  console.log(summary)
  for (const item of report.introduced)
    printFinding(
      item,
      item.blocking
        ? 'NEW ERROR'
        : item.worsened
          ? 'WORSENED REVIEW'
          : 'NEW REVIEW',
    )
  if (values['show-existing'])
    for (const item of report.existing) printFinding(item, 'EXISTING')
  if (values.json) {
    const output = path.resolve(values.json)
    mkdirSync(path.dirname(output), { recursive: true })
    writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`)
  }
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `${summary}\n\nFull file/line/reason details: Code quality report artifact and step log.\n`,
    )
  process.exitCode = blocking.length ? 1 : 0
} catch (error) {
  console.error(`Code quality analyzer failed: ${error.message}`)
  process.exitCode = 2
} finally {
  if (temporary) rmSync(temporary, { recursive: true, force: true })
}

function printFinding(item, status) {
  const metrics = Object.entries(item.metrics)
    .map(([key, value]) => `${key}=${value}`)
    .join(', ')
  console.log(
    `${status} ${item.file}:${item.line} [${item.rule}] ${item.message}${metrics ? ` (${metrics})` : ''}`,
  )
}
