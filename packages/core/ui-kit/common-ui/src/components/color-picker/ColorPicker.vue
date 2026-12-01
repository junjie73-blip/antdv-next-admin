<script setup lang="ts">
import type { AcceptableValue, Color } from 'reka-ui';

import type { ColorPickerEmits, ColorPickerProps } from './types';

import { computed, ref, watch } from 'vue';

import { cn } from '@antdv/shared/utils/cn';
import { ChevronDown } from '@lucide/vue';
import {
  ColorAreaArea,
  ColorAreaRoot,
  ColorAreaThumb,
  ColorFieldInput,
  ColorFieldRoot,
  ColorSliderRoot,
  ColorSliderThumb,
  ColorSliderTrack,
  ColorSwatch,
  ColorSwatchPickerItem,
  ColorSwatchPickerItemSwatch,
  ColorSwatchPickerRoot,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  colorToHex,
  colorToString,
  getSliderBackgroundStyle,
  normalizeColor,
} from 'reka-ui';

import { useGlobalConfig } from '../config-provider';

defineOptions({ name: 'ColorPicker' });

/**
 * 复用 reka-ui 原生原子（未改核心行为，只做业务值格式包装）：
 * - `PopoverRoot/Trigger/Portal/Content`：浮层与键盘导航；
 * - `ColorAreaRoot/Area/Thumb`：2D 饱和度 / 明度选择；
 * - `ColorSliderRoot/Track/Thumb`：色相与透明度滑块；
 * - `ColorFieldRoot/Input`：十六进制与 HSL 通道输入；
 * - `ColorSwatch`：触发器与面板头部的色块。
 * 这里只负责把外部 string 值转成 reka 的 `Color`，并按 `format` 回写。
 */

const props = withDefaults(defineProps<ColorPickerProps>(), {
  modelValue: undefined,
  disabled: false,
  defaultValue: '#000000',
  showAlpha: true,
  presets: () => [],
  format: 'hex',
  placeholder: undefined,
});

const emit = defineEmits<ColorPickerEmits>();
const globalConfig = useGlobalConfig();

const open = ref(false);
/** 非受控兜底：未传 modelValue 时也要让面板里的操作立刻反映到触发器上 */
const innerValue = ref<string | undefined>(props.modelValue);

watch(
  () => props.modelValue,
  (value) => {
    innerValue.value = value;
  },
);

const currentValue = computed(() => innerValue.value ?? props.defaultValue);

/** 内部统一以 reka-ui 的 Color 对象为口径，对外再按 format 转成字符串 */
const currentColor = computed<Color>(() => {
  try {
    return normalizeColor(currentValue.value);
  }
  catch {
    // 外部传入了无法解析的颜色：退回默认值，避免 reka 原子拿到脏值抛错
    try {
      return normalizeColor(props.defaultValue);
    }
    catch {
      return normalizeColor('#000000');
    }
  }
});
/** reka 颜色原子接受十六进制字符串，三个原子共享同一个值即可互相同步 */
const internalHex = computed(() => colorToHex(currentColor.value));
const displayValue = computed(() => colorToString(currentColor.value, props.format));
const inputPlaceholder = computed(() => props.placeholder ?? globalConfig.placeholder);

/** 官网 ColorPicker 示例使用的 HSL 通道，透传给 reka ColorFieldRoot */
const hslChannels = [
  { label: '色相', value: 'hue' },
  { label: '饱和度', value: 'saturation' },
  { label: '明度', value: 'lightness' },
] as const;

const hueTrackStyle = computed(() =>
  getSliderBackgroundStyle(currentColor.value, 'hue', 'hsl'),
);
const alphaTrackStyle = computed(() =>
  getSliderBackgroundStyle(currentColor.value, 'alpha', 'hsl'),
);

function commit(color: string) {
  if (color === innerValue.value)
    return;
  innerValue.value = color;
  emit('update:modelValue', color);
  emit('change', color);
}

/** reka 的颜色原子 update:modelValue 可能给字符串或 Color 对象，统一收口 */
function handleColorChange(value: string | Color) {
  if (props.disabled)
    return;
  let color: Color;
  try {
    color = typeof value === 'string' ? normalizeColor(value) : value;
  }
  catch {
    // 输入框正在键入的中间态（如 `#ff`）不可解析，忽略即可
    return;
  }
  // 用十六进制比较，避免 format 为 rgb/hsl 时同一颜色被反复 emit
  if (colorToHex(color) === internalHex.value)
    return;
  commit(colorToString(color, props.format));
}

function handlePresetSelect(value: AcceptableValue) {
  handleColorChange(String(value));
}
</script>

