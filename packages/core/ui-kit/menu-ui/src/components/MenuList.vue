<script setup lang="ts">
import type { MenuNode } from '../types';
import type { MenuVariant } from '../useMenuStyle';

import { useMenuContext } from '../context';
import MenuItem from './MenuItem.vue';
import { MenuGroup } from './structure';

defineOptions({ name: 'MenuList' });

const props = defineProps<{
  /** 浮层内的缩进基准（面板第一级视作 depth 1） */
  baseDepth?: number;
  nodes: MenuNode[];
  variant: MenuVariant;
}>();

const context = useMenuContext();
</script>

<template>
  <!--
    一层菜单统一用 `MenuGroup` 承载（内部仍是语义 ul[role=menubar]）。
    variant 决定排向（横向条 flex-row、内联与浮层 flex-column），
    三处共用一份 DOM 结构，样式差异全部来自 `useMenuStyle`。
    父级传下来的 `[data-menu-tree]` 由属性透传落到这同一个 ul。
  -->
  <MenuGroup
    :class="context.style.listClass(props.variant)"
    :data-menu-variant="props.variant"
  >
    <MenuItem
      v-for="node in props.nodes"
      :key="node.key"
      :base-depth="props.baseDepth"
      :node="node"
      :variant="props.variant"
    />
  </MenuGroup>
</template>
