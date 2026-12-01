# 表单增强组件（`@antdv/common-ui`）

这一页收录 10 个从 `@antdv/common-ui` 根入口导出的业务组件：**Tree**、**TreeSelect**、**Cascader**、**Transfer**、**ColorPicker**、**RangePicker**、**DatePicker**、**Carousel**、**TimePicker**、**Affix**。它们全部基于 **reka-ui 2.12** 的底层原子封装（`TreeRoot` / `TreeItem`、`ListboxContent` / `ListboxItem`、`CheckboxRoot` / `CheckboxIndicator`、`ColorArea` / `ColorSlider` / `ColorField` / `ColorSwatch`、`RangeCalendarRoot` / `DateRangeField`、`CalendarRoot` / `MonthPickerRoot` / `YearPickerRoot` / `DateField`、`CarouselRoot`、`TimeField`、`Primitive` 等），不重复造轮子，自带键盘导航与 ARIA 语义。

::: tip 与 shadcn 原语的分工

`shadcn-ui` 放单控件原子（Button / Input / Checkbox…），这一页的组件是**业务形态的组合件**：一个 TreeSelect = Popover + Tree + 搜索框，一个 RangePicker = Popover + 双月日历 + 可输入字段。两者都从包根 barrel 具名导入，没有子路径。

:::

::: tip 浮层口径

四个 picker（ColorPicker / DatePicker / RangePicker / TimePicker）的 `PopoverContent` 统一经 `PopoverPortal` 挂到 body，并显式带上 `z-50` / `rounded-md` / `border` / `bg-popover` / `text-popover-foreground` / `shadow-md`。reka 的 `PopoverContent` 本身不带这些样式，缺了就会背景透明、被卡片层叠遮挡。

:::

## 怎么引用

```ts
import {
  Affix,
  Carousel,
  Cascader,
  ColorPicker,
  DatePicker,
  RangePicker,
  TimePicker,
  Transfer,
  Tree,
  TreeSelect,
} from '@antdv/common-ui';
import type {
  CascaderOption,
  ColorFormat,
  DatePickerValue,
  RangePickerValue,
  TreeSelectKey,
} from '@antdv/common-ui';
```

所有组件都遵循三条约定：值走 `v-model`（或 `v-model:targetKeys` / `v-model:open` 这类具名模型）；禁用态统一是 `disabled`；文案能用全局配置的就用 `useGlobalConfig()` 的词条，不写死中文。

## Tree（树形）

用 reka-ui 的 `TreeRoot` / `TreeItem` 展平渲染，`CheckboxRoot` / `CheckboxIndicator` 承担勾选。相比手写递归，键盘上下键导航、`aria-expanded` / `aria-level` / `aria-selected` 由 reka 原语提供。

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { Tree } from '@antdv/common-ui';

const data = [
  {
    key: '1',
    title: '总部',
    children: [
      { key: '11', title: '研发' },
      { key: '12', title: '市场' },
    ],
  },
  { key: '2', title: '分部' },
];
const checked = ref<string[]>([]);
const selected = ref<string[]>([]);
</script>

<template>
  <Tree
    v-model:checked-keys="checked"
    v-model:selected-keys="selected"
    checkable
    default-expand-all
    :tree-data="data"
  />
</template>
```

### API

| prop | 默认 | 说明 |
| --- | --- | --- |
| `treeData` | `[]` | 原始数据数组，结构由 `fieldNames` 解释 |
| `fieldNames` | `{ children: 'children', key: 'key', title: 'title' }` | 字段名映射，支持 `id` / `name` 这类业务字段 |
| `checkable` / `selectable` | `false` / `true` | 勾选框 / 选择开关 |
| `blockNode` | `false` | 节点是否占满整行 |
| `checkedKeys` / `expandedKeys` / `selectedKeys` | — | 三个受控值，各有 `v-model:` |
| `defaultCheckedKeys` / `defaultExpandedKeys` / `defaultSelectedKeys` | `[]` | 非受控初值 |
| `defaultExpandAll` | `false` | 首次渲染展开全部父节点 |

### 事件

| 事件 | 载荷 | 触发时机 |
| --- | --- | --- |
| `check` | `[keys, { checkedNodes }]` | 勾选变化，`checkedNodes` 为原始数据的数组 |
| `expand` | `[keys]` | 展开/收起 |
| `select` | `[keys, { node, selected }]` | 点选节点，`selected` 表示是选中还是取消 |

`deriveChecked()` 做父子联动：父节点不写进 `checkedKeys` 也能由子树推导成全选或半选（`CheckboxIndicator` 里半选显示 `Minus` 图标）。

## TreeSelect（树形选择器）

Popover 触发器 + reka `TreeRoot` 面板。单选显示一个 label，多选/勾选模式显示去重后的标签，`maxTagCount` 控制折叠。

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { TreeSelect } from '@antdv/common-ui';

const value = ref<string | undefined>();
const treeData = [
  { id: '1', name: '总部', children: [{ id: '11', name: '研发' }] },
];
const fieldNames = { key: 'id', title: 'name', children: 'children' };
</script>

<template>
  <TreeSelect
    v-model="value"
    :tree-data="treeData"
    :field-names="fieldNames"
    show-search
    placeholder="选择部门"
  />
</template>
```

