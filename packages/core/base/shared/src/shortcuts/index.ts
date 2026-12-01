/**
 * `@antdv/shared/shortcuts` —— 全局快捷键的单一真源。
 *
 * 放在最底层 shared 包里，是因为订阅方横跨 apps/web、`@antdv/layouts`、
 * `@antdv/shadcn-ui` 等互不相依的包，谁都不该为一份键盘配置反向依赖上层。
 *
 * - `definitions.ts`：默认绑定表（唯一性由单测守卫）/ 分组 / 保留键 / 内置交互清单
 * - `chord.ts`：组合键解析、归一化、平台化展示、输入框守卫
 * - `runtime.ts`：响应式绑定（localStorage 持久化）+ 唯一 window 分发 + 冲突校验 + 重置
 */
export * from './chord';
export * from './definitions';
export * from './runtime';
export type * from './types';
