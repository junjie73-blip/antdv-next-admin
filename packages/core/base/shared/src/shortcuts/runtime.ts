import type { RemovableRef } from '@vueuse/core';

import type {
  ShortcutBindings,
  ShortcutValidation,
  ValidationIssue,
  ValidationLevel,
} from './types';

import {
  getCurrentScope,
  onScopeDispose,
} from 'vue';

import { useLocalStorage } from '@vueuse/core';

import { eventToChord, formatChord, isEditableTarget, normalizeChord } from './chord';
import {
  DEFAULT_SHORTCUTS,
  FORBIDDEN_CHORDS,
  getShortcutDefinition,
  RESERVED_CHORDS,
  SHORTCUT_DEFINITIONS,
} from './definitions';

const STORAGE_KEY = 'antdv:shortcuts:bindings';

/**
 * 快捷键运行时：**全应用只有一个 window keydown 监听器**。
 *
 * 迁移前 `widget-bar.vue`（useMagicKeys）、`ai-assistant/index.vue`（addEventListener）、
 * `SidebarProvider.vue`（useEventListener）各自挂了一份，其中 Ctrl/Cmd+K 被两个组件
 * 同时监听 —— 一次按键弹两个面板。现在所有调用点改用 `onShortcut(id, handler)`，
 * 由这里的单次匹配分发：一个和弦只可能命中一个 id，物理上杜绝重复触发。
 *
 * 绑定表是响应式的（useLocalStorage），修改后下一次按键立刻按新绑定匹配，
 * 无需重启、无需重挂载；跨标签页也由 storage 事件自动同步。
 */

let bindingsRef: RemovableRef<ShortcutBindings> | undefined;

/**
 * 清洗持久化数据：只认定义里的 id、只接受规范化组合键、并强制唯一。
 * 兼容旧版本 / 手改 localStorage 造成的脏数据，也保证任何写操作之后都不会出现
 * 「两个功能同一个键」。
 */
export function sanitizeBindings(raw: unknown): ShortcutBindings {
  const source = (raw ?? {}) as Record<string, unknown>;
  const result: ShortcutBindings = {};
  const used = new Set<string>();

  for (const definition of SHORTCUT_DEFINITIONS) {
    const { defaultChord, id } = definition;
    let chord = normalizeChord(source[id]) ?? defaultChord;
    if (used.has(chord)) {
      chord = used.has(defaultChord) ? '' : defaultChord;
    }
    if (chord) used.add(chord);
    result[id] = chord;
  }
  return result;
}

function ensureBindings(): RemovableRef<ShortcutBindings> {
  if (!bindingsRef) {
    bindingsRef = useLocalStorage<ShortcutBindings>(
      STORAGE_KEY,
      { ...DEFAULT_SHORTCUTS },
      { mergeDefaults: true, writeDefaults: true },
    );
    const clean = sanitizeBindings(bindingsRef.value);
    if (SHORTCUT_DEFINITIONS.some((item) => bindingsRef!.value[item.id] !== clean[item.id])) {
      bindingsRef.value = clean;
    }
  }
  return bindingsRef;
}

/* ============================================================
 * 校验 / 冲突检测
 * ============================================================ */

const MESSAGE_KEYS: Record<ValidationIssue, string> = {
  duplicate: 'preferences.shortcuts.conflictDuplicate',
  forbidden: 'preferences.shortcuts.conflictForbidden',
  invalid: 'preferences.shortcuts.conflictInvalid',
  none: '',
  reserved: 'preferences.shortcuts.conflictReserved',
  unchanged: '',
};

function result(
  level: ValidationLevel,
  issue: ValidationIssue,
  conflictId?: string,
): ShortcutValidation {
  return {
    conflictId,
    issue,
    level,
    messageKey: MESSAGE_KEYS[issue],
    ok: level !== 'error',
  };
}

/**
 * 校验「把 id 绑到 chord」是否可行：
 * - 非法 / 纯修饰键 → error invalid
 * - Escape、Enter、方向键等系统键 → error forbidden（防止再次制造 Escape 多义）
 * - 与其他功能重复 → error duplicate，带 conflictId 供 UI 指名道姓提示
 * - 浏览器常用组合 → warning reserved（允许保存，但会覆盖浏览器默认行为）
 * - 与当前值相同 → unchanged
 */
export function validateAssignment(
  id: string,
  chordInput: string,
  bindings: ShortcutBindings,
): ShortcutValidation {
  const chord = normalizeChord(chordInput);
  if (!chord) return result('error', 'invalid');
  if (FORBIDDEN_CHORDS.has(chord)) return result('error', 'forbidden');
  if (bindings[id] === chord) return result('none', 'unchanged');

  const conflictId = Object.keys(bindings).find(
    (other) => other !== id && bindings[other] === chord,
  );
  if (conflictId) return result('error', 'duplicate', conflictId);
  if (RESERVED_CHORDS.has(chord)) return result('warning', 'reserved');
  return result('none', 'none');
}

