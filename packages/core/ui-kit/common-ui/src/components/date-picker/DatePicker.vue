<script setup lang="ts">
import type { DateValue } from 'reka-ui';

import type { DatePickerEmits, DatePickerProps } from './types';

import { computed, nextTick, ref, shallowRef, watch } from 'vue';

import { cn } from '@antdv/shared/utils/cn';
import { CalendarDate, getLocalTimeZone, today } from '@internationalized/date';
import { CalendarDays, ChevronLeft, ChevronRight, X } from '@lucide/vue';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import {
  CalendarCell,
  CalendarCellTrigger,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHead,
  CalendarGridRow,
  CalendarHeadCell,
  CalendarHeader,
  CalendarHeading,
  CalendarNext,
  CalendarPrev,
  CalendarRoot,
  DateFieldInput,
  DateFieldRoot,
  MonthPickerCell,
  MonthPickerCellTrigger,
  MonthPickerGrid,
  MonthPickerGridBody,
  MonthPickerGridRow,
  MonthPickerHeader,
  MonthPickerHeading,
  MonthPickerNext,
  MonthPickerPrev,
  MonthPickerRoot,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  YearPickerCell,
  YearPickerCellTrigger,
  YearPickerGrid,
  YearPickerGridBody,
  YearPickerGridRow,
  YearPickerHeader,
  YearPickerHeading,
  YearPickerNext,
  YearPickerPrev,
  YearPickerRoot,
} from 'reka-ui';

import { useGlobalConfig } from '../config-provider';

defineOptions({ name: 'DatePicker' });

/**
 * 复用 reka-ui 原生原子（不改核心行为，只做业务值格式包装与视图切换）：
 * - `PopoverRoot/Trigger/Portal/Content`：浮层；
 * - `CalendarRoot/Cell/CellTrigger/Grid*`：官网 DatePicker 示例的日视图；
 * - `MonthPickerRoot/Cell/CellTrigger/Grid*`：官网示例的月视图；
 * - `YearPickerRoot/Cell/CellTrigger/Grid*`：官网示例的年视图；
 * - `DateFieldRoot/Input`：面板底部的可编辑日期字段。
 * 日/月/年之间的切换只改变渲染哪一棵 reka 根组件，键盘导航与 ARIA 由 reka 自己管理。
 */
const props = withDefaults(defineProps<DatePickerProps>(), {
  modelValue: undefined,
  disabled: false,
  format: 'YYYY-MM-DD',
  valueFormat: undefined,
  placeholder: undefined,
  clearable: true,
  disabledDate: undefined,
});

const emit = defineEmits<DatePickerEmits>();
const globalConfig = useGlobalConfig();

dayjs.extend(customParseFormat);

type View = 'day' | 'month' | 'year';

const view = ref<View>('day');
const open = ref(false);
const panelRef = ref<HTMLElement | null>(null);

const resolvedValueFormat = computed(() => props.valueFormat || props.format);
const resolvedPlaceholder = computed(
  () => props.placeholder ?? (globalConfig.locale === 'en-US' ? 'Select date' : '选择日期'),
);
const isEnglish = computed(() => globalConfig.locale === 'en-US');

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function toISO(date: DateValue): string {
  return `${date.year}-${pad(date.month)}-${pad(date.day)}`;
}

function keyOf(date: DateValue | null): string {
  return date ? toISO(date) : '';
}

function asDateValue(date: CalendarDate): DateValue {
  return date as unknown as DateValue;
}

function currentDate(): CalendarDate {
  return today(getLocalTimeZone()) as unknown as CalendarDate;
}

function parseStored(value: string | undefined): DateValue | null {
  if (!value)
    return null;
  const parsed = dayjs(value, resolvedValueFormat.value, true);
  if (!parsed.isValid())
    return null;
  return asDateValue(new CalendarDate(parsed.year(), parsed.month() + 1, parsed.date()));
}

function formatStored(date: DateValue | null): string {
  return date ? dayjs(toISO(date)).format(resolvedValueFormat.value) : '';
}

function formatDisplay(value: string): string {
  if (!value)
    return '';
  const parsed = dayjs(value, resolvedValueFormat.value, true);
  return parsed.isValid() ? parsed.format(props.format) : '';
}

/** shallowRef 避免 Vue 深解包 DateValue 类实例，保持 reka 的名义类型契约 */
const innerValue = ref<string>(props.modelValue ?? '');
const selectedDate = shallowRef<DateValue | null>(parseStored(innerValue.value));
const calendarPlaceholder = shallowRef<DateValue>(selectedDate.value ?? asDateValue(currentDate()));
let lastValue = innerValue.value;

