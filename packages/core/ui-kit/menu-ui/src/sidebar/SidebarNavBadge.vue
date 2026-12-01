<script setup lang="ts">
import type { SidebarNavBadgeData, SidebarNavBadgeTone } from './types';

import { computed } from 'vue';

import { SidebarMenuBadge } from '@antdv/shadcn-ui';

defineOptions({ name: 'SidebarNavBadge' });

const props = defineProps<{
  badge?: SidebarNavBadgeData | string | number;
}>();

const normalized = computed<SidebarNavBadgeData | undefined>(() => {
  if (props.badge === undefined || props.badge === null || props.badge === '') {
    return undefined;
  }
  if (typeof props.badge === 'object') return props.badge;
  return { text: props.badge };
});

const toneClass: Record<SidebarNavBadgeTone, string> = {
  default: 'text-sidebar-foreground',
  destructive: 'text-destructive',
  info: 'text-primary',
  success: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
};

const tone = computed(() => toneClass[normalized.value?.tone ?? 'default']);

const text = computed(() => {
  const badge = normalized.value;
  if (!badge || badge.dot) return '';
  const { overflowCount = 99, text: value } = badge;
  if (value === undefined || value === null || value === '') return '';
  const count = Number(value);
  if (Number.isFinite(count) && count > overflowCount) return `${overflowCount}+`;
  return String(value);
});
</script>

<template>
  <SidebarMenuBadge
    v-if="normalized"
    :class="tone"
    data-menu-ui="sidebar-nav-badge"
  >
    <span
      v-if="normalized.dot"
      class="inline-block size-1.5 shrink-0 rounded-full bg-current"
      data-sidebar-badge="dot"
    ></span>
    <span v-else-if="text" data-sidebar-badge="text">{{ text }}</span>
  </SidebarMenuBadge>
</template>
