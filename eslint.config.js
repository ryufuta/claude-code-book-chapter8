import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

/** 指定したレイヤーへの依存を禁止する */
function forbidLayers(directory, layers) {
  return {
    files: [`src/${directory}/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: layers.map((layer) => `**/${layer}/*`),
              message: `${directory}/ からこのレイヤーには依存できません`,
            },
          ],
        },
      ],
    },
  };
}

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  prettierConfig,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: { '@typescript-eslint/explicit-module-boundary-types': 'error' },
  },
  forbidLayers('cli', ['repositories', 'git']),
  forbidLayers('services', ['cli']),
  forbidLayers('repositories', ['cli', 'services', 'git']),
  forbidLayers('git', ['cli', 'services', 'repositories']),
  forbidLayers('validators', ['cli', 'services', 'repositories', 'git']),
  forbidLayers('errors', [
    'cli',
    'services',
    'repositories',
    'git',
    'validators',
  ]),
  forbidLayers('types', [
    'cli',
    'services',
    'repositories',
    'git',
    'validators',
    'errors',
  ]),
  {
    ignores: ['node_modules/**', 'dist/**', 'coverage/**', '.steering/**'],
  }
);