<template>
  <div
    data-common-colorpicker
    :class="cn('w-full min-w-0', props.disabled && 'opacity-60')"
  >
    <PopoverRoot v-model:open="open">
      <PopoverTrigger as-child :disabled="props.disabled">
        <button
          type="button"
          data-common-colorpicker-trigger
          aria-label="选择颜色"
          :disabled="props.disabled"
          :class="
            cn(
              'flex w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background px-2.5 py-1.5 text-sm shadow-xs outline-none',
              'hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring',
              props.disabled && 'cursor-not-allowed',
            )
          "
        >
          <!-- 原生 ColorSwatch：直接消费 reka 写入的 --reka-color-swatch-color -->
          <ColorSwatch
            data-common-colorpicker-swatch
            :color="internalHex"
            class="size-4 shrink-0 rounded-sm border border-black/10 shadow-inner"
            :style="{ backgroundColor: 'var(--reka-color-swatch-color)' }"
          />
          <span class="min-w-0 flex-1 truncate text-left tabular-nums">
            {{ displayValue }}
          </span>
          <ChevronDown class="size-3.5 shrink-0 opacity-50" aria-hidden="true" />
        </button>
      </PopoverTrigger>

      <PopoverPortal>
        <PopoverContent
          data-common-colorpicker-panel
          align="start"
          :side-offset="8"
          class="z-50 max-h-[min(80vh,28rem)] w-72 space-y-3 overflow-y-auto rounded-md border bg-popover p-3 text-popover-foreground shadow-md outline-hidden"
        >
          <!-- 面板头部沿用官网示例：原生 ColorSwatch + 当前色值 -->
          <div class="flex items-center gap-2 border-b pb-2">
            <ColorSwatch
              data-common-colorpicker-header-swatch
              :color="internalHex"
              class="size-7 rounded-md border border-black/10"
              :style="{ backgroundColor: 'var(--reka-color-swatch-color)' }"
            />
            <div class="min-w-0 flex-1">
              <div class="text-xs font-medium text-muted-foreground">Color</div>
              <code class="block truncate text-xs tabular-nums">{{ displayValue }}</code>
            </div>
          </div>

          <ColorAreaRoot
            data-common-colorpicker-area-root
            :model-value="internalHex"
            :disabled="props.disabled"
            color-space="hsl"
            x-channel="saturation"
            y-channel="lightness"
            @update:model-value="handleColorChange"
          >
            <template #default="{ style }">
              <ColorAreaArea
                data-common-colorpicker-area
                :style="style"
                class="h-36 w-full rounded-md border border-black/10"
              >
                <ColorAreaThumb
                  data-common-colorpicker-area-thumb
                  class="size-4 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
                />
              </ColorAreaArea>
            </template>
          </ColorAreaRoot>

          <div class="space-y-2">
            <ColorSliderRoot
              data-common-colorpicker-hue-root
              :model-value="internalHex"
              :disabled="props.disabled"
              channel="hue"
              color-space="hsl"
              aria-label="色相"
              @update:model-value="handleColorChange"
            >
              <ColorSliderTrack
                data-common-colorpicker-hue-track
                :style="hueTrackStyle"
                class="h-3 w-full rounded-full border border-black/10"
              >
                <ColorSliderThumb
                  data-common-colorpicker-hue-thumb
                  class="size-4 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
                />
              </ColorSliderTrack>
            </ColorSliderRoot>

            <ColorSliderRoot
              v-if="props.showAlpha"
              data-common-colorpicker-alpha-root
              :model-value="internalHex"
              :disabled="props.disabled"
              channel="alpha"
              color-space="hsl"
              aria-label="透明度"
              @update:model-value="handleColorChange"
            >
              <ColorSliderTrack
                data-common-colorpicker-alpha-track
                :style="alphaTrackStyle"
                class="h-3 w-full rounded-full border border-black/10"
              >
                <ColorSliderThumb
                  data-common-colorpicker-alpha-thumb
                  class="size-4 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
                />
              </ColorSliderTrack>
            </ColorSliderRoot>
          </div>

          <ColorFieldRoot
            data-common-colorpicker-field
            :model-value="internalHex"
            :disabled="props.disabled"
            :placeholder="inputPlaceholder"
            @update:model-value="handleColorChange"
          >
            <ColorFieldInput
              data-common-colorpicker-input
              class="h-8 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </ColorFieldRoot>

          <!--
            官网示例中的 H/S/L 通道输入：复用 ColorFieldRoot 的 channel/color-space，
            由 reka 自己完成通道解析、步进与键盘交互，这里只接回统一的 Color。
          -->
          <div class="grid grid-cols-3 gap-1.5">
            <ColorFieldRoot
              v-for="channel in hslChannels"
              :key="channel.value"
              :data-common-colorpicker-channel-field="channel.value"
              :model-value="currentColor"
              :channel="channel.value"
              color-space="hsl"
              :disabled="props.disabled"
              :aria-label="channel.label"
              @update:color="handleColorChange"
            >
              <ColorFieldInput
                class="h-7 w-full min-w-0 rounded-md border border-input bg-background px-1 text-center text-xs tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring"
                :placeholder="channel.value.toUpperCase()"
              />
            </ColorFieldRoot>
          </div>

          <ColorSwatchPickerRoot
            v-if="props.presets.length"
            data-common-colorpicker-presets
            :model-value="internalHex"
            :disabled="props.disabled"
            @update:model-value="handlePresetSelect"
          >
            <div class="flex flex-wrap gap-1.5">
              <ColorSwatchPickerItem
                v-for="preset in props.presets"
                :key="preset"
                :value="preset"
                :text-value="preset"
                class="outline-none data-[highlighted]:ring-2 data-[highlighted]:ring-ring"
              >
                <ColorSwatchPickerItemSwatch
                  data-common-colorpicker-preset-swatch
                  class="size-5 rounded-sm border border-black/10"
                />
              </ColorSwatchPickerItem>
            </div>
          </ColorSwatchPickerRoot>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </div>
</template>
