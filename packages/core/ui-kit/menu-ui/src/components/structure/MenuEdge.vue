<script setup lang="ts">
import { computed } from 'vue';

import { cn } from '@antdv/shared/utils/cn';

import MenuPrimitive from './MenuPrimitive.vue';

/**
 * 横向滚动两侧的渐隐层：纯装饰、不接事件。
 *
 * 原来是两段重复的手写 div，这里收成一个 `side` prop 驱动的封装组件；
 * 类名逐条照抄旧模板，视觉完全一致。
 */
defineOptions({ name: 'MenuEdge' });

const props = withDefaults(
  defineProps<{ side?: 'left' | 'right' }>(),
  { side: 'left' },
);

const edgeClass = computed(() =>
  cn(
    'pointer-events-none absolute inset-y-0 w-8',
    props.side === 'left'
      ? 'left-0 bg-linear-to-r from-white to-transparent dark:from-gray-800'
      : 'right-0 bg-linear-to-l from-white to-transparent dark:from-gray-800',
  ),
);
</script>

<template>
  <MenuPrimitive
    as="div"
    :class="edgeClass"
    :data-menu-edge="props.side"
    data-menu-slot="edge"
  />
</template>
