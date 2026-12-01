<script setup lang="ts">
import MenuPrimitive from './MenuPrimitive.vue';

/**
 * 横向形态的滚动视口外壳。
 *
 * `class`（含关闭滚动时的原生横向滚动）与 `@click.capture` 都由 BasicMenu 透传，
 * 后者是「拖拽结束吞掉一次 click」的守卫，必须落在这个包裹层而不是 Scrollbar 上。
 */
defineOptions({ name: 'MenuViewport' });
</script>

<template>
  <MenuPrimitive as="div" data-menu-slot="viewport">
    <slot></slot>
  </MenuPrimitive>
</template>
