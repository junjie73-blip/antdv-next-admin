<script setup lang="ts">
import type { TraceSpanNode } from '~/api/observability';

import { computed } from 'vue';

/**
 * 链路瀑布图：横轴为相对整条链路的耗时百分比，纵轴按服务端展平后的层级缩进。
 * 条带只表达「什么时候开始 / 持续多久」，不引入图表库，便于在抽屉里窄屏展示。
 */
const props = defineProps<{
  spans: TraceSpanNode[];
  totalMs?: number;
}>();

const total = computed(() => {
  if (props.totalMs && props.totalMs > 0) return props.totalMs;
  return Math.max(
    1,
    ...props.spans.map((span) => span.offsetMs + span.durationMs),
  );
});

function depthOf(name: string): number {
  return (name.match(/│ /g) ?? []).length;
}

function labelOf(name: string): string {
  return name.replace(/^(│ )+/, '');
}

function leftOf(span: TraceSpanNode): number {
  return Math.min(100, Math.max(0, (span.offsetMs / total.value) * 100));
}

function widthOf(span: TraceSpanNode): number {
  return Math.max(1.5, Math.min(100 - leftOf(span), (span.durationMs / total.value) * 100));
}
</script>

<template>
  <div data-testid="trace-waterfall" class="space-y-1.5">
    <div
      v-for="span in spans"
      :key="span.spanId"
      class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_68px] items-center gap-2 text-xs"
    >
      <div
        class="truncate"
        :style="{ paddingLeft: `${depthOf(span.name) * 12}px` }"
        :title="labelOf(span.name)"
      >
        <span :class="span.status === 1 ? 'text-destructive' : 'text-foreground'">
          {{ labelOf(span.name) }}
        </span>
      </div>
      <div class="bg-muted relative h-4 overflow-hidden rounded-sm">
        <div
          class="absolute top-0 h-4 rounded-sm"
          :class="
            span.kind === 'db'
              ? 'bg-primary/70'
              : span.status === 1
                ? 'bg-destructive/70'
                : 'bg-info/70'
          "
          :style="{ left: `${leftOf(span)}%`, width: `${widthOf(span)}%` }"
        ></div>
      </div>
      <div class="text-muted-foreground text-right tabular-nums">
        {{ span.durationMs }}ms
      </div>
    </div>
    <p v-if="!spans.length" class="text-muted-foreground py-4 text-center text-xs">
      暂无 span 数据
    </p>
  </div>
</template>
