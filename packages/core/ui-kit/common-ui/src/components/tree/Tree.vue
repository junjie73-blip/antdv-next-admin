<script setup lang="ts">
import type {
  NormalTreeNode,
  TreeContext,
  TreeFieldNames,
  TreeKey,
} from './types';

import { computed, ref } from 'vue';

import { Check, ChevronRight, Minus } from '@lucide/vue';
import { cn } from '@antdv/shared/utils/cn';
import { CheckboxIndicator, CheckboxRoot, TreeItem, TreeRoot } from 'reka-ui';

import { treeKey } from './types';

defineOptions({ name: 'Tree' });

const props = withDefaults(
  defineProps<{
    blockNode?: boolean;
    checkable?: boolean;
    checkedKeys?: TreeKey[];
    defaultCheckedKeys?: TreeKey[];
    defaultExpandAll?: boolean;
    defaultExpandedKeys?: TreeKey[];
    defaultSelectedKeys?: TreeKey[];
    expandedKeys?: TreeKey[];
    fieldNames?: TreeFieldNames;
    selectable?: boolean;
    selectedKeys?: TreeKey[];
    treeData?: Record<string, any>[];
  }>(),
  {
    blockNode: false,
    checkable: false,
    checkedKeys: undefined,
    defaultCheckedKeys: () => [],
    defaultExpandAll: false,
    defaultExpandedKeys: () => [],
    defaultSelectedKeys: () => [],
    expandedKeys: undefined,
    fieldNames: undefined,
    selectable: true,
    selectedKeys: undefined,
    treeData: () => [],
  },
);

const emit = defineEmits<{
  check: [TreeKey[], { checkedNodes: Record<string, any>[] }];
  expand: [TreeKey[]];
  select: [TreeKey[], { node: Record<string, any>; selected: boolean }];
  'update:checkedKeys': [TreeKey[]];
  'update:expandedKeys': [TreeKey[]];
  'update:selectedKeys': [TreeKey[]];
}>();

const fields = computed(() => ({
  children: props.fieldNames?.children ?? 'children',
  key: props.fieldNames?.key ?? 'key',
  title: props.fieldNames?.title ?? 'title',
}));

function normalize(list: Record<string, any>[] | undefined, path: string) {
  return (list ?? []).map((data, index): NormalTreeNode => {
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
      key: (data[fields.value.key] ?? nodePath) as TreeKey,
      title: String(data[fields.value.title] ?? ''),
    };
  });
}

const roots = computed(() => normalize(props.treeData, 'n'));

function parentKeys(nodes: NormalTreeNode[], out: TreeKey[] = []) {
  for (const node of nodes) {
    if (node.hasChildren) {
      out.push(node.key);
      parentKeys(node.children, out);
    }
  }
  return out;
}

/** null = 还没人手动开合过，跟随 `defaultExpandAll` / 初始键 */
const innerExpanded = ref<null | TreeKey[]>(null);
const innerSelected = ref<TreeKey[]>([...props.defaultSelectedKeys]);
const innerChecked = ref<TreeKey[]>([...props.defaultCheckedKeys]);

const expandedList = computed(() => {
  if (props.expandedKeys !== undefined) return props.expandedKeys;
  if (innerExpanded.value !== null) return innerExpanded.value;
  if (props.defaultExpandAll) return parentKeys(roots.value);
  return props.defaultExpandedKeys;
});

const selectedList = computed(() => props.selectedKeys ?? innerSelected.value);
const checkedList = computed(() => props.checkedKeys ?? innerChecked.value);

const expandedSet = computed(() => new Set(expandedList.value.map(treeKey)));
const selectedSet = computed(() => new Set(selectedList.value.map(treeKey)));
const checkedSet = computed(() => new Set(checkedList.value.map(treeKey)));

/** 父节点不写在 checkedKeys 里也算选中：由子树推导，同时得到半选集合 */
function deriveChecked(source: Set<string>) {
  const checked = new Set(source);
  const half = new Set<string>();

  function walk(node: NormalTreeNode): boolean {
    if (!node.hasChildren) return checked.has(treeKey(node.key));
    let all = true;
    let any = false;
    for (const child of node.children) {
      const childChecked = walk(child);
      if (childChecked) any = true;
      else if (!child.disabled) all = false;
    }
    const id = treeKey(node.key);
    if (all) checked.add(id);
    else if (any) half.add(id);
    return all;
  }
  for (const node of roots.value) walk(node);

  return { checked, half };
}

function flattenKeys(source: Set<string>) {
  const out: TreeKey[] = [];
  function walk(nodes: NormalTreeNode[]) {
    for (const node of nodes) {
      if (source.has(treeKey(node.key))) out.push(node.key);
      walk(node.children);
    }
  }
  walk(roots.value);
  return out;
}

function findData(key: TreeKey) {
  function walk(nodes: NormalTreeNode[]): Record<string, any> | undefined {
    for (const node of nodes) {
      if (treeKey(node.key) === treeKey(key)) return node.data;
      const found = walk(node.children);
      if (found) return found;
    }
    return undefined;
  }
  return walk(roots.value);
}

const checkState = computed(() => deriveChecked(checkedSet.value));

