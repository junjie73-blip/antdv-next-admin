<script setup lang="ts">
import type { Ref } from 'vue';

import { cn } from '@antdv/shared/utils/cn';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@antdv/shadcn-ui';
import { useVModel } from '@vueuse/core';

defineOptions({ name: 'SidebarShell' });

const props = withDefaults(
  defineProps<{
    class?: string;
    defaultOpen?: boolean;
    open?: boolean;
    /** 顶栏左侧的展开/收起按钮；自定义 header 时可关掉自己放 */
    withTrigger?: boolean;
  }>(),
  {
    class: undefined,
    defaultOpen: true,
    open: undefined,
    withTrigger: true,
  },
);

const emit = defineEmits<{
  'update:open': [open: boolean];
}>();

const openModel = useVModel(props, 'open', emit, {
  defaultValue: props.defaultOpen,
  passive: (props.open === undefined) as false,
}) as Ref<boolean>;
</script>

<template>
  <SidebarProvider
    :default-open="props.defaultOpen"
    :open="openModel"
    :class="cn('flex min-h-svh w-full', props.class)"
    data-menu-ui="sidebar-shell"
    @update:open="(value: boolean) => (openModel = value)"
  >
    <slot name="sidebar" />

    <SidebarInset>
      <header
        v-if="props.withTrigger || $slots.header"
        class="flex h-12 shrink-0 items-center gap-2 border-b px-4"
      >
        <SidebarTrigger v-if="props.withTrigger" />
        <div class="min-w-0 flex-1"><slot name="header" /></div>
      </header>
      <div class="min-h-0 flex-1">
        <slot />
      </div>
    </SidebarInset>
  </SidebarProvider>
</template>