watch(
  () => props.modelValue,
  (value) => {
    const next = value ?? '';
    if (next === innerValue.value)
      return;
    innerValue.value = next;
    const parsed = parseStored(next);
    if (keyOf(parsed) !== keyOf(selectedDate.value)) {
      selectedDate.value = parsed;
      if (parsed)
        calendarPlaceholder.value = parsed;
    }
    lastValue = next;
  },
);

watch(selectedDate, (date) => {
  const next = formatStored(date);
  if (next === lastValue)
    return;
  lastValue = next;
  innerValue.value = next;
  emit('update:modelValue', next);
  emit('change', next);
});

const displayText = computed(() => formatDisplay(innerValue.value));
const monthLabel = computed(() => {
  const month = dayjs(`${calendarPlaceholder.value.year}-${pad(calendarPlaceholder.value.month)}-01`);
  return isEnglish.value ? month.format('MMM').toUpperCase() : month.format('M月');
});
const yearLabel = computed(() => String(calendarPlaceholder.value.year));

function isDateUnavailable(date: DateValue): boolean {
  if (!props.disabledDate)
    return false;
  return props.disabledDate(new Date(date.year, date.month - 1, date.day));
}

function handleOpenChange(value: boolean) {
  if (!value)
    return;
  view.value = 'day';
  if (selectedDate.value)
    calendarPlaceholder.value = selectedDate.value;
}

function openMonthView() {
  view.value = 'month';
}

function openYearView() {
  view.value = 'year';
}

function onMonthSelect(value: DateValue | DateValue[] | undefined) {
  if (!value || Array.isArray(value))
    return;
  calendarPlaceholder.value = value;
  view.value = 'day';
}

function onYearSelect(value: DateValue | DateValue[] | undefined) {
  if (!value || Array.isArray(value))
    return;
  calendarPlaceholder.value = value;
  view.value = 'month';
}

/** 官网示例的焦点迁移：切视图后把焦点放到当前聚焦项或第一个可选项 */
function focusFirstCell(nextView: View) {
  const root = panelRef.value;
  if (!root)
    return;
  const selector = nextView === 'day'
    ? '[data-common-datepicker-cell]'
    : nextView === 'month'
      ? '[data-common-datepicker-month-cell]'
      : '[data-common-datepicker-year-cell]';
  const focused = root.querySelector<HTMLElement>(`${selector}[data-focused]`);
  const first = root.querySelector<HTMLElement>(`${selector}:not([data-disabled]):not([data-unavailable])`);
  (focused ?? first)?.focus();
}

watch(view, async (nextView) => {
  await nextTick();
  focusFirstCell(nextView);
});

function handleClear() {
  selectedDate.value = null;
  lastValue = '';
  innerValue.value = '';
  emit('update:modelValue', '');
  emit('change', '');
}

const navButtonClass = 'text-foreground hover:bg-accent grid size-7 place-items-center rounded-md bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-ring';
const headingGroupClass = 'flex items-center gap-1';
const monthButtonClass = 'hover:bg-accent rounded px-1.5 py-1 text-xs font-semibold tracking-wide uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring';
const yearButtonClass = 'hover:bg-accent rounded px-1.5 py-1 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring';
const cellTriggerBase = 'text-foreground hover:bg-accent focus-visible:ring-ring relative flex size-8 items-center justify-center rounded-md text-sm outline-none focus-visible:ring-2 data-[selected]:bg-primary data-[selected]:text-primary-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-30 data-[unavailable]:pointer-events-none data-[unavailable]:line-through data-[today]:font-semibold data-[outside-view]:opacity-30';
</script>

