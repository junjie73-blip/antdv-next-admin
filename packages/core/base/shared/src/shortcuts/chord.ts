/**
 * 组合键的解析 / 归一化 / 格式化 / 匹配。
 *
 * 存储格式统一为 `Mod+Alt+Shift+Key`（修饰键按固定顺序，主键归一成小写或标准名），
 * 与平台无关：同一份 localStorage 配置在 mac 上用 ⌘、在 Windows 上用 Ctrl。
 * `Mod` 是本项目自定义的主修饰键别名，避免为 mac / 非 mac 各存一份绑定。
 */

/** 纯修饰键：单独按下不构成快捷键 */
const MODIFIER_KEYS = new Set(['Control', 'Meta', 'Alt', 'Shift', 'CapsLock']);

/** 需要保留原样的非字母键 */
const NAMED_KEYS = new Set([
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'Backspace',
  'Delete',
  'End',
  'Enter',
  'Escape',
  'Home',
  'Insert',
  'PageDown',
  'PageUp',
  'Tab',
]);

const FUNCTION_KEY = /^F([1-9]|1[0-2])$/i;

/** 归一化主键：空格→Space、字母→小写、功能键→大写 F1..F12，其余原样 */
export function normalizeKey(key: string): string {
  if (key === ' ' || key === 'Spacebar') return 'Space';
  if (FUNCTION_KEY.test(key)) return key.toUpperCase();
  if (key.length === 1) return key.toLowerCase();
  return key;
}

/**
 * 把键盘事件转成规范化组合键；纯修饰键、无法识别的事件返回 null。
 * metaKey / ctrlKey 统一折叠成 `Mod`：用户不必为 mac 与 Windows 配两套。
 */
export function eventToChord(
  event: Pick<
    KeyboardEvent,
    'altKey' | 'ctrlKey' | 'key' | 'metaKey' | 'shiftKey'
  >,
): string | null {
  const { key } = event;
  if (!key || MODIFIER_KEYS.has(key)) return null;

  const parts: string[] = [];
  if (event.metaKey || event.ctrlKey) parts.push('Mod');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(normalizeKey(key));
  return parts.join('+');
}

/**
 * 校验/清洗组合键字符串：合法则返回规范化结果，否则 null。
 * 主要用于读取 localStorage 里的历史/脏数据，避免把 `Ctrl+K` 之类旧格式
 * 或重复修饰键带进运行时匹配。
 */
export function normalizeChord(input: unknown): string | null {
  if (typeof input !== 'string' || !input.trim()) return null;
  const raw = input.trim();
  const segments = raw.split('+').map((part) => part.trim()).filter(Boolean);
  if (segments.length === 0 || segments.length > 4) return null;

  let mod = false;
  let alt = false;
  let shift = false;
  let primary = '';
  for (const segment of segments) {
    const lower = segment.toLowerCase();
    if (lower === 'mod' || lower === 'ctrl' || lower === 'control' || lower === 'meta' || lower === 'cmd' || lower === '⌘') {
      if (mod) return null;
      mod = true;
    } else if (lower === 'alt' || lower === 'option' || lower === '⌥') {
      if (alt) return null;
      alt = true;
    } else if (lower === 'shift' || lower === '⇧') {
      if (shift) return null;
      shift = true;
    } else {
      if (primary) return null;
      primary = normalizeKey(segment);
    }
  }
  if (!primary || MODIFIER_KEYS.has(primary)) return null;
  const parts: string[] = [];
  if (mod) parts.push('Mod');
  if (alt) parts.push('Alt');
  if (shift) parts.push('Shift');
  parts.push(primary);
  return parts.join('+');
}

/** 当前是否 mac：格式化时决定显示 ⌘ 还是 Ctrl */
export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const platform = navigator.platform ?? navigator.userAgent ?? '';
  return /Mac|iPhone|iPad|iPod/i.test(platform);
}

/**
 * 展示用格式化：`Mod+Shift+A` → mac `⌘ ⇧ A` / 其它 `Ctrl+Shift+A`。
 * 逐段替换而不是 split('+') 后再拼：主键本身可能是 `ArrowUp` 之类不含 + 的名字。
 */
export function formatChord(chord: string, mac = isMacPlatform()): string {
  const normalized = normalizeChord(chord) ?? chord;
  const segments = normalized.split('+');
  const labels = segments.map((segment) => {
    switch (segment) {
      case 'Mod': return mac ? '⌘' : 'Ctrl';
      case 'Alt': return mac ? '⌥' : 'Alt';
      case 'Shift': return mac ? '⇧' : 'Shift';
      case 'Space': return mac ? '␣' : 'Space';
      default: return segment.length === 1 ? segment.toUpperCase() : segment;
    }
  });
  return mac ? labels.join(' ') : labels.join('+');
}

/**
 * 组合键是否落在文本输入 / 可编辑区域。
 *
 * 全局快捷键默认不该在输入框里触发：既避免抢焦点，也避免吞掉编辑器原生的
 * Ctrl+B / Ctrl+K 等行为。checkbox / radio / button 形态的 input 不算文本入口。
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const element = target as HTMLElement;
  if (element.isContentEditable) return true;
  const tag = element.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (element as HTMLInputElement).type?.toLowerCase();
    return !['button', 'checkbox', 'file', 'image', 'radio', 'reset', 'submit', 'range'].includes(type);
  }
  return element.closest('[contenteditable="true"], [role="textbox"]') !== null;
}
