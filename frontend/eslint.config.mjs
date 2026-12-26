import next from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';

const mockBoundary = {
  group: ['@/mocks', '@/mocks/*', 'msw', 'msw/*'],
  message: 'UI and domain code must not depend on mocks. Go through src/api/services.',
};

const config = [
  ...next,
  ...nextTs,
  prettier,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/mocks/**',
      'src/api/server-client.ts',
      'src/app/api/**/*.mock.ts',
      'src/shared/demo-tools/**',
    ],
    rules: { 'no-restricted-imports': ['error', { patterns: [mockBoundary] }] },
  },
  {
    files: ['src/sections/**/*.{ts,tsx}', 'src/shared/**/*.{ts,tsx}'],
    ignores: ['src/shared/demo-tools/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            mockBoundary,
            {
              group: ['@/sections/*'],
              message: 'Sections stay separate. Move code that is used twice to src/shared.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/design-system/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            mockBoundary,
            {
              group: ['@/sections/*', '@/shared/*', '@/platform/*', '@/api/*'],
              message: 'The design system must stay free of product knowledge.',
            },
          ],
        },
      ],
    },
  },
  {
    ignores: [
      '.next/**',
      'src/api/schema.gen.ts',
      'next-env.d.ts',
      '.demo-data/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
];

export default config;
