import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { inspectFrontend } from './frontend.mjs'
import { inspectDuplicates } from './duplicates.mjs'
import { materialize } from './snapshots.mjs'

const phpBridge = fileURLToPath(new URL('./php-report.php', import.meta.url))

export async function analyze(sources, directory) {
  const findings = []
  const units = []
  materialize(directory, sources)
  const php = JSON.parse(
    execFileSync(
      process.env.PHP_BINARY ?? 'php',
      [phpBridge, path.join(directory, 'backend/app')],
      {
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
      },
    ),
  )
  for (const item of php.violations)
    findings.push({
      file: `backend/${item.path}`,
      line: item.line,
      rule: item.rule,
      subject: item.message,
      message: item.message,
      metrics: {},
      blocking: true,
    })
  for (const item of php.reviewItems)
    findings.push({
      file: `backend/${item.path}`,
      line: item.line,
      rule: 'php.review',
      subject: item.subject,
      message: item.reason,
      metrics: {
        lines: item.lines,
        complexity: item.cyclomaticComplexity ?? 0,
      },
      blocking: false,
    })
  for (const [file, source] of sources) {
    if (file.endsWith('.php')) {
      units.push({
        file,
        name: 'source',
        content: source,
        offset: 0,
        extension: 'php',
      })
    } else {
      const { findings: frontend, parts } = inspectFrontend(file, source)
      findings.push(...frontend)
      units.push(...parts.map((part) => ({ ...part, file })))
    }
  }
  findings.push(
    ...(await inspectDuplicates(path.join(directory, 'duplicates'), units)),
  )
  return findings
}

export function compareFindings(base, current) {
  const identity = (item) =>
    JSON.stringify([item.file, item.rule, item.subject])
  const prior = new Map(base.map((item) => [identity(item), item]))
  const unique = new Map(current.map((item) => [identity(item), item]))
  const result = { introduced: [], existing: [] }
  for (const item of unique.values()) {
    const previous = prior.get(identity(item))
    const worsened =
      previous &&
      Object.entries(item.metrics).some(
        ([metric, value]) => value > (previous.metrics[metric] ?? 0),
      )
    result[!previous || worsened ? 'introduced' : 'existing'].push({
      ...item,
      worsened: Boolean(worsened),
    })
  }
  for (const items of Object.values(result))
    items.sort(
      (a, b) =>
        a.file.localeCompare(b.file) ||
        a.line - b.line ||
        a.rule.localeCompare(b.rule),
    )
  return result
}
