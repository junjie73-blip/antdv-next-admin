import type { Linter } from 'eslint';

import { tanstackConfig } from '@tanstack/eslint-config';

import {
  ignores,
  javascript,
  jsonc,
  node,
  perfectionist,
  pnpm,
  typescript,
  vue,
  yaml,
} from './configs';
import { customConfig } from './custom-config';

type FlatConfig = Linter.Config;

type FlatConfigPromise =
  | FlatConfig
  | FlatConfig[]
  | Promise<FlatConfig>
  | Promise<FlatConfig[]>;

/**
 * TanStack ESLint 预设里与本仓约定冲突的规则。
 *
 * 本仓 import 顺序统一交给 `eslint-plugin-perfectionist`（见 configs/perfectionist.ts），
 * 且全仓用 `T[]` 而非 `Array<T>`；tanstack 自带的 `import/order` 与 `array-type` 会
 * 与之打架并在既有代码上产生大量噪音，因此在底座之后显式关闭，保留本仓口径。
 */
const tanstackConflictingRules: FlatConfig = {
  rules: {
    '@typescript-eslint/array-type': 'off',
    'import/order': 'off',
    'sort-imports': 'off',
  },
};

async function defineConfig(config: FlatConfig[] = []) {
  const configs: FlatConfigPromise[] = [
    // TanStack 推荐规则作为底座（忽略项 + JS/TS/Vue 规则）；下面本仓逐项收敛的
    // 配置后置，flat config 后者覆盖前者，统一到本仓口径。
    ...tanstackConfig,
    tanstackConflictingRules,
    vue(),
    javascript(),
    ignores(),
    typescript(),
    jsonc(),
    node(),
    perfectionist(),
    yaml(),
    pnpm(),
    ...customConfig,
    ...config,
  ];

  const resolved = await Promise.all(configs);

  return resolved.flat();
}

export { defineConfig };
