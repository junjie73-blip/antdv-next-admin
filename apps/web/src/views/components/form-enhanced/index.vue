<script setup lang="ts">
import type {
  CascaderOption,
  ColorFormat,
  DatePickerValue,
  RangePickerValue,
  TreeSelectKey,
} from '@antdv/common-ui';

import { ref } from 'vue';

import {
  Affix,
  Carousel,
  Cascader,
  Card,
  ColorPicker,
  DatePicker,
  RangePicker,
  TimePicker,
  Transfer,
  Tree,
  TreeSelect,
} from '@antdv/common-ui';
import { cn } from '@antdv/shared/utils/cn';

defineOptions({ name: 'DemoFormEnhanced' });

/**
 * 10 个基于 reka-ui 原子封装的组合件示例页。
 * 宽面板组件单独占满一行，避免 Popover 浮层在窄卡片里相互遮挡。
 */
const containerClassName = cn('space-y-6');
const gridClassName = cn('grid grid-cols-1 gap-6 lg:grid-cols-2');
const wideCardClassName = cn('lg:col-span-2');
const tipClassName = cn('mt-3 text-sm text-muted-foreground');

// ---- Tree ----
const treeData = [
  {
    key: '1',
    title: '总部',
    children: [
      { key: '11', title: '研发部' },
      { key: '12', title: '市场部', children: [{ key: '121', title: '增长组' }] },
    ],
  },
  { key: '2', title: '分部' },
];
const treeChecked = ref<string[]>([]);
const treeSelected = ref<string[]>([]);

// ---- TreeSelect ----
const treeSelectValue = ref<TreeSelectKey | undefined>();
const treeFieldNames = { key: 'id', title: 'name', children: 'children' };
const treeSelectData = [
  { id: '1', name: '总部', children: [{ id: '11', name: '研发部' }] },
  { id: '2', name: '分部' },
];

// ---- Cascader ----
const cascaderValue = ref<string[]>([]);
const cascaderOptions: CascaderOption[] = [
  {
    value: 'zhejiang',
    label: '浙江',
    children: [
      {
        value: 'hangzhou',
        label: '杭州',
        children: [{ value: 'xihu', label: '西湖' }],
      },
    ],
  },
  { value: 'jiangsu', label: '江苏' },
];

// ---- Transfer ----
const transferKeys = ref<string[]>(['2']);
const transferData = [
  { key: '1', title: '张三' },
  { key: '2', title: '李四' },
  { key: '3', title: '王五' },
  { key: '4', title: '赵六', disabled: true },
];

// ---- ColorPicker ----
const color = ref('#336699');
const colorFormat = ref<ColorFormat>('hex');

// ---- RangePicker ----
const range = ref<RangePickerValue>(['2026-01-01', '2026-01-31']);

// ---- DatePicker ----
const date = ref<DatePickerValue>('2026-01-15');

// ---- Carousel ----
const slides = [
  { title: '第一屏', description: '基于 reka CarouselRoot' },
  { title: '第二屏', description: '支持循环与自动播放' },
  { title: '第三屏', description: '可自定义 item 插槽' },
];

// ---- TimePicker ----
const time = ref('09:30:00');

// ---- Affix ----
const affixed = ref(false);
</script>

<template>
  <div :class="containerClassName">
    <div>
      <h2 class="text-2xl font-bold">表单增强组件</h2>
      <p :class="tipClassName">
        10 个基于 reka-ui 原子封装的组合件：每个都自带键盘导航与 ARIA 语义。
      </p>
    </div>

    <div :class="gridClassName">
      <Card title="Tree 树形" variant="borderless">
        <Tree
          v-model:checked-keys="treeChecked"
          v-model:selected-keys="treeSelected"
          checkable
          default-expand-all
          :tree-data="treeData"
        />
        <p :class="tipClassName">勾选：{{ treeChecked.join(', ') || '—' }}；选中：{{ treeSelected.join(', ') || '—' }}</p>
      </Card>

      <Card title="TreeSelect 树形选择" variant="borderless">
        <TreeSelect
          v-model="treeSelectValue"
          :tree-data="treeSelectData"
          :field-names="treeFieldNames"
          show-search
          placeholder="选择部门"
        />
        <p :class="tipClassName">当前值：{{ treeSelectValue ?? '—' }}</p>
      </Card>

      <Card title="Cascader 级联选择" variant="borderless">
        <Cascader v-model="cascaderValue" :options="cascaderOptions" placeholder="选择地区" />
        <p :class="tipClassName">路径：{{ cascaderValue.join(' / ') || '—' }}</p>
      </Card>

      <Card title="Transfer 穿梭框" variant="borderless">
        <Transfer
          v-model:target-keys="transferKeys"
          :data-source="transferData"
          show-search
          :titles="['待选', '已选']"
        />
        <p :class="tipClassName">已选：{{ transferKeys.join(', ') || '—' }}</p>
      </Card>

      <Card title="ColorPicker 颜色选择" variant="borderless">
        <div class="flex min-w-0 items-center gap-3">
          <ColorPicker v-model="color" :format="colorFormat" :presets="['#ff0000', '#00ff00', '#0000ff']" />
          <select v-model="colorFormat" class="shrink-0 rounded border bg-background px-2 py-1 text-sm">
            <option value="hex">hex</option>
            <option value="rgb">rgb</option>
            <option value="hsl">hsl</option>
          </select>
        </div>
        <p :class="tipClassName">色值：{{ color }}</p>
      </Card>

      <Card title="DatePicker 日期选择" variant="borderless">
        <DatePicker v-model="date" format="YYYY/MM/DD" value-format="YYYY-MM-DD" />
        <p :class="tipClassName">日期：{{ date || '—' }}</p>
      </Card>

      <Card :class="wideCardClassName" title="RangePicker 范围日期" variant="borderless">
        <div class="max-w-3xl">
          <RangePicker v-model="range" />
        </div>
        <p :class="tipClassName">范围：{{ range.join(' ~ ') || '—' }}</p>
      </Card>

      <Card :class="wideCardClassName" title="Carousel 轮播" variant="borderless">
        <Carousel :items="slides" show-indicators />
        <template #footer>
          <p :class="tipClassName">左右键可切换，支持自动播放与循环</p>
        </template>
      </Card>

      <Card title="TimePicker 时间选择" variant="borderless">
        <TimePicker v-model="time" />
        <p :class="tipClassName">时间：{{ time || '—' }}</p>
      </Card>

      <Card title="Affix 固钉" variant="borderless">
        <div class="h-40 overflow-y-auto rounded border p-4">
          <p :class="cn('mb-20 text-sm text-muted-foreground')">向下滚动，下面的标签会吸在容器顶部：</p>
          <Affix :offset="8" :z-index="10" @change="affixed = $event">
            <div class="inline-flex rounded bg-primary px-3 py-1 text-sm text-primary-foreground">
              固钉标签 · {{ affixed ? '已吸顶' : '未吸顶' }}
            </div>
          </Affix>
          <div class="mt-20 h-40"></div>
        </div>
      </Card>
    </div>
  </div>
</template>
