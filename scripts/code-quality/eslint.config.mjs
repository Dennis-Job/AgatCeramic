import eslint from '@eslint/js'
import globals from 'globals'

export default [
  { ignores: ['node_modules/'] },
  eslint.configs.recommended,
  { files: ['**/*.mjs'], languageOptions: { globals: globals.node } },
]
