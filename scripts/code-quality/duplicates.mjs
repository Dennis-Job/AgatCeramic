import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

// jscpd 4's ESM build imports colors/safe without its required .js extension.
const { detectClones } = createRequire(import.meta.url)('jscpd')

export async function inspectDuplicates(directory, units) {
  mkdirSync(directory, { recursive: true })
  const locations = new Map()
  for (const unit of units) {
    const target = path.join(
      directory,
      `${unit.file}.${unit.name}.${unit.extension}`,
    )
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, unit.content)
    locations.set(path.resolve(target), unit)
  }
  if (!units.length) return []
  const clones = await detectClones({
    path: [directory.replaceAll('\\', '/')],
    minLines: 5,
    minTokens: 70,
    maxLines: 1000000,
    maxSize: '10mb',
    silent: true,
    reporters: [],
  })
  return clones.map((clone) => {
    const a = locations.get(path.resolve(clone.duplicationA.sourceId))
    const b = locations.get(path.resolve(clone.duplicationB.sourceId))
    if (!a || !b)
      throw new Error('Duplication analyzer returned an unknown source')
    const fragment = a.content.slice(...clone.duplicationA.range)
    const fingerprint = createHash('sha256')
      .update(fragment.replace(/\s+/g, ''))
      .digest('hex')
    const endpoints = [`${a.file}:${a.name}`, `${b.file}:${b.name}`].sort()
    return {
      file: a.file,
      line: a.offset + clone.duplicationA.start.line,
      rule: 'duplication.review',
      subject: `${endpoints.join(' <-> ')}:${fingerprint}`,
      metrics: {},
      blocking: false,
      message: `Repeated ${clone.format} block (>= 5 lines / 70 tokens), ${a.name}; also ${b.file}:${b.offset + clone.duplicationB.start.line} (${b.name}). Review whether reuse is appropriate; UI kits remain separate.`,
    }
  })
}
