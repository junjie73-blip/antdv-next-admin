<script setup lang="ts">
import type {
  DataColumn,
  DataFilter,
  DataPageProps,
  DataRow,
  DataStat,
} from '@antdv/common-ui';
import type { FormSchema } from '@antdv/form-ui';
import type {
  ApprovalNodeDef,
  ApprovalTemplate,
} from '~/api/approval';

import { computed, h, ref } from 'vue';

import { DataPage } from '@antdv/common-ui';
import { BasicDrawer, message, useDrawer } from '@antdv/popup-ui';
import {
  deleteApprovalTemplate,
  getApprovalTemplate,
  getApprovalTemplateList,
  saveApprovalTemplate,
} from '~/api/approval';

import TemplateFlowEditor from './components/TemplateFlowEditor.vue';

defineOptions({ name: 'ApprovalTemplate' });

const pageRef = ref<{ reload: () => Promise<void> | void }>();
const [drawerRegister, drawerMethods] = useDrawer();
const editorTemplate = ref<ApprovalTemplate | null>(null);
const drawerWidth = Math.max(980, (typeof window === 'undefined' ? 1440 : window.innerWidth) - 64);
const listStats = ref({ disabled: 0, enabled: 0, total: 0 });

const STATUS_LABELS: Record<string, string> = {
  disabled: '停用',
  enabled: '启用',
};
const STATUS_COLORS: Record<string, string> = {
  disabled: 'default',
  enabled: 'green',
};

const columns = computed<DataColumn[]>(() => [
  { key: 'name', title: '模板名称', width: '180px' },
  { key: 'code', title: '编码', width: '130px' },
  { key: 'status', title: '状态', width: '90px' },
  { key: 'versionText', title: '版本', width: '80px' },
  { key: 'nodeCount', title: '节点数', width: '90px' },
  { key: 'updatedAt', title: '更新时间', width: '160px' },
]);

const filters = computed<DataFilter[]>(() => [
  {
    key: 'status',
    label: '启用状态',
    options: [
      { label: '启用', value: 'enabled' },
      { label: '停用', value: 'disabled' },
    ],
  },
]);

const statsCards = computed<DataStat[]>(() => [
  {
    icon: 'carbon:task-approved',
    label: '模板总数',
    tone: 'blue',
    value: String(listStats.value.total),
  },
  {
    icon: 'carbon:checkmark',
    label: '启用',
    tone: 'green',
    value: String(listStats.value.enabled),
  },
  {
    icon: 'carbon:flow',
    label: '停用',
    tone: 'amber',
    value: String(listStats.value.disabled),
  },
]);

const createSchemas = computed<FormSchema[]>(() => [
  { component: 'Input', field: 'name', label: '模板名称', required: true },
  { component: 'Input', field: 'code', label: '编码' },
  {
    component: 'Select',
    componentProps: {
      options: [
        { label: '串行', value: 'sequential' },
        { label: '并行', value: 'parallel' },
      ],
    },
    field: 'mode',
    label: '默认模式',
  },
  {
    component: 'Select',
    componentProps: {
      options: [
        { label: '启用', value: 'enabled' },
        { label: '停用', value: 'disabled' },
      ],
    },
    field: 'status',
    label: '状态',
  },
  { component: 'Input', field: 'owner', label: '维护人' },
  { component: 'Input', field: 'description', label: '说明' },
]);

/** 新建时给一个默认审批节点，保证 zod 的「至少一个 approval」校验能通过 */
function defaultNodes(): ApprovalNodeDef[] {
  return [
    {
      approverRule: 'leader',
      assignee: '部门负责人',
      dueHours: 24,
      id: `node-${Date.now()}`,
      mode: 'sequential',
      name: '部门负责人审批',
      required: true,
      type: 'approval',
    },
  ];
}

async function listApi(params: Record<string, any>) {
  const result = await getApprovalTemplateList(params);
  listStats.value = {
    disabled: result.list.filter((row) => row.status === 'disabled').length,
    enabled: result.list.filter((row) => row.status === 'enabled').length,
    total: result.total,
  };
  return {
    list: result.list.map((row) => ({
      ...row,
      nodeCount: `${row.nodes?.length ?? 0} 个`,
      versionText: `v${row.version}`,
    })),
    total: result.total,
  };
}

