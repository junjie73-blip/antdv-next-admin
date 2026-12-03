<script setup lang="ts">
import type {
  ApprovalNodeDef,
  ApprovalNodeMode,
  ApprovalNodeType,
  ApproverRule,
} from '~/api/approval';

import { Badge, Button, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch } from '@antdv/shadcn-ui';

defineOptions({ name: 'TemplateNodeInspector' });

const props = defineProps<{
  node: ApprovalNodeDef | null;
}>();

const emit = defineEmits<{
  delete: [];
  'update:node': [node: ApprovalNodeDef];
}>();

const NODE_TYPES: Array<{ label: string; value: ApprovalNodeType }> = [
  { label: '审批', value: 'approval' },
  { label: '抄送', value: 'cc' },
  { label: '归档', value: 'archive' },
];
const RULES: Array<{ label: string; value: ApproverRule }> = [
  { label: '固定人员', value: 'fixed' },
  { label: '发起人', value: 'initiator' },
  { label: '直属上级', value: 'leader' },
  { label: '角色', value: 'role' },
];
const MODES: Array<{ label: string; value: ApprovalNodeMode }> = [
  { label: '串行', value: 'sequential' },
  { label: '并行', value: 'parallel' },
];

function patch(partial: Partial<ApprovalNodeDef>): void {
  if (!props.node) return;
  emit('update:node', { ...props.node, ...partial });
}

function asString(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}
</script>

<template>
  <div class="flex h-full flex-col gap-4" data-slot="template-node-inspector">
    <div class="flex items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2">
        <Badge variant="outline">{{ node?.type ?? '未选择' }}</Badge>
        <span class="truncate text-sm font-medium">
          {{ node?.name || '节点属性' }}
        </span>
      </div>
      <span class="shrink-0 font-mono text-xs text-muted-foreground">
        {{ node?.id ?? '-' }}
      </span>
    </div>

    <template v-if="node">
      <div class="grid gap-2">
        <Label for="tpl-node-name">节点名称</Label>
        <Input
          id="tpl-node-name"
          :model-value="node.name"
          placeholder="输入节点名称"
          @update:model-value="(value: number | string) => patch({ name: String(value) })"
        />
      </div>

      <div class="grid gap-2">
        <Label for="tpl-node-type">节点类型</Label>
        <Select
          :model-value="node.type"
          @update:model-value="
            (value: unknown) => patch({ type: asString(value) as ApprovalNodeType })
          "
        >
          <SelectTrigger id="tpl-node-type">
            <SelectValue placeholder="选择节点类型" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              v-for="item in NODE_TYPES"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="grid gap-2">
        <Label for="tpl-node-rule">审批人规则</Label>
        <Select
          :model-value="node.approverRule"
          @update:model-value="
            (value: unknown) => patch({ approverRule: asString(value) as ApproverRule })
          "
        >
          <SelectTrigger id="tpl-node-rule">
            <SelectValue placeholder="选择审批人规则" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="item in RULES" :key="item.value" :value="item.value">
              {{ item.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="grid gap-2">
        <Label for="tpl-node-assignee">审批人 / 角色</Label>
        <Input
          id="tpl-node-assignee"
          :model-value="node.assignee"
          placeholder="姓名、角色标识或留空按规则解析"
          @update:model-value="(value: number | string) => patch({ assignee: String(value) })"
        />
      </div>

      <div class="grid gap-2">
        <Label for="tpl-node-due">处理时限（小时）</Label>
        <Input
          id="tpl-node-due"
          type="number"
          :min="1"
          :max="720"
          :model-value="node.dueHours"
          @update:model-value="
            (value: number | string) =>
              patch({ dueHours: Math.min(720, Math.max(1, Number(value) || 1)) })
          "
        />
      </div>

      <div class="grid gap-2">
        <Label for="tpl-node-mode">执行方式</Label>
        <Select
          :model-value="node.mode"
          @update:model-value="
            (value: unknown) => patch({ mode: asString(value) as ApprovalNodeMode })
          "
        >
          <SelectTrigger id="tpl-node-mode">
            <SelectValue placeholder="选择执行方式" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="item in MODES" :key="item.value" :value="item.value">
              {{ item.label }}
            </SelectItem>
          </SelectContent>
        </Select>
        <p class="text-xs text-muted-foreground">
          连续并行节点共用同一步骤，串行节点依次递增。
        </p>
      </div>

      <div class="flex items-center justify-between gap-2">
        <Label for="tpl-node-required">必需节点</Label>
        <Switch
          id="tpl-node-required"
          :model-value="node.required"
          @update:model-value="(value: unknown) => patch({ required: Boolean(value) })"
        />
      </div>

      <Button variant="destructive" size="sm" @click="emit('delete')">
        删除节点
      </Button>
    </template>

    <p v-else class="text-sm text-muted-foreground">
      点击画布中的节点，在这里编辑属性；左侧可添加新节点。
    </p>
  </div>
</template>
