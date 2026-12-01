<script setup lang="ts">
import type { MenuKey } from '@antdv/types';

import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@antdv/shadcn-ui';

import SidebarNavLabel from './SidebarNavLabel.vue';
import type { SidebarNavItemData } from './types';

defineOptions({ name: 'SidebarNavFooter' });

const props = withDefaults(
  defineProps<{
    activeKey?: MenuKey | null;
    items?: SidebarNavItemData[];
  }>(),
  {
    activeKey: undefined,
    items: () => [],
  },
);

const emit = defineEmits<{
  select: [item: SidebarNavItemData];
}>();

function onSelect(item: SidebarNavItemData) {
  if (item.disabled || item.external) return;
  emit('select', item);
}
</script>

<template>
  <SidebarMenu data-menu-ui="sidebar-nav-footer">
    <SidebarMenuItem
      v-for="item in props.items"
      :key="String(item.key)"
      :data-nav-key="String(item.key)"
    >
      <SidebarMenuButton
        :as="item.external ? 'a' : 'button'"
        :tooltip="item.title"
        :aria-current="
          props.activeKey !== undefined && String(props.activeKey) === String(item.key)
            ? 'page'
            : undefined
        "
        :data-active="
          props.activeKey !== undefined && String(props.activeKey) === String(item.key)
        "
        :disabled="item.disabled"
        data-menu-ui="sidebar-nav-link"
        v-bind="
          item.external
            ? { href: item.path, rel: 'noopener noreferrer', target: '_blank' }
            : { type: 'button' }
        "
        @click="onSelect(item)"
      >
        <SidebarNavLabel :item="item" />
      </SidebarMenuButton>
    </SidebarMenuItem>
  </SidebarMenu>
</template>
