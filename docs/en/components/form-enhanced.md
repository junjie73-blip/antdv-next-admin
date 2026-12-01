# Form-enhanced components (`@antdv/common-ui`)

This page covers ten business components exported from the `@antdv/common-ui` root barrel: **Tree**, **TreeSelect**, **Cascader**, **Transfer**, **ColorPicker**, **RangePicker**, **DatePicker**, **Carousel**, **TimePicker**, and **Affix**. All of them wrap reka-ui 2.12 primitives (`TreeRoot` / `TreeItem`, `ListboxContent` / `ListboxItem`, `CheckboxRoot` / `CheckboxIndicator`, `ColorArea` / `ColorSlider` / `ColorField` / `ColorSwatch`, `RangeCalendarRoot` / `DateRangeField`, `CalendarRoot` / `MonthPickerRoot` / `YearPickerRoot` / `DateField`, `CarouselRoot`, `TimeField`, `Primitive`). Keyboard navigation and ARIA semantics come from reka — nothing is re-implemented here.

::: tip Primitives vs. composites

`shadcn-ui` holds single-control primitives (Button / Input / Checkbox…). The components on this page are **composites**: a TreeSelect is Popover + Tree + a search box; a RangePicker is Popover + a two-month calendar + editable fields. Both are named imports from the package root; there are no subpaths.

:::

::: tip Popover contract

All four pickers (ColorPicker / DatePicker / RangePicker / TimePicker) portal their `PopoverContent` to `body` through `PopoverPortal` and explicitly apply `z-50` / `rounded-md` / `border` / `bg-popover` / `text-popover-foreground` / `shadow-md`. reka's `PopoverContent` ships none of those styles: without them the panel is transparent and sits under neighbouring cards.

:::

## Import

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

Three conventions hold across all ten: values use `v-model` (or a named model such as `v-model:targetKeys`); the disabled state is always `disabled`; copy comes from `useGlobalConfig()` where available instead of being hard-coded.

## Tree

Renders through reka `TreeRoot` / `TreeItem` with `CheckboxRoot` / `CheckboxIndicator` for checks. Keyboard navigation and `aria-expanded` / `aria-level` / `aria-selected` come from reka.

### Basic usage

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { Tree } from '@antdv/common-ui';

const data = [
  {
    key: '1',
    title: 'HQ',
    children: [
      { key: '11', title: 'R&D' },
      { key: '12', title: 'Marketing' },
    ],
  },
  { key: '2', title: 'Branch' },
];
const checked = ref<string[]>([]);
</script>

<template>
  <Tree v-model:checked-keys="checked" checkable default-expand-all :tree-data="data" />
</template>
```

### API

| prop | default | description |
| --- | --- | --- |
| `treeData` | `[]` | raw data array, interpreted by `fieldNames` |
| `fieldNames` | `{ children: 'children', key: 'key', title: 'title' }` | field mapping (`id` / `name` etc. supported) |
| `checkable` / `selectable` | `false` / `true` | checkbox / selection toggle |
| `blockNode` | `false` | whether a node fills the whole row |
| `checkedKeys` / `expandedKeys` / `selectedKeys` | — | controlled values, each with a `v-model:` |
| `defaultCheckedKeys` / `defaultExpandedKeys` / `defaultSelectedKeys` | `[]` | uncontrolled initial values |
| `defaultExpandAll` | `false` | expand all parents on first render |

### Events

`check: [keys, { checkedNodes }]`, `expand: [keys]`, `select: [keys, { node, selected }]`. `deriveChecked()` infers parent checked/half-checked state from children; the half-checked state renders a `Minus` icon in `CheckboxIndicator`.

## TreeSelect

A Popover trigger with a reka `TreeRoot` panel. Single-select shows one label; multi/checkable mode shows tags folded by `maxTagCount`.

### Basic usage

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { TreeSelect } from '@antdv/common-ui';

const value = ref<string | undefined>();
const treeData = [{ id: '1', name: 'HQ', children: [{ id: '11', name: 'R&D' }] }];
const fieldNames = { key: 'id', title: 'name', children: 'children' };
</script>

<template>
  <TreeSelect v-model="value" :tree-data="treeData" :field-names="fieldNames" show-search />
</template>
```

### API

| prop | default | description |
| --- | --- | --- |
| `treeData` / `fieldNames` | `[]` / — | same as Tree |
| `modelValue` | — | single value or value array (when `multiple`) |
| `multiple` / `checkable` | `false` / `false` | multi-select / checkable mode |
| `showSearch` | `false` | search box that filters by title |
| `defaultExpandAll` | `false` | expand all on first open |
| `maxTagCount` | — | max visible tags, the rest fold into "N more" |
| `clearable` / `disabled` | `true` / `false` | clear button / disabled |
| `placeholder` | `'请选择'` | empty placeholder |

### Events

