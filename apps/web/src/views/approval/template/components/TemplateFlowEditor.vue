<script setup lang="ts">
import type { Connection, Edge, Node } from '@vue-flow/core';
import type {
  ApprovalEdge,
  ApprovalNodeDef,
  ApprovalNodeType,
  ApprovalSimulationResult,
  ApprovalTemplate,
} from '~/api/approval';

import { computed, ref } from 'vue';

import { message } from '@antdv/popup-ui';
import {
  Badge,
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@antdv/shadcn-ui';
import { Background } from '@vue-flow/background';
import { Controls } from '@vue-flow/controls';
import { MarkerType, VueFlow } from '@vue-flow/core';
import { MiniMap } from '@vue-flow/minimap';
import {
  saveApprovalTemplate,
  simulateApprovalTemplate,
} from '~/api/approval';

import NodeInspector from './NodeInspector.vue';
import TemplateNode from './TemplateNode.vue';

import '@vue-flow/core/dist/style.css';
import '@vue-flow/core/dist/theme-default.css';

defineOptions({ name: 'TemplateFlowEditor' });

type TemplateFlowNodeData = { def: ApprovalNodeDef };
type TemplateFlowNode = Node<TemplateFlowNodeData>;

const props = defineProps<{
  template: ApprovalTemplate;
}>();

const emit = defineEmits<{
  close: [];
  saved: [];
}>();

const name = ref(props.template.name ?? '');
const code = ref(props.template.code ?? '');
const description = ref(props.template.description ?? '');
const owner = ref(props.template.owner ?? '');
const status = ref(props.template.status ?? 'enabled');
const templateMode = ref(props.template.mode ?? 'sequential');
const sampleApplicant = ref('');
const sampleApprover = ref('');

const flowNodes = ref<TemplateFlowNode[]>([]);
const flowEdges = ref<Edge[]>([]);
const selectedNodeId = ref<string | null>(null);
const selectedEdgeId = ref<string | null>(null);
const simulation = ref<ApprovalSimulationResult | null>(null);
const saving = ref(false);

let seq = 0;

function nextNodeId(): string {
  seq += 1;
  return `node-${Date.now()}-${seq}`;
}

function defaultDef(type: ApprovalNodeType): ApprovalNodeDef {
  return {
    approverRule: type === 'archive' ? 'fixed' : 'leader',
    assignee: type === 'archive' ? '系统' : '待指定',
    dueHours: 24,
    id: nextNodeId(),
    mode: 'sequential',
    name:
      type === 'approval'
        ? '新审批节点'
        : type === 'cc'
          ? '新抄送节点'
          : '新归档节点',
    required: type === 'approval',
    type,
  };
}

function toFlowNode(def: ApprovalNodeDef, index: number): TemplateFlowNode {
  return {
    data: { def: { ...def } },
    id: def.id,
    position:
      def.position ?? {
        x: 60 + (index % 4) * 240,
        y: 48 + Math.floor(index / 4) * 150,
      },
    type: 'template',
  };
}

function toFlowEdge(edge: ApprovalEdge): Edge {
  return {
    id: `edge-${edge.source}-${edge.target}`,
    markerEnd: {
      color: '#94a3b8',
      height: 16,
      type: MarkerType.ArrowClosed,
      width: 16,
    },
    source: edge.source,
    style: { stroke: '#94a3b8', strokeWidth: 1.6 },
    target: edge.target,
    type: 'smoothstep',
  };
}

/** 初始化画布：没有显式 edges 的老模板按数组顺序连成隐式链，视觉与执行语义一致 */
function initialize(): void {
  const defs = props.template.nodes?.length
    ? props.template.nodes
    : [defaultDef('approval')];
  flowNodes.value = defs.map((def, index) => toFlowNode(def, index));
  const edges: ApprovalEdge[] = props.template.edges?.length
    ? props.template.edges
    : defs.slice(0, -1).map((def, index) => ({
        source: def.id,
        target: defs[index + 1]!.id,
      }));
  flowEdges.value = edges.map(toFlowEdge);
  selectedNodeId.value = null;
  selectedEdgeId.value = null;
  simulation.value = null;
}

initialize();

const selectedNode = computed<ApprovalNodeDef | null>(
  () =>
    flowNodes.value.find((node) => node.id === selectedNodeId.value)?.data?.def ??
    null,
);

function onConnect(connection: Connection): void {
  if (!connection.source || !connection.target) return;
  if (connection.source === connection.target) {
    message.error('节点不能连接到自身');
    return;
  }
  if (
    flowEdges.value.some(
      (edge) =>
        edge.source === connection.source && edge.target === connection.target,
    )
  ) {
    message.warning('这条连线已经存在');
    return;
  }
  flowEdges.value = [
    ...flowEdges.value,
    toFlowEdge({ source: connection.source, target: connection.target }),
  ];
  simulation.value = null;
}

function onNodeClick({ node }: { node: TemplateFlowNode }): void {
  selectedNodeId.value = node.id;
  selectedEdgeId.value = null;
}

function onEdgeClick({ edge }: { edge: Edge }): void {
  selectedEdgeId.value = edge.id;
  selectedNodeId.value = null;
}

function onPaneClick(): void {
  selectedNodeId.value = null;
  selectedEdgeId.value = null;
}

function addNode(type: ApprovalNodeType): void {
  const def = defaultDef(type);
  flowNodes.value = [
    ...flowNodes.value,
    toFlowNode(def, flowNodes.value.length),
  ];
  selectedNodeId.value = def.id;
  selectedEdgeId.value = null;
  simulation.value = null;
}

function updateSelectedNode(next: ApprovalNodeDef): void {
  flowNodes.value = flowNodes.value.map((node) =>
    node.id === selectedNodeId.value ? { ...node, data: { def: next } } : node,
  );
  simulation.value = null;
}

function deleteSelectedNode(): void {
  if (!selectedNodeId.value) return;
  const id = selectedNodeId.value;
  flowNodes.value = flowNodes.value.filter((node) => node.id !== id);
  flowEdges.value = flowEdges.value.filter(
    (edge) => edge.source !== id && edge.target !== id,
  );
  selectedNodeId.value = null;
  simulation.value = null;
}

function deleteSelectedEdge(): void {
  if (!selectedEdgeId.value) return;
  flowEdges.value = flowEdges.value.filter(
    (edge) => edge.id !== selectedEdgeId.value,
  );
  selectedEdgeId.value = null;
  simulation.value = null;
}

function buildPayload(): Record<string, unknown> {
  return {
    code: code.value,
    // 新建模板的 id 留空，saveApprovalTemplate 据此走 POST
    description: description.value,
    edges: flowEdges.value.map((edge) => ({
      source: edge.source,
      target: edge.target,
    })),
    id: props.template.id || undefined,
    mode: templateMode.value,
    name: name.value,
    nodes: flowNodes.value.map((node) => ({
      ...(node.data?.def ?? ({} as ApprovalNodeDef)),
      position: {
        x: Math.round(node.position?.x ?? 0),
        y: Math.round(node.position?.y ?? 0),
      },
    })),
    owner: owner.value,
    status: status.value,
  };
}

/** 保存与模拟共用同一条校验路径：先让服务端跑 validateApprovalGraph */
async function runValidation(): Promise<ApprovalSimulationResult | null> {
  try {
    const result = await simulateApprovalTemplate({
      ...buildPayload(),
      sample: {
        applicant: sampleApplicant.value,
        approver: sampleApprover.value,
      },
    });
    simulation.value = result;
    if (!result.valid) message.error(`流程校验未通过：${result.errors.join('；')}`);
    return result;
  } catch (error) {
    message.error(error instanceof Error ? error.message : '校验失败');
    return null;
  }
}

async function onSimulate(): Promise<void> {
  await runValidation();
}

async function onSave(): Promise<void> {
  const checked = await runValidation();
  if (!checked?.valid) return;
  saving.value = true;
  try {
    await saveApprovalTemplate(buildPayload());
    message.success('流程编排已保存');
    emit('saved');
  } catch (error) {
    message.error(error instanceof Error ? error.message : '保存失败');
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div
    class="flex h-full min-h-0 flex-col gap-3"
    data-slot="approval-template-editor"
    data-testid="approval-editor"
  >
    <div class="space-y-2 border-b border-border pb-3">
      <div class="flex flex-wrap items-end gap-2">
        <div class="min-w-[180px] flex-1 space-y-1">
          <Label for="tpl-name">模板名称</Label>
          <Input id="tpl-name" v-model="name" placeholder="输入模板名称" />
        </div>
        <div class="w-36 space-y-1">
          <Label for="tpl-code">编码</Label>
          <Input id="tpl-code" v-model="code" placeholder="留空自动生成" />
        </div>
        <div class="w-32 space-y-1">
          <Label for="tpl-status">状态</Label>
          <Select v-model="status">
            <SelectTrigger id="tpl-status">
              <SelectValue placeholder="选择状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="enabled">启用</SelectItem>
              <SelectItem value="disabled">停用</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div class="w-32 space-y-1">
          <Label for="tpl-mode">默认模式</Label>
          <Select v-model="templateMode">
            <SelectTrigger id="tpl-mode">
              <SelectValue placeholder="选择模式" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sequential">串行</SelectItem>
              <SelectItem value="parallel">并行</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div class="flex flex-wrap items-end gap-2">
        <div class="min-w-[200px] flex-1 space-y-1">
          <Label for="tpl-desc">说明</Label>
          <Input id="tpl-desc" v-model="description" placeholder="流程用途说明" />
        </div>
        <div class="w-32 space-y-1">
          <Label for="tpl-owner">维护人</Label>
          <Input id="tpl-owner" v-model="owner" placeholder="维护人" />
        </div>
        <div class="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            data-testid="approval-simulate"
            @click="onSimulate"
          >
            校验 / 模拟
          </Button>
          <Button size="sm" data-testid="approval-save" :disabled="saving" @click="onSave">
            {{ saving ? '保存中…' : '保存' }}
          </Button>
          <Button variant="ghost" size="sm" @click="emit('close')">关闭</Button>
        </div>
      </div>
    </div>

    <div class="flex min-h-[360px] flex-1 gap-3 overflow-hidden">
      <aside class="w-36 shrink-0 space-y-2 border-r border-border pr-3">
        <p class="text-xs font-semibold text-muted-foreground">添加节点</p>
        <Button variant="outline" class="w-full" size="sm" @click="addNode('approval')">
          审批节点
        </Button>
        <Button variant="outline" class="w-full" size="sm" @click="addNode('cc')">
          抄送节点
        </Button>
        <Button variant="outline" class="w-full" size="sm" @click="addNode('archive')">
          归档节点
        </Button>
        <div class="pt-2 text-xs text-muted-foreground">
          拖动节点调整位置；从右侧圆点拖到另一节点左侧圆点即可连线。
        </div>
        <Button
          v-if="selectedEdgeId"
          variant="destructive"
          class="w-full"
          size="sm"
          @click="deleteSelectedEdge"
        >
          删除选中连线
        </Button>
      </aside>

      <div class="min-w-0 flex-1 overflow-hidden rounded-lg border border-border bg-background">
        <VueFlow
          v-model:nodes="flowNodes"
          v-model:edges="flowEdges"
          :fit-view-on-init="true"
          :max-zoom="1.6"
          :min-zoom="0.4"
          :nodes-connectable="true"
          :nodes-draggable="true"
          @connect="onConnect"
          @edge-click="onEdgeClick"
          @node-click="onNodeClick"
          @pane-click="onPaneClick"
        >
          <template #node-template="slotProps">
            <TemplateNode v-bind="slotProps" />
          </template>
          <Background :gap="20" pattern-color="hsl(var(--border))" />
          <Controls />
          <MiniMap />
        </VueFlow>
      </div>

      <aside class="w-72 shrink-0 overflow-y-auto border-l border-border pl-3">
        <NodeInspector
          :node="selectedNode"
          @delete="deleteSelectedNode"
          @update:node="updateSelectedNode"
        />
      </aside>
    </div>

    <div class="shrink-0 border-t border-border pt-2" data-testid="approval-simulation">
      <div class="mb-2 flex flex-wrap items-center gap-2">
        <span class="text-xs font-semibold">模拟结果</span>
        <Badge v-if="simulation" :variant="simulation.valid ? 'default' : 'destructive'">
          {{ simulation.valid ? '校验通过' : '校验失败' }}
        </Badge>
        <Input
          v-model="sampleApplicant"
          class="w-32"
          placeholder="模拟发起人"
        />
        <Input
          v-model="sampleApprover"
          class="w-32"
          placeholder="默认审批人"
        />
      </div>
      <div v-if="simulation?.errors.length" class="mb-2 space-y-1">
        <p
          v-for="(error, index) in simulation.errors"
          :key="index"
          class="text-xs text-destructive"
          data-testid="approval-validation-error"
        >
          · {{ error }}
        </p>
      </div>
      <div v-if="simulation?.steps.length" class="max-h-40 overflow-auto rounded border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>步骤</TableHead>
              <TableHead>节点</TableHead>
              <TableHead>类型</TableHead>
              <TableHead>审批人规则</TableHead>
              <TableHead>审批人</TableHead>
              <TableHead>模式</TableHead>
              <TableHead>时限</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="(step, index) in simulation.steps" :key="index">
              <TableCell>{{ step.step }}</TableCell>
              <TableCell>{{ step.name }}</TableCell>
              <TableCell>{{ step.type }}</TableCell>
              <TableCell>{{ step.approverRule }}</TableCell>
              <TableCell>{{ step.assignee }}</TableCell>
              <TableCell>{{ step.mode }}</TableCell>
              <TableCell>{{ step.dueHours }}h</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
      <p v-else-if="!simulation" class="text-xs text-muted-foreground">
        点击「校验 / 模拟」可预览执行步骤；保存前会自动校验。
      </p>
    </div>
  </div>
</template>
