<script setup lang="ts">
import type { MenuConfig, MenuKey } from '@antdv/types';

import { computed } from 'vue';

import { cn } from '@antdv/shared/utils/cn';

import MenuBarScroll from './components/MenuBarScroll.vue';
import MenuList from './components/MenuList.vue';
import { MenuRoot } from './components/structure';
import { provideMenuContext } from './context';
import { toMenuNodes } from './menu-tree';
import { useMenuStyle } from './useMenuStyle';

defineOptions({ name: 'BasicMenu' });

const props = withDefaults(
  defineProps<{
    /**
     * 横向形态下要滚进可视区的那一项（通常是当前页面）。
     * 迁移前传的是下标，靠 antd 的内部类去查节点；自绘后每项都带
     * `data-menu-key`，按 key 定位比按下标稳（截断、过滤都不影响）。
     */
    activeKey?: MenuKey;
    /** 侧栏折叠（只影响 inline：折叠后文字收起、子菜单改浮层） */
    collapsed?: boolean;
    /** 极客主题：选中色固定为荧光绿，不跟随明暗 */
    geek?: boolean;
    /** 缺图标的项也占一个图标位（侧栏要一列文字对齐，顶栏不需要） */
    keepIconSlot?: boolean;
    /** 每级缩进量，对应迁移前 antd 的 `inline-indent`（默认 16 而非 antd 的 24） */
    inlineIndent?: number;
    /** 只渲染到该深度：混合布局的一级导航传 1，水平布局传 Infinity */
    maxDepth?: number;
    menus: MenuConfig[];
    mode?: 'horizontal' | 'inline';
    /** 受控展开集：手风琴/路由定位策略留在应用侧，包内不自己记 */
    openKeys?: MenuKey[];
    /** 关闭时退化为原生横向滚动，不渲染箭头 */
    scrollable?: boolean;
    selectedKeys?: MenuKey[];
    theme?: 'dark' | 'light';
    /** 是否渲染子节点 */
    withChildren?: boolean;
  }>(),
  {
    activeKey: undefined,
    collapsed: false,
    geek: false,
    inlineIndent: 16,
    keepIconSlot: false,
    maxDepth: Infinity,
    mode: 'inline',
    openKeys: () => [],
    scrollable: true,
    selectedKeys: () => [],
    theme: 'light',
    withChildren: true,
  },
);

const emit = defineEmits<{
  select: [key: MenuKey];
  'update:openKeys': [keys: MenuKey[]];
}>();

const nodes = computed(() =>
  toMenuNodes(props.menus, {
    maxDepth: props.maxDepth,
    withChildren: props.withChildren,
  }),
);

const selectedSet = computed(() => new Set(props.selectedKeys));
const openSet = computed(() => new Set(props.openKeys));

const style = useMenuStyle(() => ({
  collapsed: props.collapsed,
  geek: props.geek,
  mode: props.mode,
  theme: props.theme,
}));

provideMenuContext({
  collapsed: computed(() => props.collapsed),
  indent: computed(() => props.inlineIndent),
  keepIconSlot: props.keepIconSlot,
  openKeys: openSet,
  selectedKeys: selectedSet,
  select: (node) => emit('select', node.key),
  style,
  // 只增删被点的那一项：级联收起与手风琴策略留在应用侧（迁移前在 `useSidebarMenu` 里算）
  toggle: (node) => {
    const keys = props.openKeys;
    emit(
      'update:openKeys',
      openSet.value.has(node.key)
        ? keys.filter((key) => key !== node.key)
        : [...keys, node.key],
    );
  },
});

const isHorizontal = computed(() => props.mode === 'horizontal');

const rootClass = computed(() =>
  cn(
    'menu-root min-w-0',
    isHorizontal.value
      ? cn('flex flex-1 items-center gap-1', props.scrollable && 'w-full')
      : 'flex flex-col',
  ),
);
</script>

<template>
  <!--
    纯组合式模板：所有容器/控件都来自结构层与 MenuBarScroll 封装组件，
    本文件不再直接出现 nav / div / button 等原生 HTML 标签，也不再持有滚动状态。
    封装组件统一基于 reka-ui Primitive 的 as 多态，属性与事件原样透传，
    DOM 结构（nav > ul[data-menu-tree] > li.menu-item > button/a）保持不变。
  -->
  <MenuRoot
    :class="rootClass"
    :data-menu-mode="mode"
    :data-menu-theme="theme"
  >
    <!-- 内联形态（侧栏 / 图标栏 / 浮层）不套滚动容器：滚动条归布局壳管，这里只管排版 -->
    <MenuList
      v-if="!isHorizontal"
      :nodes="nodes"
      variant="inline"
      data-menu-tree
    />
    <MenuBarScroll
      v-else
      :active-key="activeKey"
      :geek="geek"
      :nodes="nodes"
      :scrollable="scrollable"
      :selected-keys="selectedKeys"
      :theme="theme"
    />
  </MenuRoot>
</template>

<style>
/*
 * 不写 scoped：`.menu-scroll` 是 Scrollbar 组件内部的包裹层，拿不到本组件的
 * data-v 属性，scoped 会整条失配。类名够独特，不会误伤别处。
 * `touch-action` 让触摸板/触屏的横向手势落在这一层，纵向仍交给页面滚动。
 */
.menu-scroll {
  -webkit-overflow-scrolling: touch;
  touch-action: pan-x;
}
</style>