`update:modelValue`, `change` (current value), `search` (keyword string).

## Cascader

A multi-column panel where each column is a reka `ListboxRoot` / `ListboxContent` / `ListboxItem`. Selecting a non-leaf appends a column; selecting a leaf (or `changeOnSelect`) confirms the whole path.

### Basic usage

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { Cascader } from '@antdv/common-ui';
import type { CascaderOption } from '@antdv/common-ui';

const value = ref<string[]>([]);
const options: CascaderOption[] = [
  {
    value: 'zj',
    label: 'Zhejiang',
    children: [{ value: 'hz', label: 'Hangzhou' }],
  },
  { value: 'js', label: 'Jiangsu' },
];
</script>

<template>
  <Cascader v-model="value" :options="options" />
</template>
```

### API

| prop | default | description |
| --- | --- | --- |
| `options` | `[]` | `CascaderOption[]`: `{ value, label, children?, disabled? }` |
| `modelValue` | — | path array, e.g. `['zj', 'hz']` |
| `changeOnSelect` | `false` | confirm on non-leaf selection too |
| `separator` | `' / '` | label joiner for the display value |
| `showSearch` | `false` | search all leaf paths and select directly |
| `clearable` / `disabled` | `true` / `false` | clear / disabled |

### Events

`update:modelValue` and `change`, both carrying the current path array.

## Transfer

Two Listbox panels with Checkboxes. The left panel follows `dataSource` order, the right follows `targetKeys`. Selection state is per panel; header select-all applies only to the visible (filtered) items.

### Basic usage

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { Transfer } from '@antdv/common-ui';

const targetKeys = ref<string[]>(['2']);
const dataSource = [
  { key: '1', title: 'Alice' },
  { key: '2', title: 'Bob' },
  { key: '3', title: 'Carol', disabled: true },
];
</script>

<template>
  <Transfer v-model:target-keys="targetKeys" :data-source="dataSource" show-search />
</template>
```

### API

| prop | default | description |
| --- | --- | --- |
| `dataSource` | `[]` | `TransferItem[]`, keys normalized with `String()` |
| `targetKeys` | `[]` | right-panel keys, `v-model:targetKeys` |
| `titles` | `['源列表', '目标列表']` | panel titles |
| `operation` | `['>', '<']` | move button labels |
| `showSearch` / `oneWay` | `false` / `false` | search box / hide the left arrow |
| `render` | — | custom label `(item) => string` |
| `listStyle` / `disabled` | — / `false` | list inline style / disabled |

### Events

`change: [keys, direction, movedKeys]` and `select: [direction, keys]`.

## ColorPicker

Popover + reka `ColorAreaRoot/Area/Thumb` / `ColorSliderRoot/Track/Thumb` / `ColorFieldRoot/Input` / `ColorSwatch` / `ColorSwatchPickerRoot`: saturation/brightness area, hue and alpha sliders, a hex field, H/S/L channel inputs, and preset swatches. Every part is the same native primitive used in the shadcn-vue example; the wrapper only converts between strings and reka's `Color`.

### Basic usage

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { ColorPicker } from '@antdv/common-ui';

const color = ref('#336699');
</script>

<template>
  <ColorPicker v-model="color" format="hex" :presets="['#ff0000', '#00ff00']" />
</template>
```

### API

| prop | default | description |
| --- | --- | --- |
| `modelValue` | — | color string: `#rgb` / `#rrggbb` / `rgb()` / `hsl()` |
| `defaultValue` | `'#000000'` | uncontrolled initial value |
| `format` | `'hex'` | output format: `'hex' \| 'rgb' \| 'hsl'` |
| `showAlpha` | `true` | show the alpha slider |
| `presets` | `[]` | preset swatches |
| `placeholder` / `disabled` | — / `false` | field placeholder / disabled |

### Events

`update:modelValue` and `change`, both carrying the color formatted per `format`.

## RangePicker

Popover + reka `RangeCalendarRoot/Cell/CellTrigger/Grid*` two-month calendar + `DateRangeFieldRoot` / `DateRangeFieldInput` editable fields. Pick a range on the calendar or type the dates. The quick ranges are computed with `@internationalized/date`; grid rendering and range highlighting stay inside reka.

### Basic usage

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

| prop | default | description |
| --- | --- | --- |
| `modelValue` | — | `[start, end]`, empty array when unset |
| `format` | `'YYYY-MM-DD'` | display format (dayjs) |
| `valueFormat` | same as `format` | model value format |
| `placeholder` | `['开始日期', '结束日期']` | field placeholders (English locale gives English) |
| `disabledDate` | — | `(date: Date) => boolean`, mapped to reka's `isDateUnavailable` |
| `showQuickOptions` | `true` | show the ten quick ranges (Today / Last 7 days / This quarter / Last year …) |
| `clearable` / `disabled` | `true` / `false` | clear / disabled |

### Events

