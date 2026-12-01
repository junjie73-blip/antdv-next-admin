<script setup lang="ts">
import type { MenuKey } from '@antdv/types';

import type { Ref } from 'vue';

import { computed } from 'vue';

import { IconifyIcon as Icon } from '@antdv/icons/icon';
import { cn } from '@antdv/shared/utils/cn';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from '@antdv/shadcn-ui';
import { useVModel } from '@vueuse/core';

import NavigationMenuEntry from './NavigationMenuEntry.vue';
import NavigationMenuFeatureCard from './NavigationMenuFeatureCard.vue';
import type {
  NavigationMenuItemData,
  NavigationMenuFeatureData,
  NavigationMenuPanelLayout,
} from './types';

defineOptions({ name: 'NavigationMenuBar' });

const props = withDefaults(
  defineProps<{
    activeKey?: MenuKey | null;
    class?: string;
    defaultValue?: MenuKey | null;
    items?: NavigationMenuItemData[];
    modelValue?: MenuKey | null;
    /** 关掉统一 viewport，让面板贴在触发项下面（官网 `:viewport="false"`） */
    viewport?: boolean;
  }>(),
  {
    activeKey: undefined,
    class: undefined,
    defaultValue: null,
    items: () => [],
    modelValue: undefined,
    viewport: true,
  },
);

const emit = defineEmits<{
  select: [item: NavigationMenuItemData];
  'feature-select': [feature: NavigationMenuFeatureData];
  'update:modelValue': [value: MenuKey | null];
}>();

const openModel = useVModel(props, 'modelValue', emit, {
  defaultValue: props.defaultValue ?? null,
  passive: (props.modelValue === undefined) as false,
}) as Ref<MenuKey | null>;

const rekaModel = computed(() =>
  openModel.value === null || openModel.value === undefined
    ? undefined
    : String(openModel.value),
);

const PANEL_CLASS: Record<NavigationMenuPanelLayout, string> = {
  feature: 'grid gap-2 md:w-[400px] lg:w-[500px] lg:grid-cols-[.75fr_1fr]',
  grid: 'grid w-[400px] gap-2 md:w-[500px] md:grid-cols-2 lg:w-[600px]',
  icons: 'grid w-[200px] gap-4',
  list: 'grid w-[300px] gap-4',
  simple: 'grid w-[200px] gap-4',
};

const COMPACT_PANELS: NavigationMenuPanelLayout[] = ['icons', 'list', 'simple'];

function panelLayout(item: NavigationMenuItemData): NavigationMenuPanelLayout {
  return item.panel ?? 'grid';
}

function isActive(item: NavigationMenuItemData): boolean {
  if (props.activeKey !== undefined && props.activeKey !== null) {
    return String(props.activeKey) === String(item.key);
  }
  return item.active === true;
}

function onSelect(item: NavigationMenuItemData) {
  if (item.disabled || item.external) return;
  emit('select', item);
}

function onFeatureSelect(feature: NavigationMenuFeatureData) {
  emit('feature-select', feature);
}

function onOpenChange(value?: string) {
  openModel.value = value ?? null;
}
</script>

<template>
  <NavigationMenu
    :model-value="rekaModel"
    :viewport="props.viewport"
    :class="cn('w-full max-w-full justify-start', props.class)"
    data-menu-ui="navigation-menu-bar"
    @update:model-value="onOpenChange"
  >
    <NavigationMenuList>
      <NavigationMenuItem
        v-for="item in props.items"
        :key="String(item.key)"
        :value="String(item.key)"
        :data-nav-key="String(item.key)"
      >
        <!-- 目录：触发项 + 官网五种面板排布 -->
        <template v-if="(item.children?.length ?? 0) > 0">
          <NavigationMenuTrigger
            :data-active="isActive(item)"
            :disabled="item.disabled"
          >
            <Icon v-if="item.icon" :icon="item.icon" class="mr-1 size-4 shrink-0" />
            <span class="min-w-0 truncate">{{ item.title }}</span>
            <span
              v-if="item.badge !== undefined && item.badge !== ''"
              class="ml-1 rounded bg-accent px-1.5 py-0.5 text-[10px] leading-none tabular-nums"
              data-menu-ui="navigation-menu-trigger-badge"
            >
              {{ item.badge }}
            </span>
          </NavigationMenuTrigger>

          <NavigationMenuContent
            :class="PANEL_CLASS[panelLayout(item)]"
            data-menu-ui="navigation-menu-panel"
          >
            <ul class="contents">
              <li
                v-if="item.featured && panelLayout(item) === 'feature'"
                class="row-span-3"
              >
                <NavigationMenuFeatureCard
                  :feature="item.featured"
                  @select="onFeatureSelect"
                />
              </li>

              <template v-if="COMPACT_PANELS.includes(panelLayout(item))">
                <li class="col-span-full">
                  <NavigationMenuLink
                    v-for="child in item.children"
                    :key="String(child.key)"
                    as-child
                    :data-active="isActive(child)"
                  >
                    <NavigationMenuEntry
                      :active="isActive(child)"
                      :item="child"
                      variant="compact"
                      @activate="onSelect"
                    />
                  </NavigationMenuLink>
                </li>
              </template>

              <template v-else>
                <li v-for="child in item.children" :key="String(child.key)">
                  <NavigationMenuLink as-child :data-active="isActive(child)">
                    <NavigationMenuEntry
                      :active="isActive(child)"
                      :item="child"
                      variant="card"
                      @activate="onSelect"
                    />
                  </NavigationMenuLink>
                </li>
              </template>
            </ul>
          </NavigationMenuContent>
        </template>

        <!-- 叶子：官网 Docs 那一项，直接用 trigger 同款样式 -->
        <NavigationMenuLink v-else as-child :class="navigationMenuTriggerStyle()">
          <component
            :is="item.external ? 'a' : 'button'"
            :aria-current="isActive(item) ? 'page' : undefined"
            :aria-disabled="item.disabled || undefined"
            :class="cn(item.disabled && 'pointer-events-none opacity-50')"
            :data-active="isActive(item)"
            :data-menu-ui="'navigation-menu-link'"
            :disabled="!item.external && item.disabled"
            v-bind="
              item.external
                ? { href: item.path, rel: 'noopener noreferrer', target: '_blank' }
                : { type: 'button' }
            "
            @click="onSelect(item)"
          >
            <Icon v-if="item.icon" :icon="item.icon" class="mr-1 size-4 shrink-0" />
            {{ item.title }}
          </component>
        </NavigationMenuLink>
      </NavigationMenuItem>
    </NavigationMenuList>
  </NavigationMenu>
</template>
