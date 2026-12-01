<script setup lang="ts">
import MenuPrimitive from './MenuPrimitive.vue';

/**
 * 一层菜单的 `ul` 容器：role=menubar + `[data-menu-list]`。
 *
 * `class`（listClass）、`data-menu-variant` 与 BasicMenu 传下来的 `[data-menu-tree]`
 * 都靠属性透传落到同一个 ul；e2e 的 `[data-menu-tree] > .menu-item` 因此保持不变。
 */
defineOptions({ name: 'MenuGroup' });
</script>

<template>
  <MenuPrimitive
    as="ul"
    role="menubar"
    data-menu-list
    data-menu-slot="group"
  >
    <slot></slot>
  </MenuPrimitive>
</template>
