export default [
  {
    ignores: ['node_modules/**', 'packs/**', 'dist/**']
  },
  {
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        // Foundry VTT globals
        game: 'readonly',
        ui: 'readonly',
        canvas: 'readonly',
        CONFIG: 'readonly',
        Actors: 'readonly',
        Items: 'readonly',
        ChatMessage: 'readonly',
        ActiveEffect: 'readonly',
        Token: 'readonly',
        Hooks: 'readonly',
        foundry: 'readonly',
        Sequence: 'readonly',
        FilePicker: 'readonly',
        TextEditor: 'readonly',
        Roll: 'readonly',
        DocumentSheetV2: 'readonly',
        ApplicationV2: 'readonly',
        fromUuid: 'readonly',
        CONST: 'readonly',
        Handlebars: 'readonly'
      }
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
      'eqeqeq': ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error'
    }
  },
  {
    // CLI de build/lint roda em Node, fora do Foundry: console é a saída.
    files: ['scripts/compat-lint.mjs'],
    languageOptions: {
      globals: { console: 'readonly', process: 'readonly' }
    },
    rules: { 'no-console': 'off' }
  }
];