function onExpand(node: NormalTreeNode) {
  const id = treeKey(node.key);
  const next = new Set(expandedSet.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  const keys = [...next];
  if (props.expandedKeys === undefined) innerExpanded.value = keys;
  emit('update:expandedKeys', keys);
  emit('expand', keys);
}

function onSelect(node: NormalTreeNode) {
  if (!props.selectable || node.disabled) return;
  const id = treeKey(node.key);
  const selected = !selectedSet.value.has(id);
  const keys = selected ? [node.key] : [];
  if (props.selectedKeys === undefined) innerSelected.value = keys;
  emit('update:selectedKeys', keys);
  emit('select', keys, { node: node.data, selected });
}

function onCheck(node: NormalTreeNode, checked: boolean) {
  const next = new Set(checkedSet.value);
  function apply(current: NormalTreeNode) {
    if (!current.disabled) {
      const id = treeKey(current.key);
      if (checked) next.add(id);
      else next.delete(id);
    }
    current.children.forEach(apply);
  }
  apply(node);

  const keys = flattenKeys(deriveChecked(next).checked);
  if (props.checkedKeys === undefined) innerChecked.value = keys;
  emit('update:checkedKeys', keys);
  emit('check', keys, {
    checkedNodes: keys.map((key) => findData(key)).filter(Boolean) as Record<
      string,
      any
    >[],
  });
}

const context = computed<TreeContext>(() => ({
  blockNode: props.blockNode,
  checkable: props.checkable,
  checkedKeys: checkState.value.checked,
  expandedKeys: expandedSet.value,
  halfCheckedKeys: checkState.value.half,
  onCheck,
  onExpand,
  onSelect,
  selectable: props.selectable,
  selectedKeys: selectedSet.value,
}));

/** reka-ui TreeRoot 用字符串 key 与 getChildren 展平数据；model-value 传的是节点对象，选中态比较时 getKey 也会收到裸 key */
const getKey = (node: NormalTreeNode | TreeKey) =>
  treeKey(typeof node === 'object' && node !== null ? node.key : node);
const getChildren = (node: NormalTreeNode) =>
  node.hasChildren ? node.children : undefined;

/** reka 只读这些受控值来决定展开哪些节点、哪一行处于选中态；状态写入全由本组件的 click handler 驱动，避免与 reka 内部状态机互相触发 */
const rekaExpanded = computed(() => expandedList.value.map(treeKey));
function flattenNodes(nodes: NormalTreeNode[]): NormalTreeNode[] {
  return nodes.flatMap((node) => [node, ...flattenNodes(node.children)]);
}

const rekaSelected = computed(() => {
  if (selectedList.value.length === 0) return undefined;
  const key = treeKey(selectedList.value[0]!);
  return flattenNodes(roots.value).find((node) => treeKey(node.key) === key);
});
</script>

<template>
  <TreeRoot
    :expanded="rekaExpanded"
    :get-children="getChildren"
    :get-key="getKey"
    :items="roots"
    :model-value="rekaSelected"
    data-common-tree
    class="w-full text-sm"
  >
    <template #default="{ flattenItems }">
      <div class="flex flex-col">
        <TreeItem
          v-for="item in flattenItems"
          :key="item._id"
          v-bind="item.bind"
          :level="item.level"
          :disabled="item.value.disabled"
          data-common-tree-node
          :data-key="treeKey(item.value.key)"
          :class="
            cn(
              'flex items-center gap-1 rounded-sm py-1 pr-2 text-sm outline-none',
              props.blockNode ? 'w-full' : '',
              props.selectable && !item.value.disabled
                ? 'hover:bg-muted cursor-pointer'
                : '',
              selectedSet.has(treeKey(item.value.key))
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
            aria-label="展开/收起"
            data-common-tree-switcher
            class="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted"
            @click.stop="onExpand(item.value)"
          >
            <ChevronRight
              :class="
                cn(
                  'size-3.5 transition-transform',
                  expandedSet.has(treeKey(item.value.key)) && 'rotate-90',
                )
              "
            />
          </button>
          <span v-else class="size-5 shrink-0"></span>

          <span
            v-if="props.checkable"
            data-common-tree-checkbox
            class="shrink-0"
            @click.stop
          >
            <CheckboxRoot
              :model-value="
                context.halfCheckedKeys.has(treeKey(item.value.key))
                  ? 'indeterminate'
                  : context.checkedKeys.has(treeKey(item.value.key))
              "
              :disabled="item.value.disabled"
              data-slot="checkbox"
              class="peer size-4 shrink-0 rounded-[4px] border border-input shadow-xs transition-shadow data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
              @update:model-value="
                (value: any) => onCheck(item.value, value === true)
              "
            >
              <CheckboxIndicator
                data-slot="checkbox-indicator"
                class="grid size-full place-content-center text-current"
              >
                <Minus v-if="context.halfCheckedKeys.has(treeKey(item.value.key))" class="size-3" />
                <Check v-else class="size-3.5" />
              </CheckboxIndicator>
            </CheckboxRoot>
          </span>

          <span class="min-w-0 truncate">{{ item.value.title }}</span>
        </TreeItem>
      </div>
    </template>
  </TreeRoot>
</template>
