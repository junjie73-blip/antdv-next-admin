<script setup lang="ts">
import type {
  TreeSelectEmits,
  TreeSelectKey,
  TreeSelectNode,
  TreeSelectProps,
  TreeSelectValue,
} from './types';

import { computed, ref, watch } from 'vue';

import { Input } from '@antdv/shadcn-ui';
import { cn } from '@antdv/shared/utils/cn';
import { Check, ChevronDown, ChevronRight, Minus, X } from '@lucide/vue';
import {
  CheckboxIndicator,
  CheckboxRoot,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  TreeItem,
  TreeRoot,
} from 'reka-ui';

import { useGlobalConfig } from '../config-provider';

defineOptions({ name: 'TreeSelect' });

const props = withDefaults(defineProps<TreeSelectProps>(), {
  class: undefined,
  checkable: false,
  clearable: true,
  defaultExpandAll: false,
  disabled: false,
  fieldNames: undefined,
  maxTagCount: undefined,
  modelValue: undefined,
  multiple: false,
  placeholder: '请选择',
  showSearch: false,
  treeData: () => [],
});

const emit = defineEmits<TreeSelectEmits>();
const globalConfig = useGlobalConfig();

const open = ref(false);
const keyword = ref('');
const expanded = ref<string[]>([]);

/** 非受控兜底：父组件只给 prop 不监听时，组件内部仍能响应交互 */
const innerValue = ref<TreeSelectValue>(props.modelValue);
watch(
  () => props.modelValue,
  (value) => {
    innerValue.value = value;
  },
);
const currentValue = computed(() =>
  props.modelValue !== undefined ? props.modelValue : innerValue.value,
);

function emitValue(value: TreeSelectValue) {
  innerValue.value = value;
  emit('update:modelValue', value);
  emit('change', value);
}

const fields = computed(() => ({
  children: props.fieldNames?.children ?? 'children',
  key: props.fieldNames?.key ?? 'key',
  title: props.fieldNames?.title ?? 'title',
}));

function normalize(
  list: Record<string, any>[] | undefined,
  path: string,
): TreeSelectNode[] {
  return (list ?? []).map((data, index): TreeSelectNode => {
    const nodePath = `${path}-${index}`;
    const children = normalize(
      data[fields.value.children] as Record<string, any>[] | undefined,
      nodePath,
    );
    return {
      children,
      data,
      disabled: Boolean(data.disabled),
      hasChildren: children.length > 0,
      key: (data[fields.value.key] ?? nodePath) as TreeSelectKey,
      title: String(data[fields.value.title] ?? ''),
    };
  });
}

const roots = computed(() => normalize(props.treeData, 'n'));

/** 搜索：命中的节点连同它的祖先路径一起保留 */
function filterNodes(
  nodes: TreeSelectNode[],
  kw: string,
): TreeSelectNode[] {
  if (!kw) return nodes;
  const out: TreeSelectNode[] = [];
  for (const node of nodes) {
    const children = filterNodes(node.children, kw);
    if (node.title.toLowerCase().includes(kw) || children.length) {
      out.push({ ...node, children, hasChildren: children.length > 0 });
    }
  }
  return out;
}

const displayRoots = computed(() =>
  filterNodes(roots.value, keyword.value.trim().toLowerCase()),
);

function parentKeys(nodes: TreeSelectNode[], out: string[] = []): string[] {
  for (const node of nodes) {
    if (node.hasChildren) {
      out.push(String(node.key));
      parentKeys(node.children, out);
    }
  }
  return out;
}

/** 默认全展开；有搜索词时自动展开命中路径，清空搜索词后回到默认态 */
watch(
  [() => props.defaultExpandAll, () => props.treeData, keyword],
  () => {
    expanded.value =
      props.defaultExpandAll || keyword.value.trim()
        ? parentKeys(displayRoots.value)
        : [];
  },
  { immediate: true },
);

const selectedKeys = computed<TreeSelectKey[]>(() => {
  const value = currentValue.value;
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null) return [];
  return [value];
});
const selectedSet = computed(() => new Set(selectedKeys.value.map(String)));
const expandedSet = computed(() => new Set(expanded.value));

const nodeByKey = computed(() => {
  const map = new Map<string, TreeSelectNode>();
  function walk(nodes: TreeSelectNode[]) {
    for (const node of nodes) {
      map.set(String(node.key), node);
      walk(node.children);
    }
  }
  walk(roots.value);
  return map;
});

const selectedNodes = computed(() =>
  selectedKeys.value
    .map((key) => nodeByKey.value.get(String(key)))
    .filter((node): node is TreeSelectNode => Boolean(node)),
);

const displayedTags = computed(() => {
  const nodes = selectedNodes.value;
  const max = props.maxTagCount;
  return max !== undefined && max > 0 && nodes.length > max
    ? nodes.slice(0, max)
    : nodes;
});
const restCount = computed(
  () => selectedNodes.value.length - displayedTags.value.length,
);

