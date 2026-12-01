<script setup lang="ts">
import type { DateRange, DateValue } from 'reka-ui';

import type { RangePickerEmits, RangePickerProps, RangePickerValue } from './types';

import { computed, ref, shallowRef, watch } from 'vue';

import { cn } from '@antdv/shared/utils/cn';
import { CalendarDate, getLocalTimeZone, today } from '@internationalized/date';
import { CalendarDays, ChevronLeft, ChevronRight, X } from '@lucide/vue';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import {
  DateRangeFieldInput,
  DateRangeFieldRoot,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  RangeCalendarCell,
  RangeCalendarCellTrigger,
  RangeCalendarGrid,
  RangeCalendarGridBody,
  RangeCalendarGridHead,
  RangeCalendarGridRow,
  RangeCalendarHeadCell,
  RangeCalendarNext,
  RangeCalendarPrev,
  RangeCalendarRoot,
} from 'reka-ui';

import { useGlobalConfig } from '../config-provider';

defineOptions({ name: 'RangePicker' });

/**
 * 复用 reka-ui 原生原子（不改核心行为，只做业务值格式包装）：
 * - `PopoverRoot/Trigger/Portal/Content`：浮层与键盘导航；
 * - `RangeCalendarRoot/Cell/CellTrigger/Grid*`：官网 RangePicker 示例的双月范围日历；
 * - `DateRangeFieldRoot/Input`：官网示例底部的可编辑范围字段。
 * 快捷区间用 `@internationalized/date` 计算，避免自己维护一套日历运算。
 */
const props = withDefaults(defineProps<RangePickerProps>(), {
  modelValue: undefined,
  disabled: false,
  format: 'YYYY-MM-DD',
  valueFormat: undefined,
  placeholder: undefined,
  clearable: true,
  disabledDate: undefined,
  showQuickOptions: true,
});

const emit = defineEmits<RangePickerEmits>();
const globalConfig = useGlobalConfig();

// dayjs 默认不认识自定义解析格式，这里扩展一次即可（幂等）
dayjs.extend(customParseFormat);

const resolvedValueFormat = computed(() => props.valueFormat || props.format);
const resolvedPlaceholder = computed<[string, string]>(() =>
  props.placeholder
  ?? (globalConfig.locale === 'en-US'
    ? ['Start date', 'End date']
    : ['开始日期', '结束日期']),
);
const isEnglish = computed(() => globalConfig.locale === 'en-US');
const label = (zh: string, en: string) => (isEnglish.value ? en : zh);

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function toISO(date: DateValue): string {
  return `${date.year}-${pad(date.month)}-${pad(date.day)}`;
}

/** 外部字符串 → reka 的 CalendarDate；格式由 valueFormat 决定 */
function parseStored(value: string | undefined): DateValue | undefined {
  if (!value)
    return undefined;
  const parsed = dayjs(value, resolvedValueFormat.value, true);
  if (!parsed.isValid())
    return undefined;
  // reka-ui 与宿主各带一份 @internationalized/date，CalendarDate 在 TS 里是名义类型，
  // 结构相同但互不赋值；这里做局部断言，运行时对象完全兼容 reka 的 DateValue。
  return new CalendarDate(parsed.year(), parsed.month() + 1, parsed.date()) as unknown as DateValue;
}

function formatStored(date: DateValue | undefined): string {
  return date ? dayjs(toISO(date)).format(resolvedValueFormat.value) : '';
}

function formatDisplayValue(value: string | undefined): string {
  if (!value)
    return '';
  const parsed = dayjs(value, resolvedValueFormat.value, true);
  return parsed.isValid() ? parsed.format(props.format) : '';
}

function normalizeValue(value: RangePickerValue | undefined): RangePickerValue {
  return Array.isArray(value) && value.length === 2
    ? [value[0], value[1]]
    : [];
}

function sameValue(a: RangePickerValue, b: RangePickerValue): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

function toDateRange(value: RangePickerValue): DateRange {
  return {
    start: parseStored(value[0]),
    end: parseStored(value[1]),
  };
}

function rangeKey(range: DateRange): string {
  return `${range.start ? toISO(range.start) : ''}|${range.end ? toISO(range.end) : ''}`;
}

