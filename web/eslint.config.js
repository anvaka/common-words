import js from '@eslint/js';
import vue from 'eslint-plugin-vue';
import globals from 'globals';

export default [
  js.configs.recommended,
  ...vue.configs['flat/essential'],
  {
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // The tests run in Node, and the reader of repositories in a worker
    files: ['**/*.test.mjs'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['src/lib/repo/worker.js'],
    languageOptions: {
      globals: globals.worker,
    },
  },
];
