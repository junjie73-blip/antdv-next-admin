<script setup lang="ts">
import type { MenuTheme } from '../../types';

import { computed } from 'vue';

import { IconifyIcon as Icon } from '@antdv/icons/icon';
import { cn } from '@antdv/shared/utils/cn';

import { menuRuntime } from '../../config';
import MenuPrimitive from './MenuPrimitive.vue';

/**
 * 横向滚动箭头。
 *
 * 与 shadcn Button 一样从 reka-ui `Primitive` 的 `as` 多态派生；这里**不套**
 * `buttonVariants`（默认的主色底 / h-9 / rounded-md / [&_svg]:size-4 会覆盖既有
 * 箭头样式），保留旧模板逐条对齐的类名，确保像素级零偏差。
 *
 * `@click`（单步滚动）与 `@dblclick`（滚到端点）由 BasicMenu 直接挂在本组件上，
 * 经属性透传落到真实 button；文案走 `menuRuntime.t`，与旧实现同一注入点。
 */
defineOptions({ name: 'MenuScrollAction' });

const props = withDefaults(
  defineProps<{
    direction: 'left' | 'right';
    geek?: boolean;
    theme?: MenuTheme;
  }>(),
  { geek: false, theme: 'light' },
);

const sign = computed(() => (props.direction === 'left' ? -1 : 1));
const labelKey = computed(() =>
  props.direction === 'left'
    ? 'shell.scrollMenuLeft'
    : 'shell.scrollMenuRight',
);
const hintKey = computed(() =>
  props.direction === 'left'
    ? 'shell.scrollHintLeft'
    : 'shell.scrollHintRight',
);

const actionClass = computed(() =>
  cn(
    'absolute inset-y-0 z-20 my-auto flex size-7 cursor-pointer items-center justify-center rounded-full border',
    'transition-colors duration-200',
    props.theme === 'dark' || props.geek
      ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    props.direction === 'left' ? 'left-0' : 'right-0',
  ),
);
</script>

<template>
  <MenuPrimitive
    as="button"
    type="button"
    :aria-label="menuRuntime.t(labelKey)"
    :class="actionClass"
    :data-menu-scroll="sign"
    data-menu-slot="scroll-action"
    :title="menuRuntime.t(hintKey)"
  >
    <Icon
      :icon="props.direction === 'left' ? 'carbon:chevron-left' : 'carbon:chevron-right'"
    />
  </MenuPrimitive>
</template>
