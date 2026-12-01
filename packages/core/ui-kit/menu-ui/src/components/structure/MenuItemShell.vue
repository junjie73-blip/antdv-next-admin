<script setup lang="ts">
import MenuPrimitive from './MenuPrimitive.vue';

/**
 * 单个菜单项的 `li` 外壳：`li.menu-item[role=none]`。
 *
 * 保留 `.menu-item` 与 `role=none` 两个既有契约：e2e 用 `.menu-item` 取顶层项，
 * 读屏靠 role 把语义交给内部 `menuitem` 行。
 */
defineOptions({ name: 'MenuItemShell' });
</script>

<template>
  <MenuPrimitive
    as="li"
    class="menu-item relative"
    role="none"
    data-menu-slot="item"
  >
    <slot></slot>
  </MenuPrimitive>
</template>
