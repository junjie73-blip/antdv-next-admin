<script setup lang="ts">
import MenuPrimitive from './MenuPrimitive.vue';

/**
 * 菜单根容器：语义 `nav` + 快照钩子 `[data-menu-root]`。
 *
 * 形态/主题/排版类仍由 BasicMenu 以 attrs 传入（`data-menu-mode`、
 * `data-menu-theme`、`class`），经属性透传落到同一个 nav 上，DOM 契约不变。
 */
defineOptions({ name: 'MenuRoot' });
</script>

<template>
  <MenuPrimitive
    as="nav"
    aria-label="menu"
    data-menu-root
    data-menu-slot="root"
  >
    <slot></slot>
  </MenuPrimitive>
</template>
