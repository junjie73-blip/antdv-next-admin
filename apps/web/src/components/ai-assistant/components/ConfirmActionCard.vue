<script setup lang="ts">
/** Human-in-the-loop：危险操作必须人工确认，默认取消 */
import type { ToolComponentProps } from 'vue-llm';
import type { ToolConfirmation, ToolOutcome } from '@antdv/ai-tools';

import { computed, ref } from 'vue';

import { Button } from '@antdv/shadcn-ui';
import { Icon } from '@iconify/vue';

defineOptions({ name: 'CopilotConfirmAction' });

type ConfirmArgs = {
  title?: string;
  impact?: string;
  risks?: string[];
  id?: number | string;
  action?: string;
  reason?: string;
};

const props = defineProps<ToolComponentProps<ConfirmArgs, ToolOutcome>>();

const decided = ref<'cancelled' | 'confirmed' | null>(null);

/** 新工具从 result.confirmation 读确认内容；旧 confirm_action 从 args 读 */
const confirmation = computed<ToolConfirmation>(() => {
  const fromResult = props.result?.confirmation;
  if (fromResult) return fromResult;
  return {
    title: props.args?.title ?? '危险操作确认',
    impact: props.args?.impact ?? '该操作会影响线上数据，请确认影响范围。',
    risks: props.args?.risks ?? [],
    defaultAction: 'cancel',
  };
});

/** 决策载荷必须带 traceId，应用层据此找到挂起的写操作并按 traceId 幂等执行 */
const traceId = computed(() => String(props.result?.traceId ?? ''));
const pendingArgs = computed<Record<string, unknown>>(() => {
  const data = props.result?.data;
  if (data && typeof data === 'object' && Object.keys(data as object).length > 0)
    return data as Record<string, unknown>;
  return (props.args ?? {}) as Record<string, unknown>;
});

function decide(kind: 'cancelled' | 'confirmed') {
  if (decided.value) return;
  decided.value = kind;
  props.addResult({
    [kind]: true,
    traceId: traceId.value,
    toolName: props.toolName,
    args: pendingArgs.value,
  } as never);
}

function cancel() {
  decide('cancelled');
}

function confirm() {
  decide('confirmed');
}

/** 终态结果：execute 的挂起 outcome 带 confirmation，人工决策后 resolve 的不带 */
const finalResult = computed(() => {
  const value = props.result as
    | { confirmation?: unknown; data?: unknown; message?: string }
    | undefined;
  return value && !value.confirmation ? value : undefined;
});

const pretty = (value: unknown) => {
  try {
    return JSON.stringify(value ?? null, null, 2);
  } catch {
    return String(value);
  }
};
</script>

<template>
  <div class="w-full rounded-xl border border-warning/40 bg-warning/5 p-3">
    <div class="flex items-start gap-2">
      <Icon icon="carbon:warning" class="mt-0.5 size-4 shrink-0 text-warning" />
      <div class="min-w-0 flex-1">
        <p class="text-xs font-semibold text-foreground">
          {{ confirmation.title }}
        </p>
        <p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          {{ confirmation.impact }}
        </p>
        <ul v-if="confirmation.risks.length" class="mt-2 space-y-1">
          <li
            v-for="risk in confirmation.risks"
            :key="risk"
            class="flex items-start gap-1.5 text-[11px] text-warning"
          >
            <Icon icon="carbon:warning-alt" class="mt-0.5 size-3 shrink-0" />
            {{ risk }}
          </li>
        </ul>
      </div>
    </div>

    <div v-if="!decided" class="mt-3 flex items-center justify-end gap-2">
      <Button
        variant="ghost"
        size="sm"
        data-testid="copilot-cancel"
        class="h-7 text-xs"
        @click="cancel"
      >
        取消
      </Button>
      <Button
        variant="destructive"
        size="sm"
        data-testid="copilot-confirm"
        class="h-7 text-xs"
        @click="confirm"
      >
        我已确认
      </Button>
    </div>
    <p v-else class="mt-2 text-[11px] text-muted-foreground">
      {{
        decided === 'confirmed'
          ? '已确认，正在提交审批操作…'
          : '已取消，未产生任何写操作。'
      }}
    </p>
    <div
      v-if="finalResult"
      :data-testid="
        String(finalResult.message).includes('无权执行')
          ? 'copilot-denied'
          : 'copilot-business-result'
      "
      class="mt-2 rounded-lg border border-border bg-muted/40 p-2"
    >
      <p class="text-[11px] text-foreground">{{ finalResult.message }}</p>
      <pre
        v-if="finalResult.data !== undefined"
        class="mt-1 max-h-32 overflow-auto text-[11px] leading-relaxed"
        >{{ pretty(finalResult.data) }}</pre>
    </div>
  </div>
</template>
