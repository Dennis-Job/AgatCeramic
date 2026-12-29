import { execFileSync } from 'node:child_process'
import {
  readFileSync,
  existsSync,
  mkdirSync,
  writeFileSync,
  lstatSync,
} from 'node:fs'
import path from 'node:path'

const roots = [
  'backend/app',
  'frontend/admin/src',
  'frontend/client/app',
  'frontend/client/server',
  'frontend/shared',
]

export function git(root, args, options = {}) {
  return execFileSync('git', args, {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  })
}

export function isSource(file) {
  return (
    roots.some((root) => file.startsWith(`${root}/`)) &&
    /\.(php|ts|tsx|js|mjs|vue|css|scss)$/.test(file) &&
    !/(?:^|\/)(?:tests?|__tests__)\/|\.(?:test|spec)\.|\.d\.ts$/.test(file)
  )
}

export function resolveBase(root, requested) {
  if (!requested)
    throw new Error(
      'Supply --base <revision>; use HEAD for local uncommitted changes.',
    )
  return git(root, ['rev-parse', '--verify', `${requested}^{commit}`], {
    encoding: 'utf8',
  }).trim()
}

export function readBase(root, revision) {
  const entries = git(root, ['ls-tree', '-r', '-z', revision, '--', ...roots], {
    encoding: 'utf8',
  })
    .split('\0')
    .filter(Boolean)
    .map((entry) => {
      const separator = entry.indexOf('\t')
      const metadata = entry.slice(0, separator).split(' ')
      return {
        file: entry.slice(separator + 1),
        mode: metadata[0],
        oid: metadata[2],
      }
    })
    .filter((entry) => isSource(entry.file))
  for (const entry of entries) {
    if (entry.mode === '120000')
      throw new Error(`Source symlinks are unsupported: ${entry.file}`)
  }
  const data = git(root, ['cat-file', '--batch'], {
    input: entries.map((entry) => entry.oid).join('\n') + '\n',
  })
  let offset = 0
  return new Map(
    entries.map(({ file }) => {
      const end = data.indexOf(10, offset)
      const size = Number(data.subarray(offset, end).toString().split(' ')[2])
      if (!Number.isFinite(size))
        throw new Error(`Cannot read base source ${file}`)
      offset = end + 1
      const source = data.subarray(offset, offset + size).toString('utf8')
      offset += size + 1
      return [file, source]
    }),
  )
}

export function readCurrent(root) {
  const files = git(
    root,
    [
      'ls-files',
      '-z',
      '--cached',
      '--others',
      '--exclude-standard',
      '--',
      ...roots,
    ],
    { encoding: 'utf8' },
  )
  return new Map(
    [...new Set(files.split('\0').filter(isSource))]
      .sort()
      .filter((file) => existsSync(path.join(root, file)))
      .map((file) => {
        if (lstatSync(path.join(root, file)).isSymbolicLink())
          throw new Error(`Source symlinks are unsupported: ${file}`)
        return [file, readFileSync(path.join(root, file), 'utf8')]
      }),
  )
}

export function materialize(directory, sources) {
  mkdirSync(path.join(directory, 'backend/app'), { recursive: true })
  for (const [file, content] of sources) {
    const target = path.join(directory, file)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
}
