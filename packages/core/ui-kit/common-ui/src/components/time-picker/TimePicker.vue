<script setup lang="ts">
import type { TimeValue } from 'reka-ui';

import type { TimePickerEmits, TimePickerProps } from './types';

import { computed, ref, shallowRef, watch } from 'vue';

import { cn } from '@antdv/shared/utils/cn';
import { Check, ChevronDown, Clock, X } from '@lucide/vue';
import { parseTime } from '@internationalized/date';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import {
  ListboxItem,
  ListboxRoot,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  TimeFieldInput,
  TimeFieldRoot,
} from 'reka-ui';

dayjs.extend(customParseFormat);

defineOptions({ name: 'TimePicker' });

const props = withDefaults(defineProps<TimePickerProps>(), {
  clearable: true,
  disabled: false,
  format: 'HH:mm:ss',
  hour12: false,
  modelValue: undefined,
  placeholder: '请选择时间',
});

const emit = defineEmits<TimePickerEmits>();

const modelValue = defineModel<string>('modelValue', { default: '' });
const open = ref(false);
/** 面板内编辑的草稿值，确认后才回写 modelValue；shallowRef 避免 Time 实例被 Vue 解包成不兼容的结构体 */
const draftValue = shallowRef<TimeValue | null>(null);

/** 常用时间保留原有 4 项，完整覆盖由下面的小时 / 分钟列表承担 */
const quickTimes = ['00:00:00', '06:00:00', '12:00:00', '18:00:00'];

/**
 * 复用 reka 的 Listbox 做全量枚举：小时 00-23、分钟 00-59。
 * 秒仍由 TimeFieldRoot 的 segment 编辑，这里只补齐"任意时分都能选到"的能力，
 * 不改 TimeFieldRoot 的核心交互逻辑。
 */
const hours = Array.from({ length: 24 }, (_, index) => pad(index));
const minutes = Array.from({ length: 60 }, (_, index) => pad(index));

const displayText = computed(() => modelValue.value || '');
const selectedHour = computed(() =>
  draftValue.value ? pad(draftValue.value.hour) : '',
);
const selectedMinute = computed(() =>
  draftValue.value ? pad(draftValue.value.minute) : '',
);

function pad(value: number) {
  return String(value).padStart(2, '0');
}

/** 字符串 <-> reka TimeValue：字符串侧统一由 dayjs 按 format 解析/格式化 */
function parseValue(text: string | undefined): TimeValue | null {
  if (!text) return null;
  const parsed = dayjs(text, props.format, true);
  if (!parsed.isValid()) return null;
  // pnpm 下 reka 内部与根节点的 @internationalized/date 被 TS 视为两个带 #private 的类，
  // 运行时是同一份实现，这里做局部断言
  return parseTime(
    `${pad(parsed.hour())}:${pad(parsed.minute())}:${pad(parsed.second())}`,
  ) as unknown as TimeValue;
}

function formatValue(value: TimeValue | null): string {
  if (!value) return '';
  return dayjs()
    .hour(value.hour)
    .minute(value.minute)
    .second(value.second)
    .millisecond(0)
    .format(props.format);
}

function commit(value: TimeValue | null) {
  const text = formatValue(value);
  modelValue.value = text;
  emit('change', text);
  open.value = false;
}

function handleOpenChange(value: boolean) {
  if (value && !props.disabled) draftValue.value = parseValue(modelValue.value);
}

function handleQuickPick(value: unknown) {
  if (typeof value !== 'string') return;
  draftValue.value = parseValue(value);
  commit(draftValue.value);
}

/** 选中小时或分钟后只更新草稿值，秒与最终回写仍交给 TimeFieldRoot / 确定按钮 */
function setTimePart(part: 'hour' | 'minute', value: unknown) {
  if (typeof value !== 'string')
    return;
  const base = draftValue.value ?? (parseTime('00:00:00') as unknown as TimeValue);
  const hour = part === 'hour' ? Number(value) : base.hour;
  const minute = part === 'minute' ? Number(value) : base.minute;
  draftValue.value = parseTime(
    `${pad(hour)}:${pad(minute)}:${pad(base.second)}`,
  ) as unknown as TimeValue;
}

function handleHourChange(value: unknown) {
  setTimePart('hour', value);
}

function handleMinuteChange(value: unknown) {
  setTimePart('minute', value);
}

function handleClear(event?: MouseEvent | KeyboardEvent) {
  event?.stopPropagation();
  commit(null);
}

watch(
  () => modelValue.value,
  (value) => {
    if (!open.value) draftValue.value = parseValue(value);
  },
);
</script>

