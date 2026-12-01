<script setup lang="ts">
import { computed } from 'vue';

import MenuPrimitive from './MenuPrimitive.vue';

/**
 * 一行菜单的可点击主体。
 *
 * 替换掉旧模板里的动态 `<component :is="node.external ? 'a' : 'button'">`：
 * 标签选择改由 `as` 驱动，外链仍是真 `<a>`、普通项仍是真 `<button>`。
 * aria-* / data-* / class / style / disabled / href / target / rel / type / role
 * 以及 `@click` 全部由 MenuRow 透传，DOM 属性与事件语义和迁移前逐项一致。
 */
defineOptions({ name: 'MenuRowAction' });

const props = defineProps<{
  /** 非空即外链，渲染成 a 且不参与选中态 */
  external?: string;
}>();

const tag = computed(() => (props.external ? 'a' : 'button'));
</script>

<template>
  <MenuPrimitive :as="tag" data-menu-slot="row-action">
    <slot></slot>
  </MenuPrimitive>
</template>
