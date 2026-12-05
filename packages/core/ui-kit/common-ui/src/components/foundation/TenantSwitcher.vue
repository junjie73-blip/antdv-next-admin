<script setup lang="ts">
import type { FoundationOption } from './types';

import { computed } from 'vue';

interface Props {
  modelValue: string;
  options: FoundationOption[];
  loading?: boolean;
  disabled?: boolean;
  label?: string;
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  disabled: false,
  label: '当前租户',
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
  change: [value: string];
}>();

const current = computed(
  () => props.options.find((item) => item.value === props.modelValue)?.label ?? props.modelValue,
);

function select(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  emit('update:modelValue', value);
  emit('change', value);
}
</script>

<template>
  <label class="inline-flex items-center gap-2 text-sm" data-foundation="tenant-switcher">
    <span class="text-muted-foreground whitespace-nowrap">{{ label }}</span>
    <select
      class="border-input bg-background text-foreground h-9 rounded-md border px-3 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-50"
      :value="modelValue"
      :disabled="disabled || loading"
      :aria-label="label"
      data-foundation="tenant-select"
      @change="select"
    >
      <option
        v-for="option in options"
        :key="option.value"
        :value="option.value"
        :disabled="option.disabled"
      >
        {{ option.label }}
      </option>
    </select>
    <span v-if="loading" class="text-muted-foreground text-xs" data-foundation="tenant-loading">
      切换中…
    </span>
    <span v-else class="sr-only" data-foundation="tenant-current">{{ current }}</span>
  </label>
</template>