/** 找出当前绑定表里所有重复项（理论上恒为空，用作运行期兜底与诊断） */
export function findConflicts(bindings: ShortcutBindings): Array<[string, string]> {
  const seen = new Map<string, string>();
  const conflicts: Array<[string, string]> = [];
  for (const [id, chord] of Object.entries(bindings)) {
    if (!chord) continue;
    const owner = seen.get(chord);
    if (owner) conflicts.push([id, owner]);
    else seen.set(chord, id);
  }
  return conflicts;
}

/* ============================================================
 * 对外 API
 * ============================================================ */

export interface ShortcutsApi {
  bindings: RemovableRef<ShortcutBindings>;
  /** 展示用：把当前绑定转成 `Ctrl+K` / `⌘ ⇧ A` */
  display: (id: string, mac?: boolean) => string;
  /** 重置全部为默认值 */
  resetAll: () => void;
  /** 只重置一项；若默认值已被别人占用则交给 sanitize 回退 */
  resetOne: (id: string) => void;
  /** 校验后写入；返回校验结果供 UI 提示 */
  setShortcut: (id: string, chord: string) => ShortcutValidation;
}

export function useShortcuts(): ShortcutsApi {
  const bindings = ensureBindings();

  function commit(next: ShortcutBindings) {
    bindings.value = sanitizeBindings(next);
  }

  return {
    bindings,
    display(id: string, mac?: boolean) {
      const chord = bindings.value[id];
      return chord ? formatChord(chord, mac) : '';
    },
    resetAll() {
      commit({ ...DEFAULT_SHORTCUTS });
    },
    resetOne(id: string) {
      const definition = getShortcutDefinition(id);
      if (!definition) return;
      commit({ ...bindings.value, [id]: definition.defaultChord });
    },
    setShortcut(id: string, chord: string) {
      const validation = validateAssignment(id, chord, bindings.value);
      if (validation.level === 'error' || validation.issue === 'unchanged') {
        return validation;
      }
      commit({ ...bindings.value, [id]: normalizeChord(chord) ?? '' });
      return validation;
    },
  };
}

/* ============================================================
 * 单次分发
 * ============================================================ */

type ShortcutHandler = () => void;

const handlers = new Map<string, Set<ShortcutHandler>>();
let listening = false;

/**
 * 把一个动作订阅到全局分发器。通常在组件 setup 里调用，组件卸载自动注销；
 * 也可手动调用返回的 dispose。
 *
 * 所有订阅者共用同一个 window 监听，因此不会再出现「两处各自 addEventListener
 * 监听同一个组合键」的冲突结构。
 */
export function onShortcut(id: string, handler: ShortcutHandler): () => void {
  let bucket = handlers.get(id);
  if (!bucket) {
    bucket = new Set();
    handlers.set(id, bucket);
  }
  bucket.add(handler);
  ensureListener();

  const dispose = () => {
    bucket?.delete(handler);
    if (bucket?.size === 0) handlers.delete(id);
  };
  if (getCurrentScope()) onScopeDispose(dispose);
  return dispose;
}

function ensureListener(): void {
  if (listening || typeof window === 'undefined') return;
  window.addEventListener('keydown', (event: KeyboardEvent) => {
    dispatchShortcut(event);
  });
  listening = true;
}

/**
 * 匹配并分发一次键盘事件；返回被触发的动作 id（便于单测断言）。
 *
 * 守卫顺序：
 * 1. `defaultPrevented` / `repeat` —— 锁屏的捕获阶段监听会 preventDefault + stopPropagation，
 *    这里直接跳过，所有全局快捷键在锁屏期间自动失效（安全边界不变）；
 * 2. 输入框 / contenteditable —— 定义没显式 allowInEditable 就不触发；
 * 3. 没有对应订阅者时不 preventDefault，绝不吞掉浏览器原生行为。
 */
export function dispatchShortcut(event: KeyboardEvent): string | null {
  if (event.defaultPrevented || event.repeat) return null;
  const chord = eventToChord(event);
  if (!chord) return null;

  const bindings = ensureBindings().value;
  const id = Object.keys(bindings).find((key) => bindings[key] === chord);
  if (!id) return null;

  const definition = getShortcutDefinition(id);
  if (!definition?.allowInEditable && isEditableTarget(event.target)) return null;

  const bucket = handlers.get(id);
  if (!bucket?.size) return null;

  event.preventDefault();
  for (const handler of [...bucket]) handler();
  return id;
}
