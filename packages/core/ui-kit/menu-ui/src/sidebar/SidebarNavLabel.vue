<script setup lang="ts">
import { IconifyIcon as Icon } from '@antdv/icons/icon';

import SidebarNavBadge from './SidebarNavBadge.vue';
import type { SidebarNavItemData } from './types';

defineOptions({ name: 'SidebarNavLabel' });

const props = withDefaults(
  defineProps<{
    item: SidebarNavItemData;
    /** 嵌套子项不显示外链图标位以外的附加信息时传 false */
    withBadge?: boolean;
  }>(),
  { withBadge: true },
);
</script>

<template>
  <Icon
    v-if="props.item.icon"
    :icon="props.item.icon"
    class="size-4 shrink-0"
    data-sidebar-nav-icon
  />
  <span
    class="min-w-0 flex-1 truncate group-data-[collapsible=icon]:hidden"
    data-sidebar-nav-label
  >
    {{ props.item.title }}
  </span>
  <SidebarNavBadge v-if="props.withBadge && props.item.badge" :badge="props.item.badge" />
</template>
