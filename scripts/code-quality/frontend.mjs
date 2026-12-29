import ts from 'typescript'
import { parse } from '@vue/compiler-sfc'
import {
  forbiddenDependency,
  crossFeatureReview,
  resolveImport,
} from './dependencies.mjs'

export function sourceParts(file, source) {
  if (!file.endsWith('.vue'))
    return [
      {
        name: 'source',
        content: source,
        offset: 0,
        extension: file.split('.').at(-1),
      },
    ]
  const { descriptor, errors } = parse(source, { filename: file })
  if (errors.length)
    throw new Error(
      `${file}: ${errors.map((error) => error.message ?? error).join('; ')}`,
    )
  const blocks = [
    ['script', descriptor.script],
    ['script-setup', descriptor.scriptSetup],
    ['template', descriptor.template],
    ...descriptor.styles.map((block, i) => [`style-${i}`, block]),
  ]
  return blocks
    .filter(([, block]) => block)
    .map(([name, block]) => ({
      name,
      content: block.content,
      offset: block.loc.start.line - 1,
      extension:
        block.lang ??
        (name.startsWith('script')
          ? 'js'
          : name === 'template'
            ? 'html'
            : 'css'),
      src: block.src,
    }))
}

function functionName(node, source) {
  if (node.name) return node.name.getText(source)
  if (
    ts.isVariableDeclaration(node.parent) ||
    ts.isPropertyAssignment(node.parent)
  )
    return node.parent.name.getText(source)
  if (ts.isCallExpression(node.parent))
    return `${node.parent.expression.getText(source)} callback`
  return 'anonymous'
}

function complexity(body) {
  let count = 1
  function visit(node) {
    if (ts.isFunctionLike(node)) return
    if (
      ts.isIfStatement(node) ||
      ts.isConditionalExpression(node) ||
      ts.isCaseClause(node) ||
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node) ||
      ts.isCatchClause(node)
    )
      count++
    if (
      ts.isBinaryExpression(node) &&
      [
        ts.SyntaxKind.AmpersandAmpersandToken,
        ts.SyntaxKind.BarBarToken,
        ts.SyntaxKind.QuestionQuestionToken,
      ].includes(node.operatorToken.kind)
    )
      count++
    ts.forEachChild(node, visit)
  }
  visit(body)
  return count
}

export function inspectFrontend(file, source) {
  const findings = []
  const parts = sourceParts(file, source)
  const lines = (text) =>
    text.replace(/\r\n/g, '\n').trimEnd().split('\n').length
  function add(rule, subject, line, metrics, message, blocking = false) {
    findings.push({ file, line, rule, subject, metrics, message, blocking })
  }
  if (file.endsWith('.vue')) {
    const threshold = file.startsWith('frontend/client/app/pages/') ? 150 : 300
    if (lines(source) > threshold)
      add(
        'vue.lines',
        'component',
        1,
        { lines: lines(source) },
        `Vue file > ${threshold} lines; ${parts.map((part) => `${part.name}: ${lines(part.content)}`).join(', ')}`,
      )
  }
  if (/\/composables\/.*\.[jt]s$/.test(file) && lines(source) > 200) {
    add(
      'composable.lines',
      'module',
      1,
      { lines: lines(source) },
      'Composable > 200 lines',
    )
  }
  for (const part of parts) {
    if (part.src) dependency(part.src, part.offset + 1)
    if (part.name === 'script-setup' && lines(part.content) > 150) {
      add(
        'vue.setup.lines',
        part.name,
        part.offset + 1,
        { lines: lines(part.content) },
        'Vue script setup > 150 lines',
      )
    }
    if (!['ts', 'tsx', 'js', 'jsx', 'mjs'].includes(part.extension)) continue
    const ast = ts.createSourceFile(
      `${file}.${part.extension}`,
      part.content,
      ts.ScriptTarget.Latest,
      true,
    )
    if (ast.parseDiagnostics.length) {
      const diagnostic = ast.parseDiagnostics[0]
      throw new Error(
        `${file}:${part.offset + ast.getLineAndCharacterOfPosition(diagnostic.start).line + 1}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')}`,
      )
    }
    const names = new Map()
    function visit(node, parents = []) {
      const line =
        ast.getLineAndCharacterOfPosition(node.getStart(ast)).line +
        1 +
        part.offset
      const specifier = importSpecifier(node)
      if (specifier) dependency(specifier, line)
      let context = parents
      if (ts.isFunctionLike(node) && node.body) {
        const label = [...parents, functionName(node, ast)].join(' / ')
        const ordinal = (names.get(label) ?? 0) + 1
        names.set(label, ordinal)
        const subject = `${part.name}:${label}#${ordinal}`
        const length =
          ast.getLineAndCharacterOfPosition(node.end).line +
          1 +
          part.offset -
          line +
          1
        const branches = complexity(node.body)
        if (length > 40 || branches > 10)
          add(
            'function.review',
            subject,
            line,
            { lines: length, complexity: branches },
            'Function exceeds 40 lines or cyclomatic complexity 10; review responsibilities',
          )
        context = [...parents, functionName(node, ast)]
      }
      ts.forEachChild(node, (child) => visit(child, context))
    }
    visit(ast)
  }
  return { findings, parts }

  function dependency(specifier, line) {
    const forbidden = forbiddenDependency(file, specifier)
    const reason = forbidden ?? crossFeatureReview(file, specifier)
    if (reason)
      add(
        forbidden ? 'dependency.frontend' : 'dependency.review',
        resolveImport(file, specifier),
        line,
        {},
        `${reason}: ${specifier}`,
        Boolean(forbidden),
      )
  }
}

function importSpecifier(node) {
  if (
    (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
    node.moduleSpecifier &&
    ts.isStringLiteral(node.moduleSpecifier)
  )
    return node.moduleSpecifier.text
  if (
    ts.isImportEqualsDeclaration(node) &&
    ts.isExternalModuleReference(node.moduleReference)
  )
    return node.moduleReference.expression?.text
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
    return node.argument.literal.text
  if (
    ts.isCallExpression(node) &&
    (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) &&
        node.expression.text === 'require')) &&
    node.arguments[0] &&
    ts.isStringLiteralLike(node.arguments[0])
  )
    return node.arguments[0].text
  return null
}
