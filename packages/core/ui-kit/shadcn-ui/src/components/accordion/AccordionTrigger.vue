<script setup lang="ts">
import type { AccordionTriggerProps } from 'reka-ui';

import type { HTMLAttributes } from 'vue';

import { ChevronDown } from '@lucide/vue';
import { reactiveOmit } from '@vueuse/core';
import { cn } from 'cn';
import { AccordionHeader, AccordionTrigger } from 'reka-ui';

const props = defineProps<
  AccordionTriggerProps & { class?: HTMLAttributes['class'] }
>();

const delegatedProps = reactiveOmit(props, 'class');
</script>

<template>
  <!-- as-child 时连 AccordionHeader 一起透传，避免给调用方的行节点套一层 h3 -->
  <AccordionHeader :as-child="props.asChild" class="flex">
    <AccordionTrigger
      data-slot="accordion-trigger"
      v-bind="delegatedProps"
      :class="
        cn(
          'focus-visible:border-ring focus-visible:ring-ring/50 flex flex-1 items-start justify-between gap-4 rounded-md py-4 text-left text-sm font-medium transition-all outline-none hover:underline focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-50 [&[data-state=open]>svg]:rotate-180',
          props.class,
        )
      "
    >
      <slot></slot>
      <slot v-if="$slots.icon" name="icon"></slot>
      <ChevronDown
        v-else
        class="text-muted-foreground pointer-events-none size-4 shrink-0 translate-y-0.5 transition-transform duration-200"
      />
    </AccordionTrigger>
  </AccordionHeader>
</template>