/** 非受控兜底：外部没传 modelValue 时面板选择也要立即显示 */
const innerValue = ref<RangePickerValue>(normalizeValue(props.modelValue));
// 用 shallowRef 避免 Vue 把 DateValue 类实例深解包成名义类型不兼容的结构
const dateRange = shallowRef<DateRange>(toDateRange(innerValue.value));
const open = ref(false);
let lastRangeKey = rangeKey(dateRange.value);

watch(
  () => props.modelValue,
  (value) => {
    const next = normalizeValue(value);
    if (sameValue(next, innerValue.value))
      return;
    innerValue.value = next;
    const nextRange = toDateRange(next);
    const key = rangeKey(nextRange);
    if (key !== rangeKey(dateRange.value)) {
      // 外部同步不应当再被当成一次用户变更回抛
      lastRangeKey = key;
      dateRange.value = nextRange;
    }
  },
);

watch(
  dateRange,
  (range) => {
    const key = rangeKey(range);
    if (key === lastRangeKey)
      return;
    lastRangeKey = key;

    const start = formatStored(range.start);
    const end = formatStored(range.end);
    // 只点选了开始日期：保留中间态给日历高亮，但先不对外发事件
    if (start && !end)
      return;
    commit(start && end ? [start, end] : []);
  },
  { deep: true },
);

function commit(next: RangePickerValue) {
  if (sameValue(next, innerValue.value))
    return;
  innerValue.value = next;
  emit('update:modelValue', next);
  emit('change', next);
}

function handleClear() {
  dateRange.value = { start: undefined, end: undefined };
  commit([]);
}

/** props 的 disabledDate 收口成 reka 认识的 Matcher */
function isDateUnavailable(date: DateValue): boolean {
  if (!props.disabledDate)
    return false;
  return props.disabledDate(new Date(date.year, date.month - 1, date.day));
}

function monthLabel(date: DateValue): string {
  const parsed = dayjs(toISO(date));
  return isEnglish.value ? parsed.format('MMMM YYYY') : parsed.format('YYYY年M月');
}

/* ------------------------------------------------------------------
 * 快捷区间：复用官网 RangePicker 示例的 10 个选项，日期运算全部交给
 * @internationalized/date，组件里只做「算出一个 DateRange」这一件事。
 * ------------------------------------------------------------------ */
function asDateValue(date: CalendarDate): DateValue {
  return date as unknown as DateValue;
}

function currentDate(): CalendarDate {
  const value = today(getLocalTimeZone());
  return value as unknown as CalendarDate;
}

function shiftDays(base: CalendarDate, days: number): DateValue {
  return asDateValue(base.add({ days }));
}

function shiftMonths(base: CalendarDate, months: number): CalendarDate {
  return base.add({ months }) as unknown as CalendarDate;
}

function shiftYears(base: CalendarDate, years: number): CalendarDate {
  return base.add({ years }) as unknown as CalendarDate;
}

function startOfMonth(base: CalendarDate): DateValue {
  return asDateValue(base.set({ day: 1 }));
}

function endOfMonth(base: CalendarDate): DateValue {
  return asDateValue(base.set({ day: dayjs(`${base.year}-${pad(base.month)}-01`).endOf('month').date() }));
}

/** 1-based 月份换算季度起点；offset=-1 取上一季度 */
function quarterStart(base: CalendarDate, offset = 0): CalendarDate {
  const index = Math.floor((base.month - 1) / 3) + offset;
  const year = base.year + Math.floor(index / 4);
  const normalized = ((index % 4) + 4) % 4;
  return new CalendarDate(year, normalized * 3 + 1, 1);
}

function quarterEnd(start: CalendarDate): DateValue {
  return asDateValue(start.add({ months: 3 }).subtract({ days: 1 }));
}

interface QuickOption {
  apply: () => void;
  label: string;
}

function range(start: DateValue, end: DateValue): () => void {
  return () => {
    dateRange.value = { start, end };
    // 快捷选择是一次明确提交，直接收起浮层
    open.value = false;
  };
}

