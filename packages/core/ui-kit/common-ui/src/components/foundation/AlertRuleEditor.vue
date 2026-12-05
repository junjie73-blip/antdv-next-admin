<script setup lang="ts">
import type { AlertRuleView } from './types';

import { ref, watch } from 'vue';

import { Button } from '@antdv/shadcn-ui';

interface Props {
  modelValue: AlertRuleView[];
  metrics?: string[];
  saving?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  metrics: () => [],
  saving: false,
});

const emit = defineEmits<{
  'update:modelValue': [value: AlertRuleView[]];
  save: [value: AlertRuleView[]];
  test: [value: AlertRuleView[]];
}>();

/** 本地草稿：父组件未同步 v-model 时也能连续编辑，避免每次输入都被 props 回滚 */
const draft = ref<AlertRuleView[]>([...props.modelValue]);
watch(
  () => props.modelValue,
  (value) => {
    draft.value = [...value];
  },
);

function patch(index: number, changes: Partial<AlertRuleView>) {
  draft.value = draft.value.map((rule, itemIndex) =>
    itemIndex === index ? { ...rule, ...changes } : rule,
  );
  emit('update:modelValue', draft.value);
}

function remove(index: number) {
  draft.value = draft.value.filter((_rule, itemIndex) => itemIndex !== index);
  emit('update:modelValue', draft.value);
}
</script>

<template>
  <section class="space-y-3" data-foundation="alert-rule-editor">
    <div
      v-if="draft.length === 0"
      class="text-muted-foreground border-border rounded-md border border-dashed px-4 py-8 text-center text-sm"
      data-foundation="alert-rule-empty"
    >
      暂无告警规则
    </div>

    <div
      v-for="(rule, index) in draft"
      :key="rule.id"
      class="border-border rounded-md border p-3"
      data-foundation="alert-rule-row"
    >
      <div class="flex flex-wrap items-center gap-2">
        <input
          class="border-input bg-background h-8 min-w-32 flex-1 rounded-md border px-2 text-sm"
          :value="rule.name"
          aria-label="规则名称"
          :data-foundation="`alert-name-${index}`"
          @input="patch(index, { name: ($event.target as HTMLInputElement).value })"
        />
        <select
          class="border-input bg-background h-8 rounded-md border px-2 text-sm"
          :value="rule.metric"
          aria-label="监控指标"
          :data-foundation="`alert-metric-${index}`"
          @change="patch(index, { metric: ($event.target as HTMLSelectElement).value })"
        >
          <option v-for="metric in metrics" :key="metric" :value="metric">
            {{ metric }}
          </option>
          <option v-if="!metrics.includes(rule.metric)" :value="rule.metric">
            {{ rule.metric }}
          </option>
        </select>
        <select
          class="border-input bg-background h-8 rounded-md border px-2 text-sm"
          :value="rule.operator"
          aria-label="比较运算符"
          :data-foundation="`alert-operator-${index}`"
          @change="
            patch(index, {
              operator: ($event.target as HTMLSelectElement).value as AlertRuleView['operator'],
            })
          "
        >
          <option value=">">&gt;</option>
          <option value=">=">&gt;=</option>
          <option value="<">&lt;</option>
          <option value="<=">&lt;=</option>
          <option value="==">==</option>
        </select>
        <input
          class="border-input bg-background h-8 w-24 rounded-md border px-2 text-sm tabular-nums"
          type="number"
          :value="rule.threshold"
          aria-label="阈值"
          :data-foundation="`alert-threshold-${index}`"
          @input="
            patch(index, {
              threshold: Number(($event.target as HTMLInputElement).value),
            })
          "
        />
        <label class="text-muted-foreground inline-flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            :checked="rule.enabled"
            :data-foundation="`alert-enabled-${index}`"
            @change="patch(index, { enabled: ($event.target as HTMLInputElement).checked })"
          />
          启用
        </label>
        <Button
          variant="ghost"
          size="sm"
          :data-foundation="`alert-remove-${index}`"
          @click="remove(index)"
        >
          移除
        </Button>
      </div>
      <p class="text-muted-foreground mt-2 text-xs">{{ rule.description }}</p>
    </div>

    <div class="flex justify-end gap-2">
      <Button variant="outline" size="sm" :disabled="saving" @click="emit('test', draft)">
        试运行
      </Button>
      <Button size="sm" :disabled="saving" data-foundation="alert-save" @click="emit('save', draft)">
        {{ saving ? '保存中…' : '保存规则' }}
      </Button>
    </div>
  </section>
</template>
