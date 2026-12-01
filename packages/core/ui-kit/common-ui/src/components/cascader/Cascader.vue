<script setup lang="ts">
import type {
  CascaderEmits,
  CascaderKey,
  CascaderOption,
  CascaderProps,
  CascaderSearchResult,
} from './types';

import { computed, ref, watch } from 'vue';

import { Input } from '@antdv/shadcn-ui';
import { cn } from '@antdv/shared/utils/cn';
import { Check, ChevronDown, ChevronRight, X } from '@lucide/vue';
import {
  ListboxContent,
  ListboxItem,
  ListboxRoot,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
} from 'reka-ui';

import { useGlobalConfig } from '../config-provider';

defineOptions({ name: 'Cascader' });

const props = withDefaults(defineProps<CascaderProps>(), {
  changeOnSelect: false,
  class: undefined,
  clearable: true,
  disabled: false,
  modelValue: undefined,
  options: () => [],
  placeholder: '请选择',
  separator: ' / ',
  showSearch: false,
});

const emit = defineEmits<CascaderEmits>();
const globalConfig = useGlobalConfig();

const open = ref(false);
const search = ref('');
/** 当前展开到右几级：每选中非叶子就往右追加一列 */
const activePath = ref<CascaderKey[]>([]);

/** 非受控兜底 */
const innerValue = ref<CascaderKey[] | undefined>(props.modelValue);
watch(
  () => props.modelValue,
  (value) => {
    innerValue.value = value;
  },
);
const currentValue = computed(() =>
  props.modelValue !== undefined ? props.modelValue : innerValue.value,
);
const currentPath = computed<CascaderKey[]>(() =>
  Array.isArray(currentValue.value) ? currentValue.value : [],
);

function commit(path: CascaderKey[]) {
  const next = [...path];
  innerValue.value = next;
  emit('update:modelValue', next);
  emit('change', next);
  activePath.value = next;
  search.value = '';
  open.value = false;
}

/** 每一列的可选项：沿 activePath 逐层下钻 */
const columns = computed<CascaderOption[][]>(() => {
  const result: CascaderOption[][] = [props.options];
  let list = props.options;
  for (const key of activePath.value) {
    const next = list.find((opt) => String(opt.value) === String(key));
    if (!next?.children?.length) break;
    result.push(next.children);
    list = next.children;
  }
  return result;
});

function labelsOf(path: CascaderKey[]): string[] {
  const labels: string[] = [];
  let list = props.options;
  for (const key of path) {
    const found = list.find((opt) => String(opt.value) === String(key));
    if (!found) break;
    labels.push(found.label);
    list = found.children ?? [];
  }
  return labels;
}
const displayText = computed(() =>
  labelsOf(currentPath.value).join(props.separator),
);

const leafPaths = computed<CascaderSearchResult[]>(() => {
  const out: CascaderSearchResult[] = [];
  function walk(
    list: CascaderOption[],
    path: CascaderKey[],
    labels: string[],
  ) {
    for (const opt of list) {
      const nextPath = [...path, opt.value];
      const nextLabels = [...labels, opt.label];
      if (opt.children?.length) walk(opt.children, nextPath, nextLabels);
      else out.push({ labels: nextLabels, path: nextPath });
    }
  }
  walk(props.options, [], []);
  return out;
});

const searchResults = computed(() => {
  const kw = search.value.trim().toLowerCase();
  if (!kw) return [];
  return leafPaths.value.filter((result) =>
    result.labels.some((label) => label.toLowerCase().includes(kw)),
  );
});

function onPick(option: CascaderOption, colIndex: number) {
  if (props.disabled || option.disabled) return;
  const nextPath = [...activePath.value.slice(0, colIndex), option.value];
  activePath.value = nextPath;
  if (!option.children?.length || props.changeOnSelect) commit(nextPath);
}

function clear(e: MouseEvent) {
  e.stopPropagation();
  const next: CascaderKey[] = [];
  innerValue.value = next;
  emit('update:modelValue', next);
  emit('change', next);
  activePath.value = [];
  search.value = '';
}

function onSearch(value: string | number) {
  search.value = String(value);
}

function onOpenChange(value: boolean) {
  // 触发器是 div，reka 的 disabled 无法落到原生元素上，这里补守卫
  if (props.disabled && value) return;
  open.value = value;
  if (value) {
    activePath.value = [...currentPath.value];
    search.value = '';
  }
}

/** 触发器是 div（内部要嵌清除按钮），补上 Enter / Space 打开面板 */
function onTriggerKeydown(e: KeyboardEvent) {
  if (props.disabled || e.target !== e.currentTarget) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    open.value = !open.value;
  }
}
</script>