const quickOptions = computed<QuickOption[]>(() => {
  const now = currentDate();
  const yesterday = shiftDays(now, -1);
  const lastMonth = shiftMonths(now, -1);
  const lastYear = shiftYears(now, -1);
  const thisQuarter = quarterStart(now);
  const lastQuarter = quarterStart(now, -1);

  return [
    { label: label('今天', 'Today'), apply: range(now as unknown as DateValue, now as unknown as DateValue) },
    { label: label('昨天', 'Yesterday'), apply: range(yesterday, yesterday) },
    { label: label('近 7 天', 'Last 7 days'), apply: range(shiftDays(now, -6), now as unknown as DateValue) },
    { label: label('近 30 天', 'Last 30 days'), apply: range(shiftDays(now, -29), now as unknown as DateValue) },
    { label: label('本月', 'This month'), apply: range(startOfMonth(now), now as unknown as DateValue) },
    { label: label('上月', 'Last month'), apply: range(startOfMonth(lastMonth), endOfMonth(lastMonth)) },
    { label: label('本季度', 'This quarter'), apply: range(asDateValue(thisQuarter), now as unknown as DateValue) },
    { label: label('上季度', 'Last quarter'), apply: range(asDateValue(lastQuarter), quarterEnd(lastQuarter)) },
    { label: label('今年', 'This year'), apply: range(asDateValue(new CalendarDate(now.year, 1, 1)), now as unknown as DateValue) },
    { label: label('去年', 'Last year'), apply: range(asDateValue(new CalendarDate(lastYear.year, 1, 1)), asDateValue(new CalendarDate(lastYear.year, 12, 31))) },
  ];
});

const hasValue = computed(() => innerValue.value.length === 2);
const displayText = computed(() => {
  if (hasValue.value) {
    const [start, end] = innerValue.value;
    const startText = formatDisplayValue(start);
    const endText = formatDisplayValue(end);
    if (startText && endText)
      return `${startText} ~ ${endText}`;
  }
  return `${resolvedPlaceholder.value[0]} ~ ${resolvedPlaceholder.value[1]}`;
});
</script>