<template>
  <div
    data-common-timepicker
    class="inline-flex w-full min-w-0 items-center align-middle"
  >
    <PopoverRoot v-model:open="open" @update:open="handleOpenChange">
      <PopoverTrigger as-child :disabled="props.disabled">
        <button
          type="button"
          data-common-timepicker-trigger
          :aria-label="props.placeholder"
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
          <Clock class="size-4 shrink-0 opacity-60" />
          <span class="min-w-0 flex-1 truncate">
            {{ displayText || props.placeholder }}
          </span>
          <span
            v-if="props.clearable && displayText && !props.disabled"
            data-common-timepicker-clear
            role="button"
            tabindex="0"
            aria-label="清除时间"
            class="shrink-0 rounded-sm p-0.5 opacity-60 hover:bg-accent hover:opacity-100"
            @click="handleClear"
            @keydown.enter.prevent="handleClear"
          >
            <X class="size-3.5" />
          </span>
          <ChevronDown class="size-4 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>

      <!-- 与其他 picker 一致走 Portal 到 body，避免被卡片 overflow / 层叠上下文裁剪 -->
      <PopoverPortal>
        <PopoverContent
          data-common-timepicker-panel
          align="start"
          :side-offset="6"
          class="z-50 max-h-[min(80vh,30rem)] w-auto min-w-64 overflow-y-auto rounded-md border bg-popover p-3 text-popover-foreground shadow-md outline-hidden"
        >
          <div data-common-timepicker-field class="flex flex-col gap-2">
            <div class="text-xs font-medium text-muted-foreground">
              选择时间
            </div>
            <TimeFieldRoot
              v-model="draftValue"
              :hour-cycle="props.hour12 ? 12 : 24"
              granularity="second"
              hide-time-zone
              :disabled="props.disabled"
              class="border-input bg-background flex items-center gap-1 rounded-md border px-2 py-1.5 text-sm tabular-nums"
            >
              <template #default="{ segments }">
                <TimeFieldInput
                  v-for="segment in segments"
                  :key="segment.part"
                  data-common-timepicker-segment
                  :part="segment.part"
                  class="rounded px-0.5 text-center outline-none focus:bg-accent data-[disabled]:opacity-50"
                >
                  {{ segment.value }}
                </TimeFieldInput>
              </template>
            </TimeFieldRoot>

            <!--
              全量时分列表：复用 reka ListboxRoot / ListboxItem 的键盘导航与 ARIA，
              24 个小时项与 60 个分钟项都在浮层内滚动可见。
            -->
            <div class="grid grid-cols-2 gap-2 pt-1">
              <div class="min-w-0">
                <div class="mb-1 text-center text-[11px] text-muted-foreground">时</div>
                <ListboxRoot
                  data-common-timepicker-hours
                  :model-value="selectedHour"
                  class="max-h-40 w-full overflow-y-auto rounded-md border border-input bg-background p-1"
                  @update:model-value="handleHourChange"
                >
                  <ListboxItem
                    v-for="hour in hours"
                    :key="hour"
                    :value="hour"
                    :text-value="hour"
                    data-common-timepicker-hour-item
                    class="data-[highlighted]:bg-accent data-[selected]:bg-primary data-[selected]:text-primary-foreground cursor-pointer rounded px-1 py-1 text-center text-xs tabular-nums outline-none"
                  >
                    {{ hour }}
                  </ListboxItem>
                </ListboxRoot>
              </div>
              <div class="min-w-0">
                <div class="mb-1 text-center text-[11px] text-muted-foreground">分</div>
                <ListboxRoot
                  data-common-timepicker-minutes
                  :model-value="selectedMinute"
                  class="max-h-40 w-full overflow-y-auto rounded-md border border-input bg-background p-1"
                  @update:model-value="handleMinuteChange"
                >
                  <ListboxItem
                    v-for="minute in minutes"
                    :key="minute"
                    :value="minute"
                    :text-value="minute"
                    data-common-timepicker-minute-item
                    class="data-[highlighted]:bg-accent data-[selected]:bg-primary data-[selected]:text-primary-foreground cursor-pointer rounded px-1 py-1 text-center text-xs tabular-nums outline-none"
                  >
                    {{ minute }}
                  </ListboxItem>
                </ListboxRoot>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1 border-t pt-2">
              <span class="mr-1 text-[11px] text-muted-foreground">常用</span>
              <ListboxRoot
                data-common-timepicker-quick
                class="flex flex-wrap gap-1"
                @update:model-value="handleQuickPick"
              >
                <ListboxItem
                  v-for="time in quickTimes"
                  :key="time"
                  :value="time"
                  data-common-timepicker-quick-item
                  class="data-[highlighted]:bg-accent cursor-pointer rounded px-2 py-1 text-center text-xs tabular-nums outline-none"
                >
                  {{ time.slice(0, 5) }}
                </ListboxItem>
              </ListboxRoot>
            </div>

            <div class="mt-1 flex items-center justify-end gap-2 border-t pt-2">
              <button
                v-if="props.clearable"
                type="button"
                data-common-timepicker-clear-button
                class="hover:bg-accent rounded px-2 py-1 text-xs"
                @click="commit(null)"
              >
                清除
              </button>
              <button
                type="button"
                data-common-timepicker-confirm
                class="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex items-center gap-1 rounded px-2 py-1 text-xs"
                @click="commit(draftValue)"
              >
                <Check class="size-3" />
                确定
              </button>
            </div>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </div>
</template>
