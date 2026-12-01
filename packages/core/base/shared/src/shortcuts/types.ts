/** 快捷键分组：设置面板按这四类渲染，顺序由 `SHORTCUT_GROUPS` 决定 */
export type ShortcutGroup = 'ai' | 'appearance' | 'general' | 'navigation';

/**
 * 一条「全局动作」的定义。
 *
 * 全局动作指的是「在任意页面按下组合键就触发某个功能」的快捷键 —— 它们必须
 * 由同一份注册表收口，才能做到绑定唯一、可自定义、修改后实时生效。
 * 组件内部的键盘交互（回车提交、方向键导航等）属于控件规范，见
 * `BUILTIN_INTERACTIONS`，只展示不参与自定义。
 */
export interface ShortcutDefinition {
  /** 稳定 id，同时是 localStorage 里的字段名与 i18n key 的后缀 */
  id: string;
  group: ShortcutGroup;
  /** 注入到 `preferences.shortcuts.<id>` 文案表 */
  labelKey: string;
  /** 规范化后的默认和弦，如 `Mod+K`；`Mod` 在 mac 上是 ⌘、其余平台是 Ctrl */
  defaultChord: string;
  /**
   * 允许在 input / textarea / contenteditable 内触发。
   * 默认 false：全局快捷键不该抢走输入焦点，也不该吞掉编辑器里的原生组合键。
   */
  allowInEditable?: boolean;
}

/** id → 规范化组合键。`ShortcutId` 由 definitions 推导，新增一项自动进类型 */
export type ShortcutBindings = Record<string, string>;

/** 控件内固定键位：只读展示，避免用户把 Enter / 方向键绑到全局功能上 */
export interface BuiltinInteraction {
  keys: string;
  labelKey: string;
}

export type ValidationLevel = 'error' | 'none' | 'warning';

export type ValidationIssue =
  | 'duplicate'
  | 'forbidden'
  | 'invalid'
  | 'none'
  | 'reserved'
  | 'unchanged';

export interface ShortcutValidation {
  level: ValidationLevel;
  issue: ValidationIssue;
  /** duplicate 时与哪个功能撞了 */
  conflictId?: string;
  /** 提示文案的 i18n key */
  messageKey: string;
  /** 是否允许写入绑定；error 一律拒绝 */
  ok: boolean;
}
