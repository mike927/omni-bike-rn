import expoConfig from 'eslint-config-expo/flat.js';
import jestPlugin from 'eslint-plugin-jest';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import promisePlugin from 'eslint-plugin-promise';
import sonarjs from 'eslint-plugin-sonarjs';
import testingLibrary from 'eslint-plugin-testing-library';
// eslint-disable-next-line import/namespace, import/no-named-as-default, import/no-named-as-default-member -- eslint-plugin-import cannot parse unicorn's ESM import attributes
import unicornPlugin from 'eslint-plugin-unicorn';
import unusedImports from 'eslint-plugin-unused-imports';

export default [
  // ── Ignored paths (transient inputs not part of the app) ──
  {
    ignores: [
      'design_handoff_*/**',
      '**/.claude/worktrees/**',
      '**/.worktrees/**',
      '**/node_modules/**',
      'ios/build/**',
      'ios/Pods/**',
      'android/**',
      'dist/**',
      'logs/**',
    ],
  },

  // ── Layer 1: Expo defaults (React, React Native, TypeScript, import rules) ──
  ...expoConfig,
  {
    // SDK 57 adds React Compiler diagnostics to Expo's defaults. Compiler
    // adoption is separate from this dependency migration: keep the existing
    // Hooks correctness checks while preserving native ref/Reanimated patterns.
    rules: {
      'react-hooks/refs': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },

  // ── Layer 2: Strict TypeScript rules ──
  {
    files: ['**/*.ts', '**/*.tsx'],
    plugins: {
      'unused-imports': unusedImports,
    },
    languageOptions: {
      parserOptions: {
        project: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // ── Type Safety (no casting, strict types) ──
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'warn',
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],

      // ── Type-aware rules (require parserOptions.project) ──
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/prefer-optional-chain': 'warn',
      '@typescript-eslint/prefer-nullish-coalescing': 'warn',
      '@typescript-eslint/array-type': ['warn', { default: 'array' }],
      '@typescript-eslint/no-empty-object-type': 'warn',
      '@typescript-eslint/consistent-type-assertions': 'warn',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/only-throw-error': 'error',
      '@typescript-eslint/prefer-readonly': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      // Only numbers must be compared explicitly: 0 is a real reading (docs/domain-model.md "Missing reading").
      '@typescript-eslint/strict-boolean-expressions': [
        'error',
        {
          allowString: true,
          allowNumber: false,
          allowNullableObject: true,
          allowNullableBoolean: true,
          allowNullableString: true,
          allowNullableNumber: false,
          allowNullableEnum: true,
          allowAny: true,
        },
      ],

      // ── Code Quality ──
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/no-redeclare': 'error',
      'unused-imports/no-unused-imports': 'error',
      '@typescript-eslint/naming-convention': [
        'warn',
        { selector: 'interface', format: ['PascalCase'] },
        { selector: 'typeAlias', format: ['PascalCase'] },
        { selector: 'enum', format: ['PascalCase'] },
        { selector: 'enumMember', format: ['UPPER_CASE', 'PascalCase'] },
      ],

      // ── Disable base rules replaced by TS equivalents ──
      'no-shadow': 'off',
      'no-redeclare': 'off',
      'no-unused-vars': 'off',
    },
  },

  // ── Layer 2a: React Native renders a leaked 0 or '' as a crash, so JSX branches on a boolean ──
  {
    files: ['**/*.tsx'],
    rules: {
      'react/jsx-no-leaked-render': 'error',
    },
  },

  // ── Layer 2b: Promise hygiene for app/service code ──
  {
    ...promisePlugin.configs['flat/recommended'],
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.mjs'],
    rules: {
      ...promisePlugin.configs['flat/recommended'].rules,
      'promise/always-return': 'off',
    },
  },

  // ── Layer 3: SonarJS recommended static analysis ──
  {
    ...sonarjs.configs.recommended,
    rules: {
      ...sonarjs.configs.recommended.rules,

      // ── Off: irrelevant to React Native (web server, cloud infra) ──
      'sonarjs/no-clear-text-protocols': 'off',
      'sonarjs/content-length': 'off',
      'sonarjs/cors': 'off',
      'sonarjs/csrf': 'off',
      'sonarjs/no-ip-forward': 'off',
      'sonarjs/x-powered-by': 'off',
      'sonarjs/certificate-transparency': 'off',
      'sonarjs/content-security-policy': 'off',
      'sonarjs/cookie-no-httponly': 'off',
      'sonarjs/cookies': 'off',
      'sonarjs/disabled-resource-integrity': 'off',
      'sonarjs/frame-ancestors': 'off',
      'sonarjs/insecure-cookie': 'off',
      'sonarjs/no-mime-sniff': 'off',
      'sonarjs/no-mixed-content': 'off',
      'sonarjs/no-referrer-policy': 'off',
      'sonarjs/strict-transport-security': 'off',
      'sonarjs/no-intrusive-permissions': 'off',

      // ── Off: overlap with existing rules ──
      'sonarjs/no-unused-vars': 'off', // covered by @typescript-eslint/no-unused-vars
      'sonarjs/unused-import': 'off', // covered by unused-imports/no-unused-imports

      // ── Off: too noisy/opinionated for iterative development ──
      'sonarjs/todo-tag': 'off',
      'sonarjs/fixme-tag': 'off',
      'sonarjs/no-commented-code': 'off',
      // Keep explicit scenario tests; the new rule only changes their style.
      'sonarjs/parameterized-tests': 'off',

      // ── Off: idiomatic React Native / hook patterns ──
      'sonarjs/no-nested-conditional': 'off', // nested ternaries are standard JSX
      'sonarjs/no-nested-functions': 'off', // callbacks inside hooks are unavoidable
      'sonarjs/no-small-switch': 'off', // small switches kept for extensibility
      'sonarjs/pseudo-random': 'off', // Math.random() for non-crypto IDs is safe

      // ── Tuned thresholds ──
      'sonarjs/cognitive-complexity': ['warn', 20],
      'sonarjs/prefer-read-only-props': 'warn',
    },
  },

  // ── Layer 3b: Unicorn modern JS best practices (cherry-picked) ──
  {
    plugins: {
      unicorn: unicornPlugin,
    },
    rules: {
      'unicorn/prefer-set-has': 'error',
      'unicorn/prefer-array-find': 'error',
      'unicorn/prefer-includes': 'error',
      'unicorn/no-array-for-each': 'warn',
      'unicorn/prefer-number-properties': 'error',
      'unicorn/no-lonely-if': 'error',
      'unicorn/no-negated-condition': 'warn',
      'unicorn/prefer-string-replace-all': 'warn',
      'unicorn/catch-error-name': 'error',
    },
  },

  // ── Layer 3c: Names say what a value holds (docs/agents/code-style.md "Naming") ──
  // Tests keep `result`: it is React Native Testing Library's own name.
  {
    files: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
    ignores: ['**/__tests__/**', '**/__mocks__/**'],
    rules: {
      'id-length': ['error', { min: 2, properties: 'never', exceptions: ['_', 'x', 'y'] }],
      'id-denylist': ['error', 'arr', 'data', 'item', 'obj', 'res', 'result', 'tmp', 'val', 'vm'],
    },
  },

  // ── Layer 4b: Test-focused rules ──
  {
    ...jestPlugin.configs['flat/recommended'],
    files: ['**/__tests__/**/*.{ts,tsx,js,jsx}', '**/*.{test,spec}.{ts,tsx,js,jsx}'],
  },
  {
    ...testingLibrary.configs['flat/react'],
    files: ['**/__tests__/**/*.{ts,tsx,js,jsx}', '**/*.{test,spec}.{ts,tsx,js,jsx}'],
    rules: {
      ...testingLibrary.configs['flat/react'].rules,
      'testing-library/prefer-screen-queries': 'off',
      // RNTL 14 fireEvent and userEvent are async, unlike the DOM preset.
      'testing-library/no-await-sync-events': 'off',
      'testing-library/await-async-events': ['error', { eventModule: ['fireEvent', 'userEvent'] }],
    },
  },

  // ── Layer 4a: Design system ──
  // React Native has no app-wide default font, so text gets the app's typeface
  // (DESIGN.md "Typography") only through src/ui/components/Text. Tests may still
  // render React Native's own primitives in their mocks.
  {
    files: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
    ignores: ['**/__tests__/**', '**/*.{test,spec}.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['Text', 'TextInput'],
              message: "Import Text / TextInput from src/ui/components/Text so text uses the app's typeface.",
            },
          ],
        },
      ],
    },
  },

  // A colour is a token in src/ui/theme.ts (DESIGN.md), so a literal elsewhere is a second source for it.
  {
    files: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
    ignores: ['src/ui/theme.ts', '**/__tests__/**', '**/__mocks__/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^(#[0-9a-fA-F]{3,8}$|rgba?[(])/]',
          message: 'Use a colour token from src/ui/theme.ts.',
        },
      ],
    },
  },

  // ── Layer 4d: Architecture layers (docs/agents/architecture.md) ──
  {
    files: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}'],
    rules: {
      'import/no-restricted-paths': [
        'error',
        {
          basePath: import.meta.dirname,
          zones: [
            { target: './src', from: './app', message: 'Routes in app/ import src/, never the other way.' },
            { target: './src/features', from: './src/bootstrap', message: 'Only app/ mounts the boot hook.' },
            {
              target: './src/bootstrap',
              from: ['./src/ui', './src/config'],
              message: 'Boot wires features, services and stores; it renders nothing.',
            },
            {
              target: ['./src/services', './src/store'],
              from: ['./src/features', './src/ui', './src/bootstrap', './src/config'],
              message: 'Services and stores import only services, stores and shared types.',
            },
            {
              target: './src/ui',
              from: './src',
              except: ['./ui', './types'],
              message: 'The design system imports only src/ui and src/types.',
            },
            { target: './src/types', from: './src', except: ['./types'], message: 'Shared types import nothing.' },
            { target: './src/config', from: './src', except: ['./config'], message: 'Config imports nothing.' },
          ],
        },
      ],
      'import/no-cycle': ['error', { ignoreExternal: true }],
    },
  },

  // ── Layer 4c: Developer tooling runs the active toolchain on PATH ──
  {
    files: ['scripts/**/*.mjs'],
    rules: {
      'sonarjs/no-os-command-from-path': 'off',
      'unicorn/prefer-node-protocol': 'error',
    },
  },

  // ── Layer 4: General best practices ──
  {
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-duplicate-imports': 'error',
    },
  },

  // ── Layer 5: Prettier formats on its own (.prettierrc.json); this turns off the rules that would fight it ──
  eslintConfigPrettier,
  {
    // Declared after eslint-config-prettier, which turns curly off; the 'all' option never conflicts with Prettier.
    rules: {
      curly: ['error', 'all'],
    },
  },
];
