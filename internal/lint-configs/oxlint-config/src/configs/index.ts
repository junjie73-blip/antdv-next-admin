import type { OxlintConfig } from 'oxlint';

import { tanstackConfig as tanstackOxlintConfig } from '@tanstack/oxlint-config';
import { defineConfig as defineOxlintConfig } from 'oxlint';

import { command } from './command';
import { comments } from './comments';
import { ignores } from './ignores';
import { importPluginConfig } from './import';
import { javascript } from './javascript';
import { node } from './node';
import { overrides } from './overrides';
import { plugins } from './plugins';
import { tailwindcss } from './tailwindcss';
import { test } from './test';
import { typescript } from './typescript';
import { unicorn } from './unicorn';
import { vue } from './vue';

/**
 * TanStack 预设里与本仓既有约定冲突、不能整体启用的规则。
 *
 * `@tanstack/oxlint-config` 作为底座引入（插件、env、categories 与大部分规则），
 * 但下列规则与本仓长期形成的代码风格相悖，全量打开会在既有代码上瞬间产生数千条
 * 与业务无关的报错，因此显式关闭并保留本仓自己的等价口径：
 * - `typescript/array-type`：本仓统一用 `T[]`，不强制 `Array<T>`；
 * - `sort-imports`：import 顺序由 eslint-plugin-perfectionist 统一管，避免两套打架；
 * - `typescript/method-signature-style` / `consistent-type-imports`：与现有声明风格冲突；
 * - `tanstack/type-parameter-naming`：本仓不强制泛型形参 T 前缀；
 * - 其余为小面积、同样会引入无谓噪音的风格项。
 */
const tanstackConflictingRules: OxlintConfig = {
  rules: {
    '@stylistic/spaced-comment': 'off',
    'eslint/sort-imports': 'off',
    'import/newline-after-import': 'off',
    'import/no-commonjs': 'off',
    'sort-imports': 'off',
    'tanstack/type-parameter-naming': 'off',
    'typescript/array-type': 'off',
    'typescript/consistent-type-imports': 'off',
    'typescript/method-signature-style': 'off',
    'typescript/no-for-in-array': 'off',
    'typescript/no-inferrable-types': 'off',
    'typescript/no-namespace': 'off',
    'typescript/no-unnecessary-condition': 'off',
    'typescript/prefer-for-of': 'off',
    'typescript/require-await': 'off',
    'unicorn/prefer-node-protocol': 'off',
  },
};

function mergeOxlintConfigs(...configs: OxlintConfig[]): OxlintConfig {
  const merged: OxlintConfig = {};

  for (const config of configs) {
    merged.categories =
      merged.categories && config.categories
        ? { ...merged.categories, ...config.categories }
        : (config.categories ?? merged.categories);
    merged.env =
      merged.env && config.env
        ? { ...merged.env, ...config.env }
        : (config.env ?? merged.env);
    merged.globals =
      merged.globals && config.globals
        ? { ...merged.globals, ...config.globals }
        : (config.globals ?? merged.globals);
    merged.ignorePatterns = [
      ...(merged.ignorePatterns ?? []),
      ...(config.ignorePatterns ?? []),
    ];
    merged.jsPlugins = [
      ...new Set([...(merged.jsPlugins ?? []), ...(config.jsPlugins ?? [])]),
    ];
    merged.overrides = [
      ...(merged.overrides ?? []),
      ...(config.overrides ?? []),
    ];
    merged.plugins = [
      ...new Set([...(merged.plugins ?? []), ...(config.plugins ?? [])]),
    ];
    merged.rules =
      merged.rules && config.rules
        ? { ...merged.rules, ...config.rules }
        : (config.rules ?? merged.rules);
    merged.settings =
      merged.settings && config.settings
        ? { ...merged.settings, ...config.settings }
        : (config.settings ?? merged.settings);
  }

  return merged;
}

const oxlintConfig = defineOxlintConfig(
  mergeOxlintConfigs(
    // TanStack 推荐规则作为底座；下面本仓逐项收敛的规则后置并覆盖同名项，
    // 例如 categories.correctness 由 'off' 恢复到项目约定的 'error'。
    tanstackOxlintConfig,
    tanstackConflictingRules,
    javascript,
    command,
    comments,
    ignores,
    plugins,
    importPluginConfig,
    node,
    overrides,
    tailwindcss,
    test,
    typescript,
    unicorn,
    vue,
  ),
);

export {
  command,
  comments,
  ignores,
  importPluginConfig,
  javascript,
  mergeOxlintConfigs,
  node,
  overrides,
  oxlintConfig,
  plugins,
  tailwindcss,
  test,
  typescript,
  unicorn,
  vue,
};
