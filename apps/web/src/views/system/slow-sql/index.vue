<script setup lang="ts">
import type { FormSchema } from '@antdv/form-ui';
import type { EChartsOption } from 'echarts';
import type { BasicColumn } from '@antdv/table-ui';
import type { SlowSqlRecord, SlowSqlStats } from '~/api/observability';

import { computed, onMounted, ref } from 'vue';

import { Card, PageHeader } from '@antdv/common-ui';
import { ECharts } from '@antdv/common-ui/charts';
import { BasicDrawer, useDrawer } from '@antdv/popup-ui';
import { Button } from '@antdv/shadcn-ui';
import { cn } from '@antdv/shared/utils/cn';
import { BasicTable, useTable } from '@antdv/table-ui';
import { Icon } from '@iconify/vue';
import { getSlowSqlList, getSlowSqlStats } from '~/api/observability';
import { formatCount, unwrapApi } from '~/utils/log-format';

import MetricCard from '../components/MetricCard.vue';

/**
 * 慢 SQL 面板：连接层统一拦截所有 prepare().all/get/run，
 * 超过阈值即落库；SQL 文本已做字面量归一化，参数只留类型不留值。
 */
defineOptions({ name: 'SystemSlowSql' });

const containerClassName = cn('space-y-4');
const cardClassName = cn('shadow-sm');
const statsGridClassName = cn(
  'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4',
);
const chartGridClassName = cn('grid grid-cols-1 gap-4 lg:grid-cols-2');
const actionClassName = cn('flex items-center justify-center');
const btnClassName = cn('h-auto px-0.5!');
const mutedClassName = cn('text-muted-foreground text-xs');

const emptyStats: SlowSqlStats = {
  avgDurationMs: 0,
  byHour: {},
  byOperation: {},
  byTable: {},
  maxDurationMs: 0,
  p95DurationMs: 0,
  total: 0,
  totalDurationMs: 0,
};

const stats = ref<SlowSqlStats>({ ...emptyStats });
const current = ref<SlowSqlRecord | null>(null);
const reloadKey = ref(0);
const [tableRegister] = useTable();
const [drawerRegister, drawerMethods] = useDrawer();

async function loadStats() {
  try {
    const res = await getSlowSqlStats();
    stats.value = unwrapApi<SlowSqlStats>(res) ?? stats.value;
  } catch {
    // 统计失败不影响列表
  }
}

async function listApi(params: Record<string, any>) {
  const res = await getSlowSqlList(params);
  const data = unwrapApi<{ list: SlowSqlRecord[]; total: number } | null>(res);
  return { items: data?.list ?? [], total: data?.total ?? 0 };
}

function handleDetail(record: unknown) {
  current.value = record as SlowSqlRecord;
  drawerMethods.openDrawer();
}

function refresh() {
  reloadKey.value += 1;
  void loadStats();
}

onMounted(loadStats);

const searchFormSchemas: FormSchema[] = [
  {
    field: 'keyword',
    label: 'SQL 关键字',
    component: 'Input',
    componentProps: { placeholder: '搜索 SQL / 路径 / 链路号', allowClear: true },
    colProps: { span: 6 },
  },
  {
    field: 'tableName',
    label: '目标表',
    component: 'Input',
    componentProps: { placeholder: '如 tb_user', allowClear: true },
    colProps: { span: 6 },
  },
  {
    field: 'operation',
    label: '操作类型',
    component: 'Select',
    componentProps: {
      placeholder: '全部类型',
      allowClear: true,
      options: [
        { label: 'SELECT', value: 'SELECT' },
        { label: 'INSERT', value: 'INSERT' },
        { label: 'UPDATE', value: 'UPDATE' },
        { label: 'DELETE', value: 'DELETE' },
      ],
    },
    colProps: { span: 6 },
  },
  {
    field: 'minDuration',
    label: '最小耗时',
    component: 'InputNumber',
    componentProps: { placeholder: '毫秒', min: 0, class: 'w-full' },
    colProps: { span: 6 },
  },
  {
    field: 'dateRange',
    label: '时间范围',
    component: 'RangePicker',
    componentProps: {
      placeholder: ['开始时间', '结束时间'],
      format: 'YYYY-MM-DD HH:mm:ss',
      showTime: true,
      allowClear: true,
    },
    colProps: { span: 6 },
  },
];

const columns: BasicColumn[] = [
  { title: '#', key: 'index', width: 60, align: 'center', customRender: ({ index }) => index + 1 },
  {
    title: 'SQL（已归一化）',
    dataIndex: 'sql',
    key: 'sql',
    width: 380,
    ellipsis: true,
  },
  { title: '类型', dataIndex: 'operation', key: 'operation', width: 90, align: 'center' },
  { title: '目标表', dataIndex: 'tableName', key: 'tableName', width: 150 },
  {
    title: '耗时',
    dataIndex: 'durationMs',
    key: 'durationMs',
    width: 100,
    align: 'center',
    customRender: ({ text }) => `${text} ms`,
  },
  { title: '扫描行', dataIndex: 'rowCount', key: 'rowCount', width: 90, align: 'center' },
  { title: '请求路径', dataIndex: 'path', key: 'path', width: 190, ellipsis: true },
  { title: '账号', dataIndex: 'actor', key: 'actor', width: 100 },
  { title: '发生时间', dataIndex: 'updatedAt', key: 'updatedAt', width: 190 },
];

const axisText = { color: 'rgba(148,163,184,0.9)' };
const axisLine = { lineStyle: { color: 'rgba(148,163,184,0.35)' } };
const splitLine = { lineStyle: { color: 'rgba(148,163,184,0.15)' } };