/** 勾选态：父节点由子树推导，同时算出半选集合 */
const checkState = computed(() => {
  const checked = new Set(selectedKeys.value.map(String));
  const half = new Set<string>();
  function walk(node: TreeSelectNode): boolean {
    if (!node.hasChildren) return checked.has(String(node.key));
    let all = true;
    let any = false;
    for (const child of node.children) {
      if (walk(child)) any = true;
      else if (!child.disabled) all = false;
    }
    const id = String(node.key);
    if (all) checked.add(id);
    else if (any) half.add(id);
    return all;
  }
  for (const node of roots.value) walk(node);
  return { checked, half };
});

function toggleExpand(node: TreeSelectNode) {
  if (props.disabled) return;
  const id = String(node.key);
  const next = new Set(expanded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expanded.value = [...next];
}

function toggleInList(node: TreeSelectNode) {
  const next = new Map(selectedKeys.value.map((key) => [String(key), key]));
  const id = String(node.key);
  if (next.has(id)) next.delete(id);
  else next.set(id, node.key);
  emitValue([...next.values()]);
}

function onSelect(node: TreeSelectNode) {
  if (props.disabled || node.disabled) return;
  if (props.checkable) {
    onCheck(node, !checkState.value.checked.has(String(node.key)));
    return;
  }
  if (props.multiple) {
    toggleInList(node);
    return;
  }
  emitValue(node.key);
  open.value = false;
  keyword.value = '';
}

function onCheck(node: TreeSelectNode, checked: boolean) {
  if (props.disabled || node.disabled) return;
  const next = new Set(checkState.value.checked);
  const keyMap = new Map(selectedKeys.value.map((key) => [String(key), key]));
  function apply(current: TreeSelectNode) {
    if (!current.disabled) {
      const id = String(current.key);
      if (checked) {
        next.add(id);
        keyMap.set(id, current.key);
      } else {
        next.delete(id);
        keyMap.delete(id);
      }
    }
    current.children.forEach(apply);
  }
  apply(node);

  const ordered: TreeSelectKey[] = [];
  function walk(nodes: TreeSelectNode[]) {
    for (const item of nodes) {
      const id = String(item.key);
      if (next.has(id)) ordered.push(keyMap.get(id) ?? item.key);
      walk(item.children);
    }
  }
  walk(roots.value);
  emitValue(ordered);
}

function clear(e: MouseEvent) {
  e.stopPropagation();
  emitValue(props.multiple || props.checkable ? [] : undefined);
  keyword.value = '';
}

function onSearch(value: string | number) {
  keyword.value = String(value);
  emit('search', keyword.value);
}

function onOpenChange(value: boolean) {
  // 触发器是 div，reka 的 disabled 无法落到原生元素上，这里补守卫
  if (props.disabled && value) return;
  open.value = value;
  if (!value) keyword.value = '';
}

/** 触发器是 div（内部要嵌清除按钮），补上 Enter / Space 打开面板 */
function onTriggerKeydown(e: KeyboardEvent) {
  if (props.disabled || e.target !== e.currentTarget) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    open.value = !open.value;
  }
}

/** reka 的 TreeRoot 用字符串 key 与 getChildren 展平数据 */
const getKey = (node: TreeSelectNode | TreeSelectKey) =>
  String(typeof node === 'object' && node !== null ? node.key : node);
const getChildren = (node: TreeSelectNode) =>
  node.hasChildren ? node.children : undefined;
function flattenNodes(nodes: TreeSelectNode[]): TreeSelectNode[] {
  return nodes.flatMap((node) => [node, ...flattenNodes(node.children)]);
}
const rekaSelected = computed(() => {
  const first = selectedKeys.value[0];
  if (first === undefined) return undefined;
  const id = String(first);
  return flattenNodes(roots.value).find((node) => String(node.key) === id);
});
</script>

