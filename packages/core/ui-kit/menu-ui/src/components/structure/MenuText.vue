<script setup lang="ts">
import MenuPrimitive from './MenuPrimitive.vue';

/**
 * 行内文字/装饰节点的 `span` 载体。
 *
 * 图标槽、标题、徽标、附加文字、选中竖条、徽标圆点都用它承载；
 * class / data-* / aria-hidden 由调用方透传，`data-menu-slot="text"` 只作结构标记。
 */
defineOptions({ name: 'MenuText' });
</script>

<template>
  <MenuPrimitive as="span" data-menu-slot="text">
    <slot></slot>
  </MenuPrimitive>
</template>
