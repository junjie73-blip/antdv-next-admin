<script setup lang="ts">
import type { NodeProps } from '@vue-flow/core';
import type { ApprovalNodeDef } from '~/api/approval';

import { computed } from 'vue';

import { Badge } from '@antdv/shadcn-ui';
import { Handle, Position } from '@vue-flow/core';

defineOptions({ name: 'TemplateFlowNode' });

const props = defineProps<NodeProps>();

const def = computed<ApprovalNodeDef>(
  () => (props.data as { def?: ApprovalNodeDef }).def ?? ({} as ApprovalNodeDef),
);

const TYPE_LABEL: Record<string, string> = {
  approval: '审批',
  archive: '归档',
  cc: '抄送',
};
const RULE_LABEL: Record<string, string> = {
  fixed: '固定人员',
  initiator: '发起人',
  leader: '直属上级',
  role: '角色',
};

const typeLabel = computed(() => TYPE_LABEL[def.value.type] ?? def.value.type ?? '审批');
const ruleLabel = computed(
  () => RULE_LABEL[def.value.approverRule] ?? def.value.approverRule ?? '固定人员',
);
</script>

<template>
  <div
    class="w-[196px] rounded-lg border border-border bg-card px-3 py-2 shadow-sm"
    :class="selected ? 'ring-2 ring-primary/40 border-primary/60' : ''"
    data-slot="approval-template-node"
    data-testid="approval-node"
    :data-node-id="def.id"
  >
    <Handle :position="Position.Left" type="target" class="opacity-0" />
    <div class="flex items-center justify-between gap-2">
      <span class="truncate text-sm font-medium">
        {{ def.name || '未命名节点' }}
      </span>
      <Badge variant="outline" class="shrink-0 text-[10px]">
        {{ typeLabel }}
      </Badge>
    </div>
    <p class="mt-1 truncate text-xs text-muted-foreground">
      {{ ruleLabel }} · {{ def.assignee || '待指定' }}
    </p>
    <div class="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
      <span class="rounded bg-muted px-1.5 py-0.5">
        {{ def.dueHours || 24 }}h
      </span>
      <span class="rounded bg-muted px-1.5 py-0.5">
        {{ def.mode === 'parallel' ? '并行' : '串行' }}
      </span>
      <span v-if="def.required" class="rounded bg-muted px-1.5 py-0.5">
        必需
      </span>
    </div>
    <Handle :position="Position.Right" type="source" class="opacity-0" />
  </div>
</template>