const tableOption = computed<EChartsOption>(() => {
  const entries = Object.entries(stats.value.byTable).sort((a, b) => b[1] - a[1]);
  return {
    grid: { left: 130, right: 20, top: 20, bottom: 30 },
    textStyle: axisText,
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'value', minInterval: 1, splitLine },
    yAxis: {
      type: 'category',
      data: entries.map(([table]) => table),
      axisLine,
    },
    series: [
      {
        name: '慢 SQL 次数',
        type: 'bar',
        data: entries.map(([, count]) => count),
        itemStyle: { color: 'hsl(var(--primary))', borderRadius: [0, 3, 3, 0] },
      },
    ],
  };
});

const hourOption = computed<EChartsOption>(() => {
  const hours = Array.from({ length: 24 }, (_, index) =>
    String(index).padStart(2, '0'),
  );
  return {
    grid: { left: 36, right: 16, top: 20, bottom: 26 },
    textStyle: axisText,
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: hours, axisLine },
    yAxis: { type: 'value', minInterval: 1, splitLine },
    series: [
      {
        name: '慢 SQL 次数',
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: hours.map((hour) => stats.value.byHour[hour] ?? 0),
        itemStyle: { color: 'hsl(var(--primary))' },
        areaStyle: { color: 'hsl(var(--primary) / 0.15)' },
      },
    ],
  };
});
</script>

<template>
  <div data-page-view :class="containerClassName">
    <PageHeader
      title="慢 SQL 面板"
      description="统一 SQL 计时采集 · 字面量归一化脱敏 · 按表与时段聚类分析"
      icon="carbon:data-base"
    >
      <template #extra>
        <Button variant="outline" size="sm" @click="refresh">
          <Icon icon="carbon:renew" />
          刷新
        </Button>
      </template>
    </PageHeader>

    <div :class="statsGridClassName" data-testid="slow-sql-stats">
      <MetricCard
        title="慢查询总数"
        :value="formatCount(stats.total)"
        suffix="条"
        icon="carbon:warning"
        tone="warning"
      />
      <MetricCard
        title="平均耗时"
        :value="stats.avgDurationMs"
        suffix="ms"
        icon="carbon:time"
        tone="info"
      />
      <MetricCard
        title="P95 耗时"
        :value="stats.p95DurationMs"
        suffix="ms"
        icon="carbon:chart-line-data"
      />
      <MetricCard
        title="最大耗时"
        :value="stats.maxDurationMs"
        suffix="ms"
        icon="carbon:chart-maximum"
        tone="destructive"
      />
    </div>

    <div :class="chartGridClassName">
      <Card title="按目标表聚类" :class="cardClassName">
        <ECharts :option="tableOption" height="240px" />
      </Card>
      <Card title="按时段分布" :class="cardClassName">
        <ECharts :option="hourOption" height="240px" />
      </Card>
    </div>

    <Card title="慢查询明细" :class="cardClassName">
      <BasicTable
        :key="reloadKey"
        :columns="columns"
        :api="listApi"
        :immediate="true"
        :use-search-form="true"
        :form-config="{ schemas: searchFormSchemas, labelWidth: 80 }"
        :action-column="{ width: 90, title: '操作', fixed: 'right' }"
        :pagination="{
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '50'],
        }"
        :scroll="{ x: 1500 }"
        @register="tableRegister"
        data-testid="slow-sql-table"
      >
        <template #action="{ record }">
          <div :class="actionClassName">
            <Button
              variant="link"
              :class="btnClassName"
              data-testid="slow-sql-open"
              @click="() => handleDetail(record)"
            >
              <Icon icon="ant-design:eye-outlined" />
              详情
            </Button>
          </div>
        </template>
      </BasicTable>
    </Card>

    <BasicDrawer
      title="慢 SQL 详情"
      :width="720"
      :show-footer="false"
      @register="drawerRegister"
    >
      <template v-if="current">
        <div data-testid="slow-sql-detail-drawer">
        <dl class="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt :class="mutedClassName">目标表</dt>
            <dd class="text-foreground">{{ current.tableName }}</dd>
          </div>
          <div>
            <dt :class="mutedClassName">操作类型</dt>
            <dd class="text-foreground">{{ current.operation }}</dd>
          </div>
          <div>
            <dt :class="mutedClassName">耗时 / 阈值</dt>
            <dd class="text-foreground tabular-nums">
              {{ current.durationMs }}ms / {{ current.thresholdMs }}ms
            </dd>
          </div>
          <div>
            <dt :class="mutedClassName">扫描行数</dt>
            <dd class="text-foreground tabular-nums">{{ current.rowCount }}</dd>
          </div>
          <div class="col-span-2">
            <dt :class="mutedClassName">请求路径</dt>
            <dd class="text-foreground">{{ current.path || '-' }}</dd>
          </div>
          <div class="col-span-2">
            <dt :class="mutedClassName">Trace ID</dt>
            <dd class="text-foreground break-all">{{ current.traceId }}</dd>
          </div>
        </dl>
        <p class="text-foreground mt-5 mb-2 text-sm font-medium">归一化 SQL</p>
        <pre
          class="bg-muted/40 text-foreground overflow-x-auto rounded-md p-3 text-xs whitespace-pre-wrap"
        >{{ current.sql }}</pre>
        <p class="text-foreground mt-4 mb-2 text-sm font-medium">参数形态</p>
        <p class="text-muted-foreground text-xs">{{ current.params || '-' }}</p>
        </div>
      </template>
    </BasicDrawer>
  </div>
</template>
