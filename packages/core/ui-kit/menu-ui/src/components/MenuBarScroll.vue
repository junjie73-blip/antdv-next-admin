<script setup lang="ts">
import type { ScrollbarType } from '@antdv/common-ui';
import type { MenuKey } from '@antdv/types';

import type { MenuNode, MenuTheme } from '../types';

import { computed, useTemplateRef, watch } from 'vue';

import { Scrollbar } from '@antdv/common-ui';
import { cn } from '@antdv/shared/utils/cn';
import { useHorizontalScroll } from '@antdv/shared/utils/scroll';

import MenuList from './MenuList.vue';
import {
  MenuEdge,
  MenuScrollAction,
  MenuViewport,
} from './structure';

/**
 * 横向菜单的滚动外壳：把原先散在 BasicMenu 里的滚动状态、Scrollbar 引用、
 * 渐隐层与左右箭头整体收进来，BasicMenu 只负责按形态组合组件。
 *
 * 对外只暴露数据类 props（无 emits）：滚动是纯内部行为，选中/展开仍由 BasicMenu
 * 的受控 props 与 provide 上下文决定，重构前后交互语义不变。
 */
defineOptions({ name: 'MenuBarScroll' });

const props = withDefaults(
  defineProps<{
    /** 需要滚进可视区的那一项（通常是当前页面） */
    activeKey?: MenuKey;
    geek?: boolean;
    nodes: MenuNode[];
    /** 关闭时退化为原生横向滚动，不渲染箭头 */
    scrollable?: boolean;
    selectedKeys?: MenuKey[];
    theme?: MenuTheme;
  }>(),
  {
    activeKey: undefined,
    geek: false,
    scrollable: true,
    selectedKeys: () => [],
    theme: 'light',
  },
);

const canScroll = computed(() => props.scrollable);

/**
 * 滚动层由封装的 Scrollbar 提供，`wrap` 就是它内部的滚动元素（`.scrollbar__wrap`）。
 * ref 与 composable 同住在本组件，切换布局形态（卸载横向栏）时监听能完整摘除。
 */
const scrollbarRef = useTemplateRef<ScrollbarType>('menuScrollbar');
const scrollContainer = computed(() => scrollbarRef.value?.wrap);
const scroller = useHorizontalScroll(scrollContainer, { step: 220 });
const dragging = computed(() => scroller.isDragging.value);

/** 选中项变化时滚进可视区（路由跳转、切换一级菜单都走这里） */
watch(
  () => [props.activeKey, props.selectedKeys] as const,
  () => {
    const key = props.activeKey ?? props.selectedKeys[0];
    if (key) scroller.scrollKeyIntoView(key);
  },
  { flush: 'post' },
);

watch(
  () => props.nodes,
  () => scroller.update(),
);

/**
 * 横向菜单的溢出处理：滚动模式下让内容按自身宽度排（`w-max`），
 * 全部项都留在 DOM 里，由外层负责横向滚动；关掉滚动就退回原生滚动条。
 */
const viewportClass = computed(() =>
  cn(
    'relative min-w-0 flex-1',
    !props.scrollable && 'overflow-x-auto',
  ),
);
</script>

<template>
  <MenuViewport :class="viewportClass" @click.capture="scroller.onClickCapture">
    <Scrollbar
      v-if="canScroll"
      ref="menuScrollbar"
      :class="cn(canScroll && 'cursor-grab', dragging && 'cursor-grabbing')"
      root-class="h-full"
      wrap-class="menu-scroll overscroll-x-contain"
      view-class="h-full"
      @pointerdown="scroller.onPointerDown"
      @wheel="scroller.onWheel"
    >
      <MenuList :nodes="nodes" variant="bar" data-menu-tree />
    </Scrollbar>
    <MenuList v-else :nodes="nodes" variant="bar" data-menu-tree />

    <!-- 边缘渐隐：提示还有更多菜单项（箭头只在溢出时出现，这两条同理） -->
    <MenuEdge v-if="scroller.canScrollLeft.value" side="left" />
    <MenuEdge v-if="scroller.canScrollRight.value" side="right" />

    <!--
      箭头浮在滚动区之上，而不是排在它旁边：作为 flex 兄弟节点时箭头一出现就抢走
      滚动视口的宽度，窄屏下两颗箭头能把 `.menu-scroll` 压到 0 宽，而 0 宽的滚动口
      在 Firefox 里连 scrollTo 都不生效（Chromium 只是宽容，不等于正确）。
      浮在视口上就意味着拖拽可能松手在箭头上，所以「拖完吞掉一次 click」的
      `@click.capture` 也跟着上移到了 MenuViewport，而不只是挂在 Scrollbar 上。
    -->
    <MenuScrollAction
      v-if="canScroll && scroller.canScrollLeft.value"
      direction="left"
      :geek="geek"
      :theme="theme"
      @click="scroller.scrollByStep(-1)"
      @dblclick="scroller.scrollToEnd(-1)"
    />
    <MenuScrollAction
      v-if="canScroll && scroller.canScrollRight.value"
      direction="right"
      :geek="geek"
      :theme="theme"
      @click="scroller.scrollByStep(1)"
      @dblclick="scroller.scrollToEnd(1)"
    />
  </MenuViewport>
</template>
