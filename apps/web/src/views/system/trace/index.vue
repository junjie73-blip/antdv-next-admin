<script setup lang="ts">
import type { FormSchema } from '@antdv/form-ui';
import type { EChartsOption } from 'echarts';
import type { BasicColumn } from '@antdv/table-ui';
import type {
  TraceDetail,
  TraceStats,
  TraceSummary,
} from '~/api/observability';

import { computed, onMounted, ref } from 'vue';

import { Card, PageHeader } from '@antdv/common-ui';
import { ECharts } from '@antdv/common-ui/charts';
import { BasicDrawer, useDrawer } from '@antdv/popup-ui';
import { Button } from '@antdv/shadcn-ui';
import { cn } from '@antdv/shared/utils/cn';
import { BasicTable, useTable } from '@antdv/table-ui';
import { Icon } from '@iconify/vue';
import { getTraceDetail, getTraceList, getTraceStats } from '~/api/observability';
import { formatCount, levelTone, unwrapApi } from '~/utils/log-format';

import MetricCard from '../components/MetricCard.vue';
import StatusPill from '../components/StatusPill.vue';
import TraceWaterfall from '../components/TraceWaterfall.vue';

/**
 * 链路追踪：请求级 traceId → span 瀑布图。
 *
 * 列表按根 span 聚合，详情把同 traceId 的中间件 / handler / SQL span 还原成树；
 * 数据全部来自服务端采集，不依赖前端埋点。
 */
defineOptions({ name: 'SystemTrace' });

const containerClassName = cn('space-y-4');
const cardClassName = cn('shadow-sm');
const statsGridClassName = cn(
  'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4',
);
const actionClassName = cn('flex items-center justify-center');
const btnClassName = cn('h-auto px-0.5!');
const mutedClassName = cn('text-muted-foreground text-xs');

const stats = ref<TraceStats>({
  avgDurationMs: 0,
  byHour: {},
  byMethod: {},
  errorCount: 0,
  p95DurationMs: 0,
  slowSqlCount: 0,
  spanCount: 0,
  total: 0,
});
const detail = ref<TraceDetail | null>(null);
const reloadKey = ref(0);
const [tableRegister] = useTable();
const [drawerRegister, drawerMethods] = useDrawer();

async function loadStats() {
  try {
    const res = await getTraceStats();
    stats.value = unwrapApi<TraceStats>(res) ?? stats.value;
  } catch {
    // 统计失败不影响列表
  }
}

async function listApi(params: Record<string, any>) {
  const res = await getTraceList(params);
  const data = unwrapApi<{ list: TraceSummary[]; total: number } | null>(res);
  return { items: data?.list ?? [], total: data?.total ?? 0 };
}

async function handleTrace(record: unknown) {
  const item = record as TraceSummary;
  try {
    const res = await getTraceDetail(item.traceId);
    detail.value = unwrapApi<TraceDetail>(res) ?? null;
    drawerMethods.openDrawer();
  } catch {
    detail.value = null;
  }
}

function refresh() {
  reloadKey.value += 1;
  void loadStats();
}

onMounted(loadStats);

const searchFormSchemas: FormSchema[] = [
  {
    field: 'traceId',
    label: 'Trace ID',
    component: 'Input',
    componentProps: { placeholder: '搜索链路号', allowClear: true },
    colProps: { span: 6 },
  },
  {
    field: 'path',
    label: '请求路径',
    component: 'Input',
    componentProps: { placeholder: '如 /api/auth/login', allowClear: true },
    colProps: { span: 6 },
  },
  {
    field: 'method',
    label: '请求方法',
    component: 'Select',
    componentProps: {
      placeholder: '全部方法',
      allowClear: true,
      options: [
        { label: 'GET', value: 'GET' },
        { label: 'POST', value: 'POST' },
        { label: 'PUT', value: 'PUT' },
        { label: 'DELETE', value: 'DELETE' },
      ],
    },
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
  {
    title: 'Trace ID',
    dataIndex: 'traceId',
    key: 'traceId',
    width: 180,
    ellipsis: true,
  },
  {
    title: '方法',
    dataIndex: 'method',
    key: 'method',
    width: 80,
    align: 'center',
  },
  {
    title: '请求路径',
    dataIndex: 'path',
    key: 'path',
    width: 220,
    ellipsis: true,
  },
  { title: '状态', dataIndex: 'status', key: 'status', width: 80, align: 'center' },
  {
    title: '耗时',
    dataIndex: 'durationMs',
    key: 'durationMs',
    width: 100,
    align: 'center',
    customRender: ({ text }) => `${text} ms`,
  },
  {
    title: 'Span',
    dataIndex: 'spanCount',
    key: 'spanCount',
    width: 80,
    align: 'center',
  },
  {
    title: '慢 SQL',
    dataIndex: 'slowSqlCount',
    key: 'slowSqlCount',
    width: 80,
    align: 'center',
  },
  { title: '账号', dataIndex: 'actor', key: 'actor', width: 110 },
  { title: '开始时间', dataIndex: 'startTime', key: 'startTime', width: 190 },
];

const trendOption = computed<EChartsOption>(() => {
  const hours = Array.from({ length: 24 }, (_, index) =>
    String(index).padStart(2, '0'),
  );
  const values = hours.map((hour) => stats.value.byHour[hour] ?? 0);
  return {
    grid: { left: 36, right: 12, top: 20, bottom: 26 },
    textStyle: { color: 'rgba(148,163,184,0.9)' },
    xAxis: {
      type: 'category',
      data: hours,
      axisLine: { lineStyle: { color: 'rgba(148,163,184,0.35)' } },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: 'rgba(148,163,184,0.15)' } },
    },
    tooltip: { trigger: 'axis' },
    series: [
      {
        name: '链路数',
        type: 'bar',
        data: values,
        itemStyle: { color: 'hsl(var(--primary))', borderRadius: [3, 3, 0, 0] },
      },
    ],
  };
});
</script>

