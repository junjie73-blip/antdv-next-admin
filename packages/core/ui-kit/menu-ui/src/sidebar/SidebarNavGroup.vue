<script setup lang="ts">
import type { MenuKey } from '@antdv/types';

import type { Ref } from 'vue';

import { computed } from 'vue';

import { IconifyIcon as Icon } from '@antdv/icons/icon';
import { cn } from '@antdv/shared/utils/cn';
import { useVModel } from '@vueuse/core';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
} from '@antdv/shadcn-ui';

import SidebarNavItem from './SidebarNavItem.vue';
import type { SidebarNavGroupData, SidebarNavItemData } from './types';

defineOptions({ name: 'SidebarNavGroup' });

const props = withDefaults(
  defineProps<{
    activeKey?: MenuKey | null;
    group: SidebarNavGroupData;
    open?: boolean;
    openKeys?: MenuKey[];
  }>(),
  {
    activeKey: undefined,
    open: undefined,
    openKeys: undefined,
  },
);

const emit = defineEmits<{
  select: [item: SidebarNavItemData];
  'update:open': [open: boolean];
  'update:openKeys': [keys: MenuKey[]];
}>();

const groupOpen = useVModel(props, 'open', emit, {
  defaultValue: props.group.defaultOpen ?? true,
  passive: (props.open === undefined) as false,
}) as Ref<boolean>;

const label = computed(() => props.group.label ?? '');
const collapsible = computed(() => Boolean(props.group.collapsible && label.value));

function bubbleOpenKeys(keys: MenuKey[]) {
  emit('update:openKeys', keys);
}
</script>

<template>
  <SidebarGroup
    :data-menu-ui="collapsible ? 'sidebar-nav-group-collapsible' : 'sidebar-nav-group'"
    :data-nav-group="String(props.group.key)"
  >
    <Collapsible
      v-if="collapsible"
      :open="groupOpen"
      class="group/collapsible w-full"
      @update:open="(value: boolean) => (groupOpen = value)"
    >
      <SidebarGroupLabel as-child>
        <CollapsibleTrigger
          :aria-label="label"
          class="group/label w-full cursor-pointer text-left hover:bg-sidebar-accent hover:text-sidebar-accent-foreground [&[data-state=open]>svg]:rotate-90"
          data-menu-ui="sidebar-nav-group-trigger"
        >
          <span class="min-w-0 flex-1 truncate group-data-[collapsible=icon]:hidden">
            {{ label }}
          </span>
          <Icon
            icon="carbon:chevron-right"
            class="ml-auto size-4 shrink-0 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90 group-data-[collapsible=icon]:hidden"
            data-sidebar-nav-group-arrow
          />
        </CollapsibleTrigger>
      </SidebarGroupLabel>

      <CollapsibleContent
        :class="cn('overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down')"
        data-menu-ui="sidebar-nav-group-content"
      >
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarNavItem
              v-for="item in props.group.items"
              :key="String(item.key)"
              :active-key="props.activeKey"
              :item="item"
              :open-keys="props.openKeys"
              @select="(item) => emit('select', item)"
              @update:open-keys="bubbleOpenKeys"
            />
          </SidebarMenu>
        </SidebarGroupContent>
      </CollapsibleContent>
    </Collapsible>

    <template v-else>
      <SidebarGroupLabel v-if="label" data-menu-ui="sidebar-nav-group-label">
        {{ label }}
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarNavItem
            v-for="item in props.group.items"
            :key="String(item.key)"
            :active-key="props.activeKey"
            :item="item"
            :open-keys="props.openKeys"
            @select="(item) => emit('select', item)"
            @update:open-keys="bubbleOpenKeys"
          />
        </SidebarMenu>
      </SidebarGroupContent>
    </template>
  </SidebarGroup>
</template>
