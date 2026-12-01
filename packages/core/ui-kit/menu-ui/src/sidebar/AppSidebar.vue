<script setup lang="ts">
import type { MenuKey } from '@antdv/types';

import type { Ref } from 'vue';
import type { SidebarProps } from '@antdv/shadcn-ui';

import { computed } from 'vue';

import { IconifyIcon as Icon } from '@antdv/icons/icon';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@antdv/shadcn-ui';
import { useVModel as useVueUseVModel } from '@vueuse/core';

import SidebarNavFooter from './SidebarNavFooter.vue';
import SidebarNavGroup from './SidebarNavGroup.vue';
import type { SidebarNavGroupData, SidebarNavItemData } from './types';

defineOptions({ name: 'AppSidebar' });

const props = withDefaults(
  defineProps<{
    activeKey?: MenuKey | null;
    brand?: string;
    brandIcon?: string;
    collapsible?: SidebarProps['collapsible'];
    defaultOpenKeys?: MenuKey[];
    footerItems?: SidebarNavItemData[];
    groups?: SidebarNavGroupData[];
    openKeys?: MenuKey[];
    side?: SidebarProps['side'];
    variant?: SidebarProps['variant'];
  }>(),
  {
    activeKey: undefined,
    brand: undefined,
    brandIcon: undefined,
    collapsible: 'icon',
    defaultOpenKeys: () => [],
    footerItems: () => [],
    groups: () => [],
    openKeys: undefined,
    side: 'left',
    variant: 'sidebar',
  },
);

const emit = defineEmits<{
  select: [item: SidebarNavItemData];
  'update:openKeys': [keys: MenuKey[]];
}>();

/** activeKey 命中深层叶子时，默认把它的祖先目录展开 */
function ancestorsOf(key?: MenuKey | null): MenuKey[] {
  if (key === undefined || key === null) return [];
  const walk = (
    items: SidebarNavItemData[],
    path: MenuKey[],
  ): MenuKey[] | undefined => {
    for (const item of items) {
      if (String(item.key) === String(key)) return path;
      const found = walk(item.children ?? [], [...path, item.key]);
      if (found) return found;
    }
    return undefined;
  };
  for (const group of props.groups) {
    const found = walk(group.items, []);
    if (found) return found;
  }
  return [];
}

const resolvedDefaultOpenKeys = computed(() => {
  if (props.defaultOpenKeys.length > 0) return props.defaultOpenKeys;
  return ancestorsOf(props.activeKey);
});

const openModel = useVueUseVModel(props, 'openKeys', emit, {
  defaultValue: resolvedDefaultOpenKeys.value,
  passive: (props.openKeys === undefined) as false,
}) as Ref<MenuKey[]>;

function onSelect(item: SidebarNavItemData) {
  emit('select', item);
}

function onOpenChange(keys: MenuKey[]) {
  openModel.value = keys;
}
</script>

<template>
  <Sidebar
    :collapsible="props.collapsible"
    :side="props.side"
    :variant="props.variant"
    data-menu-ui="app-sidebar"
  >
    <SidebarHeader>
      <slot name="header">
        <SidebarMenu v-if="props.brand || props.brandIcon">
          <SidebarMenuItem>
            <SidebarMenuButton
              :tooltip="props.brand"
              class="data-[size=lg]:h-12"
              size="lg"
            >
              <span
                v-if="props.brandIcon"
                class="flex size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-accent text-sidebar-accent-foreground"
              >
                <Icon :icon="props.brandIcon" class="size-4" />
              </span>
              <span
                class="grid min-w-0 flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden"
              >
                <span class="truncate font-semibold">{{ props.brand }}</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </slot>
    </SidebarHeader>

    <SidebarContent>
      <slot
        name="content"
        :active-key="props.activeKey"
        :open-keys="openModel"
      >
        <SidebarNavGroup
          v-for="group in props.groups"
          :key="String(group.key)"
          :active-key="props.activeKey"
          :group="group"
          :open-keys="openModel"
          @select="onSelect"
          @update:open-keys="onOpenChange"
        />
      </slot>
      <slot name="content-after" />
    </SidebarContent>

    <SidebarFooter v-if="props.footerItems.length > 0 || $slots.footer">
      <slot name="footer">
        <SidebarNavFooter
          :active-key="props.activeKey"
          :items="props.footerItems"
          @select="onSelect"
        />
      </slot>
    </SidebarFooter>

    <SidebarRail v-if="props.collapsible !== 'none'" />
  </Sidebar>
</template>