<template>
  <div data-page-view :class="containerClassName">
    <PageHeader
      title="链路追踪"
      description="请求级 traceId 贯穿中间件、业务 handler 与 SQL；点击查看完整瀑布图"
      icon="carbon:activity"
    >
      <template #extra>
        <Button variant="outline" size="sm" @click="refresh">
          <Icon icon="carbon:renew" />
          刷新
        </Button>
      </template>
    </PageHeader>

    <div :class="statsGridClassName" data-testid="trace-stats">
      <MetricCard
        title="链路总数"
        :value="formatCount(stats.total)"
        suffix="条"
        icon="carbon:flow"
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
        tone="warning"
      />
      <MetricCard
        title="错误链路"
        :value="formatCount(stats.errorCount)"
        suffix="条"
        icon="carbon:error"
        tone="destructive"
      />
    </div>

    <Card title="链路时段分布" :class="cardClassName">
      <ECharts :option="trendOption" height="180px" />
    </Card>

    <Card title="请求链路" :class="cardClassName">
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
        :scroll="{ x: 1300 }"
        @register="tableRegister"
      >
        <template #cell-level="{ record }">
          <StatusPill
            :label="record.level"
            :tone="levelTone(record.level)"
          />
        </template>
        <template #action="{ record }">
          <div :class="actionClassName">
            <Button
              variant="link"
              :class="btnClassName"
              data-testid="trace-open"
              @click="() => handleTrace(record)"
            >
              <Icon icon="ant-design:eye-outlined" />
              链路
            </Button>
          </div>
        </template>
      </BasicTable>
    </Card>

    <BasicDrawer
      title="链路详情"
      :width="820"
      :show-footer="false"
      @register="drawerRegister"
      data-testid="trace-detail-drawer"
    >
      <template v-if="detail">
        <p :class="mutedClassName">Trace ID：{{ detail.traceId }}</p>
        <div :class="statsGridClassName" class="mt-3">
          <MetricCard
            title="总耗时"
            :value="detail.summary?.durationMs ?? 0"
            suffix="ms"
            icon="carbon:time"
          />
          <MetricCard
            title="Span 数"
            :value="detail.summary?.spanCount ?? detail.spans.length"
            suffix="个"
            icon="carbon:flow"
          />
          <MetricCard
            title="异常 Span"
            :value="detail.summary?.errorCount ?? 0"
            suffix="个"
            icon="carbon:error"
          />
          <MetricCard
            title="慢 SQL"
            :value="detail.slowSqls.length"
            suffix="条"
            icon="carbon:data-base"
          />
        </div>
        <p class="text-foreground mt-5 mb-2 text-sm font-medium">Span 瀑布图</p>
        <TraceWaterfall
          :spans="detail.spans"
          :total-ms="detail.summary?.durationMs"
        />
        <p class="text-foreground mt-5 mb-2 text-sm font-medium">关联慢 SQL</p>
        <div class="space-y-2">
          <div
            v-for="item in detail.slowSqls"
            :key="item.spanId"
            class="bg-muted/40 rounded-md p-2 text-xs"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-foreground font-medium">{{ item.tableName }}</span>
              <span class="text-destructive tabular-nums">{{ item.durationMs }}ms</span>
            </div>
            <p class="text-muted-foreground mt-1 break-all">{{ item.sql }}</p>
          </div>
          <p v-if="!detail.slowSqls.length" :class="mutedClassName">
            该链路未命中慢 SQL 阈值
          </p>
        </div>
      </template>
    </BasicDrawer>
  </div>
</template>