### API

| prop | 默认 | 说明 |
| --- | --- | --- |
| `treeData` / `fieldNames` | `[]` / — | 同 Tree |
| `modelValue` | — | 单选值或值数组（`multiple` 时） |
| `multiple` / `checkable` | `false` / `false` | 多选 / 勾选模式 |
| `showSearch` | `false` | 面板顶部搜索框，按 title 过滤 |
| `defaultExpandAll` | `false` | 首次打开是否展开全部 |
| `maxTagCount` | — | 多选时最多显示几个标签，超出折叠成「等 N 项」 |
| `clearable` / `disabled` | `true` / `false` | 清除按钮 / 禁用 |
| `placeholder` | `'请选择'` | 空值占位 |

### 事件

`update:modelValue`（值变化）、`change`（值变化，携带当前值）、`search`（输入搜索词，参数为字符串）。

## Cascader（级联选择）

多列级联面板，每列是 reka `ListboxRoot` / `ListboxContent` / `ListboxItem`。点非叶子往右追加一列，点叶子（或 `changeOnSelect`）确认整条路径。

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { Cascader } from '@antdv/common-ui';
import type { CascaderOption } from '@antdv/common-ui';

const value = ref<string[]>([]);
const options: CascaderOption[] = [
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
</script>

<template>
  <Cascader v-model="value" :options="options" placeholder="选择地区" />
</template>
```

### API

| prop | 默认 | 说明 |
| --- | --- | --- |
| `options` | `[]` | `CascaderOption[]`，每项 `{ value, label, children?, disabled? }` |
| `modelValue` | — | 路径数组，如 `['zhejiang', 'hangzhou']` |
| `changeOnSelect` | `false` | 点非叶子是否也确认路径 |
| `separator` | `' / '` | 回填 label 的连接符 |
| `showSearch` | `false` | 搜索所有叶子路径，直接选中 |
| `clearable` / `disabled` | `true` / `false` | 清除 / 禁用 |

### 事件

`update:modelValue`、`change`，参数均为当前路径数组。

## Transfer（穿梭框）

两栏 Listbox + Checkbox。左栏按 `dataSource` 顺序、右栏按 `targetKeys` 顺序；勾选态各栏独立维护，头部全选只作用于当前搜索过滤后的可见项。

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { Transfer } from '@antdv/common-ui';

const targetKeys = ref<string[]>(['2']);
const dataSource = [
  { key: '1', title: '张三' },
  { key: '2', title: '李四' },
  { key: '3', title: '王五', disabled: true },
];
</script>

<template>
  <Transfer
    v-model:target-keys="targetKeys"
    :data-source="dataSource"
    show-search
    :titles="['待选', '已选']"
  />
</template>
```

### API

| prop | 默认 | 说明 |
| --- | --- | --- |
| `dataSource` | `[]` | `TransferItem[]`，键统一按 `String()` 比较 |
| `targetKeys` | `[]` | 右栏键数组，`v-model:targetKeys` |
| `titles` | `['源列表', '目标列表']` | 两栏标题 |
| `operation` | `['>', '<']` | 两个移动按钮文案 |
| `showSearch` / `oneWay` | `false` / `false` | 搜索框 / 单向（隐藏左移） |
| `render` | — | 自定义条目文案 `(item) => string` |
| `listStyle` / `disabled` | — / `false` | 列表内联样式 / 禁用 |

### 事件

`change: [keys, direction, movedKeys]`（移动完成）、`select: [direction, keys]`（勾选变化）。

## ColorPicker（颜色选择器）

Popover + reka `ColorAreaRoot/Area/Thumb` / `ColorSliderRoot/Track/Thumb` / `ColorFieldRoot/Input` / `ColorSwatch` / `ColorSwatchPickerRoot`。饱和度亮度区、色相与透明度滑块、十六进制输入框、H/S/L 三通道输入、预设色块全部复用官网同款原生组件；组件本身只做字符串与 `Color` 对象之间的格式转换。

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { ColorPicker } from '@antdv/common-ui';

const color = ref('#336699');
</script>

<template>
  <ColorPicker
    v-model="color"
    format="hex"
    :presets="['#ff0000', '#00ff00', '#0000ff']"
  />
</template>
```

### API

| prop | 默认 | 说明 |
| --- | --- | --- |
| `modelValue` | — | 颜色字符串，支持 `#rgb` / `#rrggbb` / `rgb()` / `hsl()` |
| `defaultValue` | `'#000000'` | 非受控初值 |
| `format` | `'hex'` | 输出格式 `'hex' \| 'rgb' \| 'hsl'` |
| `showAlpha` | `true` | 是否显示透明度滑块 |
| `presets` | `[]` | 预设色块数组 |
| `placeholder` / `disabled` | — / `false` | 输入框占位 / 禁用 |

### 事件

`update:modelValue`、`change`，参数都是按 `format` 格式化后的颜色字符串。

## RangePicker（范围日期选择）

Popover + reka `RangeCalendarRoot/Cell/CellTrigger/Grid*` 双月日历 + `DateRangeFieldRoot` / `DateRangeFieldInput` 可输入字段。既能在日历上点选起止，也能直接键入日期；侧边快捷区间基于 `@internationalized/date` 计算，月历渲染与范围高亮全部由 reka 原语负责。

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { RangePicker } from '@antdv/common-ui';
import type { RangePickerValue } from '@antdv/common-ui';

const range = ref<RangePickerValue>(['2026-01-01', '2026-01-31']);
</script>

<template>
  <RangePicker v-model="range" format="YYYY/MM/DD" value-format="YYYY-MM-DD" />
</template>
```

### API

| prop | 默认 | 说明 |
| --- | --- | --- |
| `modelValue` | — | `[start, end]`，未选为空数组 `[]` |
| `format` | `'YYYY-MM-DD'` | 触发器展示格式（dayjs） |
| `valueFormat` | 同 `format` | 收发的模型值格式 |
| `placeholder` | `['开始日期', '结束日期']` | 两个占位符（英文 locale 给英文） |
| `disabledDate` | — | `(date: Date) => boolean`，转成 reka 的 `isDateUnavailable` |
| `showQuickOptions` | `true` | 是否显示 10 个快捷区间（今天 / 近 7 天 / 本季度 / 去年 …） |
| `clearable` / `disabled` | `true` / `false` | 清除 / 禁用 |

### 事件

`update:modelValue`、`change`，参数为按 `valueFormat` 格式化的数组。

## DatePicker（日期选择）

Popover + reka `DateFieldRoot/Input` + `CalendarRoot`（日视图）/ `MonthPickerRoot`（月视图）/ `YearPickerRoot`（年视图）。点击标题里的月份或年份即可在三级视图间切换；焦点迁移与 ARIA 由 reka 管理，组件只负责把外部 `valueFormat` 字符串包装成 reka 的 `DateValue`。

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { DatePicker } from '@antdv/common-ui';
import type { DatePickerValue } from '@antdv/common-ui';

const date = ref<DatePickerValue>('2026-01-15');
</script>

<template>
  <DatePicker v-model="date" format="YYYY/MM/DD" value-format="YYYY-MM-DD" />
</template>
```

### API

| prop | 默认 | 说明 |
| --- | --- | --- |
| `modelValue` | — | 日期字符串，按 `valueFormat` 解析/输出 |
| `format` | `'YYYY-MM-DD'` | 触发器展示格式（dayjs） |
| `valueFormat` | 同 `format` | 收发的模型值格式，可与展示格式分离 |
| `placeholder` | `'选择日期'`（英文 locale 为 `'Select date'`） | 占位文案 |
| `disabledDate` | — | `(date: Date) => boolean`，转成 reka 的 `isDateUnavailable` |
| `clearable` / `disabled` | `true` / `false` | 清除 / 禁用 |

### 事件

`update:modelValue`、`change`，参数为按 `valueFormat` 格式化的日期字符串；清除时回抛 `''`。

## Carousel（轮播）

reka `CarouselRoot` / `Content` / `Item` / `Previous` / `Next` / `Indicator`。横向或纵向，支持循环、自动播放、每屏多列。

### 基础用法

```vue
<script setup lang="ts">
import { Carousel } from '@antdv/common-ui';

const slides = [
  { title: '第一屏', description: '这是描述', image: '/a.png' },
  { title: '第二屏', description: '这是描述', image: '/b.png' },
];
</script>

<template>
  <Carousel :items="slides" :slides-per-view="1" loop autoplay />
</template>
```

自定义每页渲染走 `#item` 插槽：

```vue
<Carousel :items="slides">
  <template #item="{ item, index }">
    <div class="p-4">第 {{ index + 1 }} 屏：{{ item.title }}</div>
  </template>
</Carousel>
```

### API

| prop | 默认 | 说明 |
| --- | --- | --- |
| `items` | `[]` | `CarouselItemData[]` 或字符串数组 |
| `orientation` | `'horizontal'` | `'horizontal' \| 'vertical'` |
| `slidesPerView` | `1` | 每屏项数 |
| `loop` / `autoplay` | `false` / `false` | 循环 / 自动播放 |
| `autoplayDelay` | `3000` | 自动播放间隔（毫秒） |
| `showArrows` / `showIndicators` | `true` / `true` | 箭头 / 指示点 |

### 事件

`change: [index]`，当前页变化时抛出。键盘左右（纵向时上下）键由 reka 原语处理。

## TimePicker（时间选择）

Popover + reka `TimeFieldRoot` / `TimeFieldInput` 分段输入（时/分/秒）+ 两组 `ListboxRoot` 列表（小时 `00`–`23`、分钟 `00`–`59`），另有四个常用时间快捷项。默认 24 小时制，`hour12` 切 12 小时制。列表只改草稿值，点「确定」才回写。

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { TimePicker } from '@antdv/common-ui';

const time = ref('09:30:00');
</script>

<template>
  <TimePicker v-model="time" format="HH:mm" />
</template>
```

### API

| prop | 默认 | 说明 |
| --- | --- | --- |
| `modelValue` | — | `'HH:mm:ss'` 字符串 |
| `format` | `'HH:mm:ss'` | dayjs 格式 |
| `hour12` | `false` | 12 小时制 |
| `clearable` / `disabled` | `true` / `false` | 清除 / 禁用 |
| `placeholder` | `'请选择时间'` | 占位文案 |

面板内置 `00:00` / `06:00` / `12:00` / `18:00` 四个快捷项；另有完整的小时（24 项）与分钟（60 项）可滚动列表，覆盖任意时分，秒数由 TimeField 分段输入。

### 事件

`update:modelValue`、`change`，参数为按 `format` 格式化的时间字符串。

## Affix（固钉）

reka `Primitive` 渲染根元素，配合 `@vueuse/core` 的 `useScroll` / `useEventListener` / `useWindowSize` 监听滚动。`fixed` 模式用 JS 切换定位并插入占位高度，`sticky` 模式用 CSS sticky。

### 基础用法

```vue
<script setup lang="ts">
import { Affix } from '@antdv/common-ui';
</script>

<template>
  <Affix :offset="80" :z-index="100">
    <div class="rounded border bg-background p-2">滚动到顶部 80px 时吸住</div>
  </Affix>
</template>
```

### API

| prop | 默认 | 说明 |
| --- | --- | --- |
| `offset` | `0` | 距滚动容器顶部的像素距离 |
| `position` | `'fixed'` | `'fixed'`（JS 定位）或 `'sticky'`（CSS sticky） |
| `target` | `window` | 滚动容器选择器或元素 |
| `zIndex` | `100` | 固钉后的层级 |

### 事件

`change: [affixed]`，固钉状态切换时抛出。根节点带 `data-common-affix` 与 `data-affixed`（`'true'` / `'false'`）。

## 常见问题

::: warning 值类型统一成字符串比较
Tree / TreeSelect / Transfer / Cascader 的键允许 `number` 或 `string`，内部一律 `String()` 归一化。所以 `:checked-keys="[1]"` 与 `['1']` 视为同一个节点；回抛的键保持原始类型，不会悄悄改写业务数据。
:::

::: tip 服务端渲染
reka-ui 的 `useId` 与 `ConfigProvider` 的 `useId` 透传保证了 SSR 水合一致性。若项目使用 SSR，在根节点挂 `ConfigProvider` 并把 `useId` 换成自定义生成器即可。
:::

## 相关页面

- [公共组件](/components/common-ui) —— 本包其余组件与八条约定
- [表单](/components/form) —— BasicForm 如何把这些组件注册成字段
- [组件示例](/components/) —— 在线可点的示例页与打开方式