`update:modelValue` and `change`, carrying an array formatted per `valueFormat`.

## DatePicker

Popover + reka `DateFieldRoot/Input` + `CalendarRoot` (day view) / `MonthPickerRoot` (month view) / `YearPickerRoot` (year view). Click the month or year in the heading to move between the three views; focus management and ARIA come from reka. The wrapper only maps the external `valueFormat` string to reka's `DateValue`.

### Basic usage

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

| prop | default | description |
| --- | --- | --- |
| `modelValue` | — | date string, parsed/emitted per `valueFormat` |
| `format` | `'YYYY-MM-DD'` | display format (dayjs) |
| `valueFormat` | same as `format` | model value format, independent of display |
| `placeholder` | `'Select date'` (Chinese locale gives `'选择日期'`) | placeholder |
| `disabledDate` | — | `(date: Date) => boolean`, mapped to reka's `isDateUnavailable` |
| `clearable` / `disabled` | `true` / `false` | clear / disabled |

### Events

`update:modelValue` and `change`, carrying the date string formatted per `valueFormat`; clearing emits `''`.

## Carousel

reka `CarouselRoot` / `Content` / `Item` / `Previous` / `Next` / `Indicator`. Horizontal or vertical, with looping, autoplay, and multiple slides per view.

### Basic usage

```vue
<script setup lang="ts">
import { Carousel } from '@antdv/common-ui';

const slides = [{ title: 'One' }, { title: 'Two' }];
</script>

<template>
  <Carousel :items="slides" :slides-per-view="1" loop autoplay />
</template>
```

Use the `#item` slot to render each slide yourself:

```vue
<Carousel :items="slides">
  <template #item="{ item, index }">
    <div class="p-4">{{ index + 1 }}: {{ item.title }}</div>
  </template>
</Carousel>
```

### API

| prop | default | description |
| --- | --- | --- |
| `items` | `[]` | `CarouselItemData[]` or string array |
| `orientation` | `'horizontal'` | `'horizontal' \| 'vertical'` |
| `slidesPerView` | `1` | slides per view |
| `loop` / `autoplay` | `false` / `false` | looping / autoplay |
| `autoplayDelay` | `3000` | autoplay interval (ms) |
| `showArrows` / `showIndicators` | `true` / `true` | arrows / indicators |

### Events

`change: [index]`. Arrow keys (up/down when vertical) are handled by the reka primitive.

## TimePicker

Popover + reka `TimeFieldRoot` / `TimeFieldInput` segmented inputs (hour/minute/second) + two `ListboxRoot` lists (hours `00`–`23`, minutes `00`–`59`), plus four quick picks. 24-hour by default; `hour12` switches to 12-hour. List selections update the draft only; click Confirm to commit.

### Basic usage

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

| prop | default | description |
| --- | --- | --- |
| `modelValue` | — | `'HH:mm:ss'` string |
| `format` | `'HH:mm:ss'` | dayjs format |
| `hour12` | `false` | 12-hour clock |
| `clearable` / `disabled` | `true` / `false` | clear / disabled |
| `placeholder` | `'请选择时间'` | placeholder |

Quick picks for `00:00`, `06:00`, `12:00`, and `18:00`, plus scrollable full lists of 24 hours and 60 minutes covering every hour/minute combination; seconds remain editable in the TimeField segments.

### Events

`update:modelValue` and `change`, carrying the time formatted per `format`.

## Affix

A reka `Primitive` root with `@vueuse/core` `useScroll` / `useEventListener` / `useWindowSize` scroll tracking. In `fixed` mode it switches positioning via JS and inserts a placeholder height; in `sticky` mode it uses CSS sticky.

### Basic usage

```vue
<script setup lang="ts">
import { Affix } from '@antdv/common-ui';
</script>

<template>
  <Affix :offset="80" :z-index="100">
    <div class="rounded border bg-background p-2">Sticks 80px from the top</div>
  </Affix>
</template>
```

### API

| prop | default | description |
| --- | --- | --- |
| `offset` | `0` | distance from the scroll container top (px) |
| `position` | `'fixed'` | `'fixed'` (JS) or `'sticky'` (CSS) |
| `target` | `window` | scroll container selector or element |
| `zIndex` | `100` | z-index while affixed |

### Events

`change: [affixed]`. The root carries `data-common-affix` and `data-affixed` (`'true'` / `'false'`).

## Notes

::: warning Keys are compared as strings
Tree / TreeSelect / Transfer / Cascader accept `number` or `string` keys and normalize them with `String()`. So `:checked-keys="[1]"` and `['1']` address the same node. Emitted keys keep their original type — business data is never silently rewritten.
:::

## Related pages

- [Shared components](/en/components/common-ui) — the rest of this package and its conventions
- [Form](/en/components/form) — how BasicForm registers these as fields
- [Examples](/en/components/) — live example pages and how to open them