<template>
  <div data-common-treeselect class="relative w-full min-w-0">
    <PopoverRoot
      :open="open"
      @update:open="onOpenChange"
    >
    <PopoverTrigger as-child :disabled="props.disabled">
      <div
        role="combobox"
        aria-label="树选择"
        :aria-expanded="open"
        :tabindex="props.disabled ? -1 : 0"
        data-common-treeselect-trigger
        @keydown="onTriggerKeydown"
        :class="
          cn(
            'flex min-h-9 w-full min-w-0 items-center gap-1 rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
            props.disabled
              ? 'cursor-not-allowed opacity-50'
              : 'cursor-pointer hover:border-ring/60',
            props.class,
          )
        "
      >
        <span
          v-if="props.multiple || props.checkable"
          class="flex min-w-0 flex-1 flex-wrap items-center gap-1"
        >
          <template v-if="selectedNodes.length">
            <span
              v-for="node in displayedTags"
              :key="String(node.key)"
              data-common-treeselect-tag
              class="max-w-full truncate rounded-sm bg-muted px-1.5 py-0.5 text-xs"
            >
              {{ node.title }}
            </span>
            <span
              v-if="restCount > 0"
              data-common-treeselect-rest
              class="shrink-0 text-xs text-muted-foreground"
            >
              等 {{ restCount }} 项
            </span>
          </template>
          <span
            v-else
            data-common-treeselect-placeholder
            class="min-w-0 flex-1 truncate text-muted-foreground"
          >
            {{ props.placeholder }}
          </span>
        </span>
        <template v-else>
          <span
            v-if="selectedNodes[0]"
            data-common-treeselect-value
            class="min-w-0 flex-1 truncate"
          >
            {{ selectedNodes[0].title }}
          </span>
          <span
            v-else
            data-common-treeselect-placeholder
            class="min-w-0 flex-1 truncate text-muted-foreground"
          >
            {{ props.placeholder }}
          </span>
        </template>

        <button
          v-if="props.clearable && selectedNodes.length && !props.disabled"
          type="button"
          aria-label="清除选择"
          data-common-treeselect-clear
          class="flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          @click="clear"
        >
          <X class="size-3.5" />
        </button>
        <ChevronDown class="size-4 shrink-0 opacity-50" />
      </div>
    </PopoverTrigger>

    <PopoverPortal>
      <PopoverContent
        align="start"
        :side-offset="4"
        data-common-treeselect-panel
        class="z-50 w-[var(--reka-popover-trigger-width)] min-w-48 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-hidden"
      >
        <div v-if="props.showSearch" class="p-1 pb-2">
          <Input
            :model-value="keyword"
            data-common-treeselect-search
            class="h-8"
            placeholder="搜索"
            aria-label="搜索节点"
            @update:model-value="onSearch"
          />
        </div>

        <div class="max-h-60 overflow-y-auto">
          <TreeRoot
            :expanded="expanded"
            :get-children="getChildren"
            :get-key="getKey"
            :items="displayRoots"
            :model-value="rekaSelected"
            data-common-treeselect-tree
            class="w-full text-sm"
          >
            <template #default="{ flattenItems }">
              <TreeItem
                v-for="item in flattenItems"
                :key="item._id"
                v-bind="item.bind"
                :level="item.level"
                :disabled="props.disabled || item.value.disabled"
                data-common-treeselect-node
                :data-key="String(item.value.key)"
                :class="
                  cn(
                    'flex items-center gap-1 rounded-sm py-1.5 pr-2 text-sm outline-none',
                    !props.disabled && !item.value.disabled
                      ? 'cursor-pointer hover:bg-accent'
                      : '',
                    selectedSet.has(String(item.value.key))
                      ? 'bg-primary/10 text-primary'
                      : '',
                  )
                "
                :style="{ paddingLeft: `${item.level * 16 + 4}px` }"
                @click="onSelect(item.value)"
              >
                <button
                  v-if="item.hasChildren"
                  type="button"
                  aria-label="展开或收起"
                  data-common-treeselect-switcher
                  class="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted"
                  @click.stop="toggleExpand(item.value)"
                >
                  <ChevronRight
                    :class="
                      cn(
                        'size-3.5 transition-transform',
                        expandedSet.has(String(item.value.key)) && 'rotate-90',
                      )
                    "
                  />
                </button>
                <span v-else class="size-5 shrink-0"></span>

                <span
                  v-if="props.checkable"
                  data-common-treeselect-checkbox
                  class="shrink-0"
                  @click.stop
                >
                  <CheckboxRoot
                    :model-value="
                      checkState.half.has(String(item.value.key))
                        ? 'indeterminate'
                        : checkState.checked.has(String(item.value.key))
                    "
                    :disabled="props.disabled || item.value.disabled"
                    data-slot="checkbox"
                    class="peer size-4 shrink-0 rounded-[4px] border border-input shadow-xs transition-shadow data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                    @update:model-value="
                      (value: any) =>
                        onCheck(item.value, value === true)
                    "
                  >
                    <CheckboxIndicator
                      data-slot="checkbox-indicator"
                      class="grid size-full place-content-center text-current"
                    >
                      <Minus
                        v-if="checkState.half.has(String(item.value.key))"
                        class="size-3"
                      />
                      <Check v-else class="size-3.5" />
                    </CheckboxIndicator>
                  </CheckboxRoot>
                </span>

                <span class="min-w-0 truncate">{{ item.value.title }}</span>
              </TreeItem>
            </template>
          </TreeRoot>

          <div
            v-if="!displayRoots.length"
            data-common-treeselect-empty
            class="py-6 text-center text-xs text-muted-foreground"
          >
            {{ globalConfig.emptyText }}
          </div>
        </div>
      </PopoverContent>
    </PopoverPortal>
    </PopoverRoot>
  </div>
</template>
