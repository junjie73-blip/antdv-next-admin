<script setup lang="ts">
import { NavigationMenuLink } from '@antdv/shadcn-ui';

import type { NavigationMenuFeatureData } from './types';

defineOptions({ name: 'NavigationMenuFeatureCard' });

const props = defineProps<{
  feature: NavigationMenuFeatureData;
}>();

const emit = defineEmits<{
  select: [feature: NavigationMenuFeatureData];
}>();

function onClick() {
  emit('select', props.feature);
}
</script>

<template>
  <NavigationMenuLink as-child>
    <component
      :is="feature.path?.startsWith('http') ? 'a' : 'button'"
      :class="
        'from-muted/50 to-muted flex h-full w-full flex-col justify-end rounded-md bg-linear-to-b p-6 no-underline outline-hidden select-none focus:shadow-md'
      "
      :data-menu-ui="'navigation-menu-feature'"
      v-bind="
        feature.path?.startsWith('http')
          ? { href: feature.path, rel: 'noopener noreferrer', target: '_blank' }
          : { type: 'button' }
      "
      @click="onClick"
    >
      <div class="mt-4 mb-2 text-lg font-medium">{{ feature.title }}</div>
      <p v-if="feature.description" class="text-muted-foreground text-sm leading-tight">
        {{ feature.description }}
      </p>
    </component>
  </NavigationMenuLink>
</template>