<template>
  <div
    data-common-rangepicker
    :class="cn('w-full min-w-0', props.disabled && 'opacity-60')"
  >
    <PopoverRoot v-model:open="open">
      <div class="flex w-full min-w-0 items-center gap-1">
        <PopoverTrigger as-child :disabled="props.disabled">
          <button
            type="button"
            data-common-rangepicker-trigger
            aria-label="选择日期范围"
            :disabled="props.disabled"
            :class="
              cn(
                'flex w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background px-2.5 py-1.5 text-sm shadow-xs outline-none',
                'hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring',
                props.disabled && 'cursor-not-allowed',
              )
            "
          >
            <CalendarDays class="size-4 shrink-0 opacity-60" aria-hidden="true" />
            <span
              class="min-w-0 flex-1 truncate text-left tabular-nums"
              :class="hasValue ? '' : 'text-muted-foreground'"
            >
              {{ displayText }}
            </span>
          </button>
        </PopoverTrigger>

        <button
          v-if="props.clearable && hasValue && !props.disabled"
          type="button"
          data-common-rangepicker-clear
          aria-label="清除日期范围"
          class="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          @click="handleClear"
        >
          <X class="size-3.5" aria-hidden="true" />
        </button>
      </div>

      <PopoverPortal>
        <PopoverContent
          data-common-rangepicker-panel
          align="start"
          :side-offset="8"
          class="z-50 max-h-[min(80vh,36rem)] w-auto max-w-[min(92vw,52rem)] space-y-3 overflow-y-auto rounded-md border bg-popover p-3 text-popover-foreground shadow-md outline-hidden"
        >
          <div class="flex flex-col-reverse gap-3 lg:flex-row">
            <!-- 官网示例的快捷区间栏：只做数据设置，不自己实现日历选择 -->
            <div
              v-if="props.showQuickOptions"
              data-common-rangepicker-quick
              class="flex shrink-0 flex-row gap-1 overflow-x-auto lg:w-32 lg:flex-col lg:border-r lg:pr-2 lg:overflow-visible"
            >
              <button
                v-for="option in quickOptions"
                :key="option.label"
                type="button"
                data-common-rangepicker-quick-item
                class="shrink-0 rounded-md bg-transparent px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                @click="option.apply"
              >
                {{ option.label }}
              </button>
            </div>

            <div class="min-w-0 flex-1">
              <!-- reka 原生范围字段：segments 由 reka 生成，组件只负责套业务样式 -->
              <DateRangeFieldRoot
                v-slot="{ segments }"
                v-model="dateRange"
                data-common-rangepicker-field
                :disabled="props.disabled"
                :locale="globalConfig.locale"
                :is-date-unavailable="isDateUnavailable"
              >
                <div
                  data-common-rangepicker-field-inputs
                  class="flex w-full min-w-0 items-center gap-0.5 rounded-md border border-input bg-background p-1"
                >
                  <template v-for="(segment, index) in segments.start" :key="`start-${index}-${segment.part}`">
                    <DateRangeFieldInput
                      :part="segment.part"
                      type="start"
                      data-common-rangepicker-field-input
                      class="rounded px-0.5 text-xs tabular-nums outline-none data-[invalid]:text-destructive focus-visible:bg-accent"
                    >{{ segment.value }}</DateRangeFieldInput>
                  </template>
                  <span class="px-1 text-xs text-muted-foreground" aria-hidden="true">~</span>
                  <template v-for="(segment, index) in segments.end" :key="`end-${index}-${segment.part}`">
                    <DateRangeFieldInput
                      :part="segment.part"
                      type="end"
                      data-common-rangepicker-field-input
                      class="rounded px-0.5 text-xs tabular-nums outline-none data-[invalid]:text-destructive focus-visible:bg-accent"
                    >{{ segment.value }}</DateRangeFieldInput>
                  </template>
                </div>
              </DateRangeFieldRoot>

              <!--
                官网 RangePicker 示例的原生双月日历。
                grid / weekDays 来自 RangeCalendarRoot slot，月历渲染与范围高亮全由 reka 负责。
              -->
              <RangeCalendarRoot
                v-slot="{ grid, weekDays }"
                v-model="dateRange"
                data-common-rangepicker-calendar
                data-slot="range-calendar"
                :disabled="props.disabled"
                :locale="globalConfig.locale"
                :number-of-months="2"
                :fixed-weeks="true"
                :is-date-unavailable="isDateUnavailable"
                class="mt-3 flex flex-col gap-3"
              >
                <div
                  v-for="(month, index) in grid"
                  :key="month.value.toString()"
                  class="min-w-0"
                >
                  <div class="mb-1 flex items-center justify-between gap-2">
                    <RangeCalendarPrev
                      v-if="index === 0"
                      data-common-rangepicker-prev
                      aria-label="上一个月"
                      class="grid size-7 place-items-center rounded-md outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronLeft class="size-4" aria-hidden="true" />
                    </RangeCalendarPrev>
                    <span v-else class="size-7" aria-hidden="true" />
                    <span class="flex-1 text-center text-xs font-medium">
                      {{ monthLabel(month.value) }}
                    </span>
                    <RangeCalendarNext
                      v-if="index === grid.length - 1"
                      data-common-rangepicker-next
                      aria-label="下一个月"
                      class="grid size-7 place-items-center rounded-md outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronRight class="size-4" aria-hidden="true" />
                    </RangeCalendarNext>
                    <span v-else class="size-7" aria-hidden="true" />
                  </div>

                  <RangeCalendarGrid class="w-full border-collapse select-none">
                    <RangeCalendarGridHead>
                      <RangeCalendarGridRow class="flex">
                        <RangeCalendarHeadCell
                          v-for="(weekDay, dayIndex) in weekDays"
                          :key="dayIndex"
                          class="flex-1 text-center text-[11px] font-normal text-muted-foreground"
                        >
                          {{ weekDay }}
                        </RangeCalendarHeadCell>
                      </RangeCalendarGridRow>
                    </RangeCalendarGridHead>
                    <RangeCalendarGridBody>
                      <RangeCalendarGridRow
                        v-for="(weekDates, weekIndex) in month.rows"
                        :key="`week-${weekIndex}`"
                        class="flex"
                      >
                        <RangeCalendarCell
                          v-for="(weekDate, dayIndex) in weekDates"
                          :key="`day-${dayIndex}`"
                          :date="weekDate"
                          class="flex-1"
                        >
                          <RangeCalendarCellTrigger
                            data-common-rangepicker-cell
                            :day="weekDate"
                            :month="month.value"
                            class="grid size-7 place-items-center rounded-md text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[outside-view]:opacity-40 data-[selected]:bg-primary data-[selected]:text-primary-foreground data-[unavailable]:line-through data-[unavailable]:opacity-40"
                          >
                            {{ weekDate.day }}
                          </RangeCalendarCellTrigger>
                        </RangeCalendarCell>
                      </RangeCalendarGridRow>
                    </RangeCalendarGridBody>
                  </RangeCalendarGrid>
                </div>
              </RangeCalendarRoot>
            </div>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </div>
</template>