function handleError(error: unknown): void {
  message.error(error instanceof Error ? error.message : '操作失败');
}

async function onSubmit(values: Record<string, any>, editingKey: null | string) {
  try {
    const editingId = editingKey ? Number(editingKey) : 0;
    let nodes = defaultNodes();
    let edges: ApprovalTemplate['edges'] = [];
    if (editingId) {
      const current = await getApprovalTemplate(editingId);
      nodes = current.nodes ?? [];
      edges = current.edges ?? [];
    }
    await saveApprovalTemplate({
      ...values,
      edges,
      id: editingId || undefined,
      nodes,
    });
    message.success(editingId ? '保存成功' : '新建成功');
    await pageRef.value?.reload();
    return true;
  } catch (error) {
    handleError(error);
    return false;
  }
}

async function onRemove(row: DataRow) {
  try {
    await deleteApprovalTemplate(Number(row.id));
    message.success('删除成功');
    await pageRef.value?.reload();
    return true;
  } catch (error) {
    handleError(error);
    return false;
  }
}

async function toggleStatus(row: DataRow) {
  try {
    const current = await getApprovalTemplate(Number(row.id));
    await saveApprovalTemplate({
      ...current,
      status: row.status === 'enabled' ? 'disabled' : 'enabled',
    });
    message.success('状态已更新');
    await pageRef.value?.reload();
  } catch (error) {
    handleError(error);
  }
}

async function openEditor(row?: DataRow) {
  try {
    editorTemplate.value = row?.id
      ? await getApprovalTemplate(Number(row.id))
      : {
          code: '',
          description: '',
          edges: [],
          id: 0,
          mode: 'sequential',
          name: '新建审批流程',
          nodes: [],
          owner: '',
          status: 'enabled',
          updatedAt: '',
          version: 0,
        };
    await drawerMethods.openDrawer(true);
  } catch (error) {
    handleError(error);
  }
}

async function onEditorSaved() {
  await drawerMethods.closeDrawer();
  await pageRef.value?.reload();
}

const config = computed<DataPageProps>(() => ({
  actionWidth: 320,
  api: listApi,
  columns: columns.value,
  createLabel: '新增模板',
  createSchemas: createSchemas.value,
  description: '以可视化画布编排审批、抄送与归档节点，配置执行顺序与审批人规则。',
  extraActions: (row) => [
    {
      icon: 'carbon:flow',
      label: h('span', { 'data-testid': 'approval-template-edit' }, '编排'),
      onClick: () => openEditor(row),
    },
    {
      icon: row.status === 'enabled' ? 'carbon:warning-alt' : 'carbon:checkmark',
      label: row.status === 'enabled' ? '停用' : '启用',
      onClick: () => toggleStatus(row),
    },
  ],
  filters: filters.value,
  icon: 'carbon:task-approved',
  onSubmit,
  onRemove,
  primaryKey: 'id',
  showDelete: true,
  stats: statsCards.value,
  statusColors: STATUS_COLORS,
  statusLabels: STATUS_LABELS,
  statusKey: 'status',
  title: '审批流程编排',
}));
</script>

<template>
  <div class="approval-template-page" data-testid="approval-template-page">
    <DataPage v-bind="config" ref="pageRef" />

    <BasicDrawer
      title="流程编排"
      :width="drawerWidth"
      :show-ok-btn="false"
      :show-cancel-btn="false"
      @register="drawerRegister"
    >
      <TemplateFlowEditor
        v-if="editorTemplate"
        :key="editorTemplate.id || 'new'"
        :template="editorTemplate"
        @close="drawerMethods.closeDrawer()"
        @saved="onEditorSaved"
      />
    </BasicDrawer>
  </div>
</template>

<route lang="json">
{
  "name": "ApprovalTemplate",
  "meta": {
    "title": "审批流程编排",
    "aiContext": {
      "entity": "approvalTemplate",
      "title": "审批流程编排",
      "tools": ["query_approvals", "navigate_to"],
      "prompts": ["帮我检查当前流程是否有环", "列出所有审批模板"]
    }
  }
}
</route>
