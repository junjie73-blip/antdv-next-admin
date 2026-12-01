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
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
} from '@antdv/shadcn-ui';

import SidebarNavLabel from './SidebarNavLabel.vue';
import type { SidebarNavItemData } from './types';

defineOptions({ name: 'SidebarNavItem' });

const props = withDefaults(
  defineProps<{
    activeKey?: MenuKey | null;
    defaultOpenKeys?: MenuKey[];
    item: SidebarNavItemData;
    /** 嵌套在 SidebarMenuSub 里时改用官网的子项按钮 */
    nested?: boolean;
    openKeys?: MenuKey[];
  }>(),
  {
    activeKey: undefined,
    defaultOpenKeys: () => [],
    nested: false,
    openKeys: undefined,
  },
);

const emit = defineEmits<{
  select: [item: SidebarNavItemData];
  'update:openKeys': [keys: MenuKey[]];
}>();

/**
 * 展开集既可由 AppSidebar 受控，也可单独使用本组件时本地管理。
 * 与 BasicMenu 一样只增删被点的那一项，不做级联收起。
 */
const openModel = useVModel(props, 'openKeys', emit, {
  defaultValue: props.defaultOpenKeys,
  passive: (props.openKeys === undefined) as false,
}) as Ref<MenuKey[]>;

const hasChildren = computed(() => (props.item.children?.length ?? 0) > 0);
const isOpen = computed(() =>
  openModel.value.some((key) => String(key) === String(props.item.key)),
);
const isActive = computed(
  () =>
    (props.activeKey !== undefined &&
      props.activeKey !== null &&
      String(props.activeKey) === String(props.item.key)) ||
    (props.activeKey === undefined && props.item.active === true),
);

const linkAttrs = computed(() =>
  props.item.external
    ? {
        href: props.item.path,
        rel: 'noopener noreferrer',
        target: '_blank',
      }
    : { type: 'button' },
);

function onOpenChange(open: boolean) {
  if (props.item.disabled) return;
  const exists = openModel.value.some(
    (key) => String(key) === String(props.item.key),
  );
  if (open === exists) return;
  openModel.value = open
    ? [...openModel.value, props.item.key]
    : openModel.value.filter((key) => String(key) !== String(props.item.key));
}

function onActivate() {
  if (props.item.disabled || props.item.external) return;
  emit('select', props.item);
}

function bubbleOpenKeys(keys: MenuKey[]) {
  emit('update:openKeys', keys);
}
</script>

<template>
  <SidebarMenuItem
    :data-menu-ui="props.nested ? 'sidebar-nav-subitem' : 'sidebar-nav-item'"
    :data-nav-key="String(props.item.key)"
  >
    <!-- 带子项：目录行是 CollapsibleTrigger，展开动画由 shadcn CollapsibleContent 提供 -->
    <Collapsible
      v-if="hasChildren && !props.item.disabled"
      :open="isOpen"
      class="group/nav-item w-full"
      data-menu-ui="sidebar-nav-collapsible"
      @update:open="onOpenChange"
    >
      <CollapsibleTrigger as-child>
        <SidebarMenuSubButton
          v-if="props.nested"
          as="button"
          :aria-expanded="isOpen"
          :class="cn('cursor-pointer', props.item.disabled && 'opacity-50')"
          :data-active="isActive"
          :disabled="props.item.disabled"
          data-menu-ui="sidebar-nav-trigger"
          @click="onActivate"
        >
          <SidebarNavLabel :item="props.item" />
          <Icon
            icon="carbon:chevron-right"
            class="ml-auto size-4 shrink-0 transition-transform duration-200 group-data-[state=open]/nav-item:rotate-90 group-data-[collapsible=icon]:hidden"
            data-sidebar-nav-arrow
          />
        </SidebarMenuSubButton>

        <SidebarMenuButton
          v-else
          :tooltip="props.item.title"
          :aria-expanded="isOpen"
          :class="cn(props.item.badge && 'pr-8')"
          :data-active="isActive"
          :disabled="props.item.disabled"
          data-menu-ui="sidebar-nav-trigger"
        >
          <SidebarNavLabel :item="props.item" />
          <Icon
            icon="carbon:chevron-right"
            class="ml-auto size-4 shrink-0 transition-transform duration-200 group-data-[state=open]/nav-item:rotate-90 group-data-[collapsible=icon]:hidden"
            data-sidebar-nav-arrow
          />
        </SidebarMenuButton>
      </CollapsibleTrigger>

      <CollapsibleContent
        class="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down"
        data-menu-ui="sidebar-nav-submenu"
      >
        <SidebarMenuSub>
          <SidebarNavItem
            v-for="child in props.item.children"
            :key="String(child.key)"
            :active-key="props.activeKey"
            :default-open-keys="props.defaultOpenKeys"
            :item="child"
            :open-keys="props.openKeys"
            nested
            @select="(value) => emit('select', value)"
            @update:open-keys="bubbleOpenKeys"
          />
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>

    <!-- 叶子：站内项上抛 select，外链走浏览器 -->
    <template v-else>
      <SidebarMenuSubButton
        v-if="props.nested"
        :as="props.item.external ? 'a' : 'button'"
        :aria-current="isActive ? 'page' : undefined"
        :class="cn('cursor-pointer', props.item.badge && 'pr-8')"
        :data-active="isActive"
        :disabled="props.item.disabled"
        v-bind="linkAttrs"
        data-menu-ui="sidebar-nav-link"
        @click="onActivate"
      >
        <SidebarNavLabel :item="props.item" />
      </SidebarMenuSubButton>

      <SidebarMenuButton
        v-else
        :as="props.item.external ? 'a' : 'button'"
        :tooltip="props.item.title"
        :aria-current="isActive ? 'page' : undefined"
        :class="cn(props.item.badge && 'pr-8')"
        :data-active="isActive"
        :disabled="props.item.disabled"
        v-bind="linkAttrs"
        data-menu-ui="sidebar-nav-link"
        @click="onActivate"
      >
        <SidebarNavLabel :item="props.item" />
      </SidebarMenuButton>
    </template>
  </SidebarMenuItem>
</template>
