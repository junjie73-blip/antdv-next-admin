<script setup lang="ts">
import type { MenuKey } from '@antdv/types';

import type { Ref } from 'vue';
import type { SidebarProps } from '@antdv/shadcn-ui';

import { useVModel } from '@vueuse/core';

import AppSidebar from './AppSidebar.vue';
import SidebarShell from './SidebarShell.vue';
import type { SidebarNavGroupData, SidebarNavItemData } from './types';

defineOptions({ name: 'SidebarMailLayout' });

const props = withDefaults(
  defineProps<{
    activeKey?: MenuKey | null;
    brand?: string;
    brandIcon?: string;
    collapsible?: SidebarProps['collapsible'];
    defaultOpenKeys?: MenuKey[];
    footerItems?: SidebarNavItemData[];
    groups?: SidebarNavGroupData[];
    listTitle?: string;
    openKeys?: MenuKey[];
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
    listTitle: undefined,
    openKeys: undefined,
    variant: 'sidebar',
  },
);

const emit = defineEmits<{
  select: [item: SidebarNavItemData];
  'update:openKeys': [keys: MenuKey[]];
}>();

const openModel = useVModel(props, 'openKeys', emit, {
  defaultValue: props.defaultOpenKeys,
  passive: (props.openKeys === undefined) as false,
}) as Ref<MenuKey[]>;
</script>

<template>
  <SidebarShell data-menu-ui="sidebar-mail-layout">
    <template #sidebar>
      <slot name="sidebar">
        <AppSidebar
          :active-key="props.activeKey"
          :brand="props.brand"
          :brand-icon="props.brandIcon"
          :collapsible="props.collapsible"
          :footer-items="props.footerItems"
          :groups="props.groups"
          :open-keys="openModel"
          :variant="props.variant"
          @select="(item) => emit('select', item)"
          @update:open-keys="(keys) => (openModel = keys)"
        />
      </slot>
    </template>

    <template #header><slot name="header" /></template>

    <!-- 官网双栏邮件布局：侧栏之外再分「列表 / 详情」，窄屏改为上下堆叠 -->
    <div
      class="grid h-full min-h-0 grid-cols-1 md:grid-cols-[minmax(200px,240px)_minmax(0,1fr)]"
      data-menu-ui="mail-columns"
    >
      <aside
        class="flex min-h-0 flex-col border-b md:border-r md:border-b-0"
        data-menu-ui="mail-list"
      >
        <div v-if="props.listTitle" class="shrink-0 border-b px-4 py-3 text-sm font-semibold">
          {{ props.listTitle }}
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto">
          <slot name="list" />
        </div>
      </aside>
      <section class="min-h-0 overflow-y-auto" data-menu-ui="mail-detail">
        <slot name="detail" />
      </section>
    </div>
  </SidebarShell>
</template>
