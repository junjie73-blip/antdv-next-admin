import type {
  BuiltinInteraction,
  ShortcutBindings,
  ShortcutDefinition,
  ShortcutGroup,
} from './types';

/**
 * 全局快捷键的**唯一真源**。
 *
 * 改这里就等于改了默认绑定、设置面板的条目、单测的唯一性断言与文档口径。
 * 每条绑定的和弦必须互不相同（守卫在 `__tests__/shortcuts.test.ts`）。
 *
 * 冲突修复记录（2026-12-01）：
 * - `globalSearch` 与 AI 命令面板原先都绑 `Mod+K`，登录后两套全局监听同时挂载，
 *   一次按键会弹两个面板。菜单搜索保留用户最熟悉的 `Mod+K`（e2e / 文案 / 文档均以此为口径），
 *   AI 助手改用 `Mod+Shift+A`（A = Assistant），从此每个动作只对应一个和弦。
 * - 全局快捷键原先全部缺输入框守卫，且 AI 助手的 Escape 分支没有任何状态判断；
 *   现在统一由 `runtime.ts` 的单个 window 监听器分发，并带 isEditableTarget 守卫。
 */
export const SHORTCUT_DEFINITIONS: readonly ShortcutDefinition[] = [
  {
    id: 'globalSearch',
    group: 'navigation',
    labelKey: 'preferences.shortcuts.globalSearch',
    defaultChord: 'Mod+K',
  },
  {
    id: 'toggleSidebar',
    group: 'navigation',
    labelKey: 'preferences.shortcuts.toggleSidebar',
    defaultChord: 'Mod+B',
  },
  {
    id: 'aiAssistant',
    group: 'ai',
    labelKey: 'preferences.shortcuts.aiAssistant',
    defaultChord: 'Mod+Shift+A',
  },
  {
    id: 'openPreferences',
    group: 'general',
    labelKey: 'preferences.shortcuts.openPreferences',
    defaultChord: 'Mod+Shift+P',
  },
  {
    id: 'lockScreen',
    group: 'general',
    labelKey: 'preferences.shortcuts.lockScreen',
    defaultChord: 'Mod+Shift+L',
  },
  {
    id: 'toggleFullscreen',
    group: 'general',
    labelKey: 'preferences.shortcuts.toggleFullscreen',
    defaultChord: 'Mod+Shift+F',
  },
  {
    id: 'toggleTheme',
    group: 'appearance',
    labelKey: 'preferences.shortcuts.toggleTheme',
    defaultChord: 'Mod+Shift+D',
  },
] as const;

/** 设置面板的分组顺序与图标（icon 是 carbon 图标名，交给 @iconify/vue 渲染） */
export const SHORTCUT_GROUPS: ReadonlyArray<{
  icon: string;
  labelKey: string;
  value: ShortcutGroup;
}> = [
  {
    icon: 'carbon:compass',
    labelKey: 'preferences.shortcuts.groupNavigation',
    value: 'navigation',
  },
  {
    icon: 'carbon:magic-wand',
    labelKey: 'preferences.shortcuts.groupAi',
    value: 'ai',
  },
  {
    icon: 'carbon:settings-adjust',
    labelKey: 'preferences.shortcuts.groupGeneral',
    value: 'general',
  },
  {
    icon: 'carbon:color-palette',
    labelKey: 'preferences.shortcuts.groupAppearance',
    value: 'appearance',
  },
];

export const DEFAULT_SHORTCUTS: ShortcutBindings = Object.fromEntries(
  SHORTCUT_DEFINITIONS.map((item) => [item.id, item.defaultChord]),
);

export function getShortcutDefinition(id: string): ShortcutDefinition | undefined {
  return SHORTCUT_DEFINITIONS.find((item) => item.id === id);
}

/**
 * 禁止绑定到任何功能键上的和弦：这些键要么承担「关闭浮层」的系统语义，
 * 要么是纯导航/编辑键，绑到全局动作上会让输入框与弹层无法正常工作。
 */
export const FORBIDDEN_CHORDS = new Set([
  'Escape',
  'Enter',
  'Tab',
  'Space',
  'Backspace',
  'Delete',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'Home',
  'End',
  'PageDown',
  'PageUp',
]);

/**
 * 浏览器 / 操作系统的常用组合：允许保存（有些应用就是要接管），但录制时给黄色提示，
 * 让用户知道会覆盖浏览器默认行为。
 */
export const RESERVED_CHORDS = new Set([
  'Mod+A', 'Mod+C', 'Mod+F', 'Mod+N', 'Mod+P', 'Mod+Q', 'Mod+R',
  'Mod+S', 'Mod+T', 'Mod+V', 'Mod+W', 'Mod+X', 'Mod+Z',
  'Mod+Shift+T', 'Mod+Shift+N', 'Mod+Shift+Q', 'Mod+Shift+W',
  'F5', 'F11', 'F12',
]);

/**
 * 控件内固定键位：完整梳理结果在设置面板下方只读展示。
 * 这些由具体组件的焦点 / reka / tiptap 内部状态机决定，不属于「全局功能」，
 * 让用户改会造成输入框回车、方向键导航等基础交互失效，因此不开放自定义。
 */
export const BUILTIN_INTERACTIONS: readonly BuiltinInteraction[] = [
  { keys: 'Escape', labelKey: 'preferences.shortcuts.builtinEscape' },
  { keys: '↑ ↓ Enter', labelKey: 'preferences.shortcuts.builtinSearch' },
  { keys: 'Mod+Enter', labelKey: 'preferences.shortcuts.builtinConfirm' },
  { keys: 'Enter / Shift+Enter', labelKey: 'preferences.shortcuts.builtinComposer' },
  { keys: 'Alt+↑ ↓ · Delete', labelKey: 'preferences.shortcuts.builtinOutline' },
  { keys: 'A–Z · 1–9', labelKey: 'preferences.shortcuts.builtinQuestionnaire' },
];