<template>
  <div data-common-cascader class="relative w-full min-w-0">
    <PopoverRoot :open="open" @update:open="onOpenChange">
    <PopoverTrigger as-child :disabled="props.disabled">
      <div
        role="combobox"
        aria-label="级联选择"
        :aria-expanded="open"
        :tabindex="props.disabled ? -1 : 0"
        data-common-cascader-trigger
        @keydown="onTriggerKeydown"
        :class="
          cn(
            'flex min-h-9 w-full min-w-0 items-center gap-1 rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
            props.disabled
              ? 'cursor-not-allowed opacity-50'
              : 'cursor-pointer hover:border-ring/60',
            props.class,
          )
        "
      >
        <span
          v-if="displayText"
          data-common-cascader-value
          class="min-w-0 flex-1 truncate"
        >
          {{ displayText }}
        </span>
        <span
          v-else
          data-common-cascader-placeholder
          class="min-w-0 flex-1 truncate text-muted-foreground"
        >
          {{ props.placeholder }}
        </span>

        <button
          v-if="props.clearable && currentPath.length && !props.disabled"
          type="button"
          aria-label="清除选择"
          data-common-cascader-clear
          class="flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          @click="clear"
        >
          <X class="size-3.5" />
        </button>
        <ChevronDown class="size-4 shrink-0 opacity-50" />
      </div>
    </PopoverTrigger>

    <PopoverPortal>
      <PopoverContent
        align="start"
        :side-offset="4"
        data-common-cascader-panel
        class="z-50 max-w-[90vw] min-w-48 rounded-md border bg-popover p-0 text-popover-foreground shadow-md outline-hidden"
      >
        <div v-if="props.showSearch" class="border-b p-2">
          <Input
            :model-value="search"
            data-common-cascader-search
            class="h-8"
            placeholder="搜索"
            aria-label="搜索选项"
            @update:model-value="onSearch"
          />
        </div>

        <div
          v-if="props.showSearch && search.trim()"
          data-common-cascader-search-results
          class="max-h-60 overflow-y-auto p-1"
        >
          <ListboxRoot
            :model-value="undefined"
            :disabled="props.disabled"
            aria-label="搜索结果"
          >
            <ListboxContent>
              <ListboxItem
                v-for="result in searchResults"
                :key="result.path.join('/')"
                :value="result.path.join('/')"
                :disabled="props.disabled"
                data-common-cascader-search-item
                :class="
                  cn(
                    'flex cursor-pointer items-center rounded-sm px-2 py-1.5 text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground',
                  )
                "
                @click="commit(result.path)"
              >
                <span class="min-w-0 flex-1 truncate">
                  {{ result.labels.join(props.separator) }}
                </span>
              </ListboxItem>
            </ListboxContent>
          </ListboxRoot>
          <div
            v-if="!searchResults.length"
            data-common-cascader-empty
            class="py-6 text-center text-xs text-muted-foreground"
          >
            {{ globalConfig.emptyText }}
          </div>
        </div>

        <div
          v-else
          data-common-cascader-columns
          class="flex max-h-60 divide-x overflow-x-auto"
        >
          <ListboxRoot
            v-for="(col, colIndex) in columns"
            :key="colIndex"
            data-common-cascader-column
            :model-value="
              activePath[colIndex] !== undefined
                ? String(activePath[colIndex])
                : undefined
            "
            :disabled="props.disabled"
            :aria-label="`第 ${colIndex + 1} 级`"
            class="min-w-32 flex-1 overflow-y-auto p-1 text-sm"
          >
            <ListboxContent>
              <ListboxItem
                v-for="opt in col"
                :key="String(opt.value)"
                :value="String(opt.value)"
                :disabled="props.disabled || opt.disabled"
                data-common-cascader-item
                :data-value="String(opt.value)"
                :class="
                  cn(
                    'flex cursor-pointer items-center gap-1 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground',
                    String(activePath[colIndex]) === String(opt.value)
                      ? 'bg-accent text-accent-foreground'
                      : '',
                  )
                "
                @click="onPick(opt, colIndex)"
              >
                <span class="min-w-0 flex-1 truncate">{{ opt.label }}</span>
                <Check
                  v-if="String(activePath[colIndex]) === String(opt.value)"
                  class="size-3.5 shrink-0 text-primary"
                />
                <ChevronRight
                  v-else-if="opt.children?.length"
                  class="size-3.5 shrink-0 text-muted-foreground"
                />
              </ListboxItem>
            </ListboxContent>
          </ListboxRoot>

          <div
            v-if="!columns[0]?.length"
            data-common-cascader-empty
            class="w-full py-6 text-center text-xs text-muted-foreground"
          >
            {{ globalConfig.emptyText }}
          </div>
        </div>
      </PopoverContent>
    </PopoverPortal>
    </PopoverRoot>
  </div>
</template>
