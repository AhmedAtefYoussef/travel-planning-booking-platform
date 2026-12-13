// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'eslint.config.mjs',
      '.dependency-cruiser.cjs',
      'dist/**',
      'coverage/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'prettier/prettier': ['error', { endOfLine: 'lf' }],
    },
  },
  {
    // Maintainability rubric: no production function above cyclomatic complexity 15 (most are 10 or under).
    // A function that grows past it is split into named steps or pure helpers instead of raising the limit.
    files: ['src/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: { complexity: ['error', 15] },
  },
  {
    // IsInt and Number.isInteger accept 1e20, which breaks $inc and money sums (PAY-04, ADR-0002): DTOs use
    // IsWholeNumber and schemas use safeInteger from common/validation.
    files: ['src/modules/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "Decorator > CallExpression[callee.name='IsInt']",
          message:
            'Use IsWholeNumber from common/validation: IsInt accepts 1e20.',
        },
        {
          selector:
            "CallExpression[callee.object.name='Number'][callee.property.name='isInteger']",
          message:
            'Use IsWholeNumber (DTOs) or safeInteger (schemas) from common/validation: Number.isInteger accepts 1e20.',
        },
      ],
    },
  },
  {
    // Tests assert on untyped HTTP bodies (supertest) and Jest mocks; production code keeps the strict rules.
    files: ['**/*.spec.ts', '**/*.e2e-spec.ts', '**/test/support/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    // CLI scripts print reports to stdout.
    files: ['**/scripts/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
);
