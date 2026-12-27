// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Node scripts (icons, service worker) run outside the app bundle.
    files: ['scripts/**/*.js'],
    languageOptions: {
      globals: {
        Buffer: 'readonly',
        __dirname: 'readonly',
        require: 'readonly',
        module: 'writable',
        process: 'readonly',
        console: 'readonly',
      },
    },
  },
  {
    // Constitution Principle X: colours, spacing and font sizes live only in src/theme.
    files: ['app/**/*.{ts,tsx}', 'src/features/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^#[0-9a-fA-F]{3,8}$/]',
          message: 'Use a colour from the theme tokens (src/theme/tokens.ts), not a hex value.',
        },
        {
          selector: 'Literal[value=/^rgba?\\(/]',
          message: 'Use a colour from the theme tokens (src/theme/tokens.ts), not rgb().',
        },
        {
          selector:
            'Property[key.name=/^(fontSize|lineHeight|padding.*|margin.*|gap|rowGap|columnGap|borderRadius)$/] > Literal[value>0]',
          message: 'Use a size from the theme tokens (spacing, radius or type), not a number.',
        },
        {
          selector:
            'Property[key.name=/^(fontSize|lineHeight|padding.*|margin.*|gap|rowGap|columnGap|borderRadius)$/] > Literal[value<0]',
          message: 'Use a size from the theme tokens (spacing, radius or type), not a number.',
        },
      ],
    },
  },
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'build/**',
      'coverage/**',
      '*.min.js',
      'supabase/functions/**',
      '.expo/**',
    ],
  },
]);
