const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/**', 'coverage/**', 'eas-archive/**', 'example/**', 'website/**', 'store-assets/**'],
  },
]);
