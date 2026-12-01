<script setup lang="ts">
import { IconifyIcon as Icon } from '@antdv/icons/icon';
import { cn } from '@antdv/shared/utils/cn';

import type { NavigationMenuItemData } from './types';

defineOptions({ name: 'NavigationMenuEntry' });

const props = withDefaults(
  defineProps<{
    active?: boolean;
    item: NavigationMenuItemData;
    /** card 带描述、compact 为官网 list/simple/with-icon 的单行样式 */
    variant?: 'card' | 'compact';
  }>(),
  {
    active: false,
    variant: 'card',
  },
);

const emit = defineEmits<{
  activate: [item: NavigationMenuItemData];
}>();

function onClick() {
  if (props.item.disabled || props.item.external) return;
  emit('activate', props.item);
}
</script>

<template>
  <component
    :is="props.item.external ? 'a' : 'button'"
    :aria-current="props.active ? 'page' : undefined"
    :aria-disabled="props.item.disabled || undefined"
    :class="
      cn(
        'group/menu-entry flex min-w-0 outline-none transition-colors',
        props.variant === 'card'
          ? 'block select-none space-y-1 rounded-md p-3 leading-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground'
          : 'flex-row items-center gap-2 rounded-sm p-2 text-sm hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground',
        props.active && 'bg-accent/50 text-accent-foreground',
        props.item.disabled && 'pointer-events-none opacity-50',
      )
    "
    :data-active="props.active"
    :data-menu-ui="'navigation-menu-entry'"
    :disabled="!props.item.external && props.item.disabled"
    v-bind="
      props.item.external
        ? { href: props.item.path, rel: 'noopener noreferrer', target: '_blank' }
        : { type: 'button' }
    "
    @click="onClick"
  >
    <Icon v-if="props.item.icon" :icon="props.item.icon" class="size-4 shrink-0" />
    <span class="flex min-w-0 flex-col gap-1">
      <span class="truncate font-medium leading-none">{{ props.item.title }}</span>
      <span
        v-if="props.item.description"
        class="text-muted-foreground line-clamp-2 text-xs leading-tight"
      >
        {{ props.item.description }}
      </span>
    </span>
    <span
      v-if="props.item.badge !== undefined && props.item.badge !== ''"
      class="bg-accent text-accent-foreground ml-auto rounded px-1.5 py-0.5 text-[10px] leading-none tabular-nums"
      data-menu-ui="navigation-menu-entry-badge"
    >
      {{ props.item.badge }}
    </span>
  </component>
</template>