<template>
  <div
    data-common-datepicker
    :class="cn('inline-flex w-full min-w-0 items-center align-middle', props.disabled && 'opacity-60')"
  >
    <PopoverRoot v-model:open="open" @update:open="handleOpenChange">
      <PopoverTrigger as-child :disabled="props.disabled">
        <button
          type="button"
          data-common-datepicker-trigger
          :aria-label="resolvedPlaceholder"
          :disabled="props.disabled"
          :class="
            cn(
              'border-input bg-background ring-offset-background flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border px-3 text-left text-sm whitespace-nowrap transition-colors',
              'hover:bg-accent/50 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
              'disabled:cursor-not-allowed disabled:opacity-50',
              !displayText && 'text-muted-foreground',
            )
          "
        >
          <CalendarDays class="size-4 shrink-0 opacity-60" aria-hidden="true" />
          <span class="min-w-0 flex-1 truncate tabular-nums">
            {{ displayText || resolvedPlaceholder }}
          </span>
          <span
            v-if="props.clearable && displayText && !props.disabled"
            data-common-datepicker-clear
            role="button"
            tabindex="0"
            aria-label="清除日期"
            class="shrink-0 rounded-sm p-0.5 opacity-60 hover:bg-accent hover:opacity-100"
            @click.stop="handleClear"
            @keydown.enter.prevent="handleClear"
          >
            <X class="size-3.5" />
          </span>
          <ChevronRight class="size-4 shrink-0 rotate-90 opacity-60" aria-hidden="true" />
        </button>
      </PopoverTrigger>

      <PopoverPortal>
        <PopoverContent
          data-common-datepicker-panel
          align="start"
          :side-offset="8"
          class="z-50 max-h-[min(80vh,32rem)] w-auto min-w-72 overflow-y-auto rounded-md border bg-popover p-3 text-popover-foreground shadow-md outline-hidden"
        >
          <div class="space-y-3">
            <!-- 官网示例同款 DateField：segments 由 reka 生成，输入框只套样式 -->
            <DateFieldRoot
              v-slot="{ segments }"
              v-model="selectedDate"
              data-common-datepicker-field
              :disabled="props.disabled"
              :locale="globalConfig.locale"
              :is-date-unavailable="isDateUnavailable"
              class="flex items-center gap-0.5 rounded-md border border-input bg-background p-1"
            >
              <DateFieldInput
                v-for="segment in segments"
                :key="segment.part"
                data-common-datepicker-field-input
                :part="segment.part"
                class="rounded px-0.5 text-center text-xs tabular-nums outline-none focus:bg-accent data-[placeholder]:text-muted-foreground"
              >
                {{ segment.value }}
              </DateFieldInput>
            </DateFieldRoot>

            <div ref="panelRef" data-common-datepicker-calendar>
              <!-- 日视图：reka CalendarRoot -->
              <CalendarRoot
                v-if="view === 'day'"
                v-slot="{ weekDays, grid }"
                v-model="selectedDate"
                v-model:placeholder="calendarPlaceholder"
                data-common-datepicker-day-view
                :disabled="props.disabled"
                :locale="globalConfig.locale"
                :fixed-weeks="true"
                :is-date-unavailable="isDateUnavailable"
                class="flex flex-col"
              >
                <CalendarHeader class="mb-2 flex items-center justify-between">
                  <CalendarPrev :class="navButtonClass" aria-label="上一个月">
                    <ChevronLeft class="size-4" aria-hidden="true" />
                  </CalendarPrev>
                  <CalendarHeading :class="headingGroupClass">
                    <button
                      type="button"
                      data-common-datepicker-view-month
                      :class="[monthButtonClass, 'hover:bg-accent']"
                      :aria-pressed="false"
                      :aria-label="isEnglish ? 'Select month view' : '选择月份视图'"
                      @click="openMonthView"
                    >
                      {{ monthLabel }}
                    </button>
                    <button
                      type="button"
                      data-common-datepicker-view-year
                      :class="[yearButtonClass, 'hover:bg-accent']"
                      :aria-pressed="false"
                      :aria-label="isEnglish ? 'Select year view' : '选择年份视图'"
                      @click="openYearView"
                    >
                      {{ yearLabel }}
                    </button>
                  </CalendarHeading>
                  <CalendarNext :class="navButtonClass" aria-label="下一个月">
                    <ChevronRight class="size-4" aria-hidden="true" />
                  </CalendarNext>
                </CalendarHeader>

                <CalendarGrid
                  v-for="month in grid"
                  :key="month.value.toString()"
                  class="w-full border-collapse select-none"
                >
                  <CalendarGridHead>
                    <CalendarGridRow class="mb-1 grid w-full grid-cols-7">
                      <CalendarHeadCell
                        v-for="(weekDay, index) in weekDays"
                        :key="index"
                        class="text-muted-foreground rounded-md text-center text-[11px]"
                      >
                        {{ weekDay }}
                      </CalendarHeadCell>
                    </CalendarGridRow>
                  </CalendarGridHead>
                  <CalendarGridBody>
                    <CalendarGridRow
                      v-for="(weekDates, rowIndex) in month.rows"
                      :key="`week-${rowIndex}`"
                      class="grid grid-cols-7"
                    >
                      <CalendarCell
                        v-for="weekDate in weekDates"
                        :key="weekDate.toString()"
                        :date="weekDate"
                        class="text-center"
                      >
                        <CalendarCellTrigger
                          data-common-datepicker-cell
                          :day="weekDate"
                          :month="month.value"
                          :class="cellTriggerBase"
                        >
                          {{ weekDate.day }}
                        </CalendarCellTrigger>
                      </CalendarCell>
                    </CalendarGridRow>
                  </CalendarGridBody>
                </CalendarGrid>
              </CalendarRoot>

              <!-- 月视图：reka MonthPickerRoot -->
              <MonthPickerRoot
                v-else-if="view === 'month'"
                v-slot="{ grid }"
                v-model:placeholder="calendarPlaceholder"
                data-common-datepicker-month-view
                :disabled="props.disabled"
                :locale="globalConfig.locale"
                class="flex flex-col"
                @update:model-value="onMonthSelect"
              >
                <MonthPickerHeader class="mb-2 flex items-center justify-between">
                  <MonthPickerPrev :class="navButtonClass" aria-label="上一年">
                    <ChevronLeft class="size-4" aria-hidden="true" />
                  </MonthPickerPrev>
                  <MonthPickerHeading :class="headingGroupClass">
                    <button
                      type="button"
                      data-common-datepicker-view-month
                      :class="[monthButtonClass, 'hover:bg-accent']"
                      :aria-pressed="true"
                      :aria-label="isEnglish ? 'Select month view' : '选择月份视图'"
                      @click="openMonthView"
                    >
                      {{ monthLabel }}
                    </button>
                    <button
                      type="button"
                      data-common-datepicker-view-year
                      :class="[yearButtonClass, 'hover:bg-accent']"
                      :aria-pressed="false"
                      :aria-label="isEnglish ? 'Select year view' : '选择年份视图'"
                      @click="openYearView"
                    >
                      {{ yearLabel }}
                    </button>
                  </MonthPickerHeading>
                  <MonthPickerNext :class="navButtonClass" aria-label="下一年">
                    <ChevronRight class="size-4" aria-hidden="true" />
                  </MonthPickerNext>
                </MonthPickerHeader>
                <MonthPickerGrid class="w-full">
                  <MonthPickerGridBody>
                    <MonthPickerGridRow
                      v-for="(monthRow, rowIndex) in grid.rows"
                      :key="`month-row-${rowIndex}`"
                      class="grid grid-cols-4 gap-1"
                    >
                      <MonthPickerCell
                        v-for="month in monthRow"
                        :key="month.toString()"
                        :date="month"
                      >
                        <MonthPickerCellTrigger
                          data-common-datepicker-month-cell
                          :month="month"
                          :class="cellTriggerBase"
                        />
                      </MonthPickerCell>
                    </MonthPickerGridRow>
                  </MonthPickerGridBody>
                </MonthPickerGrid>
              </MonthPickerRoot>

              <!-- 年视图：reka YearPickerRoot -->
              <YearPickerRoot
                v-else
                v-slot="{ grid }"
                v-model:placeholder="calendarPlaceholder"
                data-common-datepicker-year-view
                :disabled="props.disabled"
                :locale="globalConfig.locale"
                class="flex flex-col"
                @update:model-value="onYearSelect"
              >
                <YearPickerHeader class="mb-2 flex items-center justify-between">
                  <YearPickerPrev :class="navButtonClass" aria-label="上十年">
                    <ChevronLeft class="size-4" aria-hidden="true" />
                  </YearPickerPrev>
                  <YearPickerHeading :class="headingGroupClass">
                    <button
                      type="button"
                      data-common-datepicker-view-month
                      :class="[monthButtonClass, 'hover:bg-accent']"
                      :aria-pressed="false"
                      :aria-label="isEnglish ? 'Select month view' : '选择月份视图'"
                      @click="openMonthView"
                    >
                      {{ monthLabel }}
                    </button>
                    <button
                      type="button"
                      data-common-datepicker-view-year
                      :class="[yearButtonClass, 'hover:bg-accent']"
                      :aria-pressed="true"
                      :aria-label="isEnglish ? 'Select year view' : '选择年份视图'"
                      @click="openYearView"
                    >
                      {{ yearLabel }}
                    </button>
                  </YearPickerHeading>
                  <YearPickerNext :class="navButtonClass" aria-label="下十年">
                    <ChevronRight class="size-4" aria-hidden="true" />
                  </YearPickerNext>
                </YearPickerHeader>
                <YearPickerGrid class="w-full">
                  <YearPickerGridBody>
                    <YearPickerGridRow
                      v-for="(yearRow, rowIndex) in grid.rows"
                      :key="`year-row-${rowIndex}`"
                      class="grid grid-cols-4 gap-1"
                    >
                      <YearPickerCell
                        v-for="year in yearRow"
                        :key="year.toString()"
                        :date="year"
                      >
                        <YearPickerCellTrigger
                          data-common-datepicker-year-cell
                          :year="year"
                          :class="cellTriggerBase"
                        />
                      </YearPickerCell>
                    </YearPickerGridRow>
                  </YearPickerGridBody>
                </YearPickerGrid>
              </YearPickerRoot>
            </div>

            <div class="flex justify-end border-t pt-2">
              <button
                v-if="props.clearable"
                type="button"
                data-common-datepicker-clear-button
                class="hover:bg-accent rounded px-2 py-1 text-xs"
                @click="handleClear"
              >
                {{ isEnglish ? 'Clear' : '清除' }}
              </button>
            </div>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </div>
</template>
