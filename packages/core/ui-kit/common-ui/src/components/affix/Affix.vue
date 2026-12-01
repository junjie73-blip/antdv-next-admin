<script setup lang="ts">
import type { AffixEmits, AffixProps } from './types';

import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue';

import { cn } from '@antdv/shared/utils/cn';
import {
  unrefElement,
  useEventListener,
  useScroll,
  useWindowSize,
} from '@vueuse/core';
import { Primitive } from 'reka-ui';

defineOptions({ name: 'Affix' });

const props = withDefaults(defineProps<AffixProps>(), {
  offset: 0,
  position: 'fixed',
  target: undefined,
  zIndex: 100,
});

const emit = defineEmits<AffixEmits>();

const rootRef = ref<HTMLElement>();
const affixed = ref(false);
/** 未固钉时元素在滚动容器坐标系里的原始文档位置 */
const originTop = ref(0);
const placeholderHeight = ref(0);
const fixedLeft = ref(0);
const fixedWidth = ref(0);

const scrollContainer = shallowRef<
  HTMLElement | SVGElement | Window | Document | null
>(null);

const { y: scrollY } = useScroll(scrollContainer);
const { width: viewportWidth, height: viewportHeight } = useWindowSize();

function resolveTarget(): HTMLElement | SVGElement | Window {
  if (typeof window === 'undefined') return window;
  if (typeof props.target === 'string') {
    const el = document.querySelector(props.target);
    return el instanceof HTMLElement || el instanceof SVGElement ? el : window;
  }
  return (props.target as HTMLElement | SVGElement | undefined) ?? window;
}

function containerTop(container: typeof scrollContainer.value) {
  if (
    container &&
    (container instanceof HTMLElement || container instanceof SVGElement)
  ) {
    return container.getBoundingClientRect().top;
  }
  return 0;
}

/** 记录原始几何信息；固钉中不能重测，否则根节点已被 fixed 导致位置漂移 */
function measure() {
  const el = unrefElement(rootRef) as HTMLElement | undefined;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  originTop.value = rect.top - containerTop(scrollContainer.value) + scrollY.value;
  placeholderHeight.value = el.offsetHeight;
  fixedLeft.value = rect.left;
  fixedWidth.value = rect.width;
}

function updateAffix() {
  const el = unrefElement(rootRef) as HTMLElement | undefined;
  if (!el) return;

  const currentScroll = scrollY.value;
  if (!affixed.value) measure();

  const shouldFix = currentScroll > originTop.value - props.offset;
  if (shouldFix === affixed.value) return;

  affixed.value = shouldFix;
  emit('change', shouldFix);
  if (!shouldFix) void nextTick(measure);
}

function handleViewportChange() {
  if (affixed.value) {
    // 固钉中根节点只是占位盒：从它读取横向几何，保持 fixed 层与占位盒对齐
    const rect = (unrefElement(rootRef) as HTMLElement | undefined)?.getBoundingClientRect();
    if (rect) {
      fixedLeft.value = rect.left;
      fixedWidth.value = rect.width;
    }
    return;
  }
  measure();
  updateAffix();
}

const rootStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {
    top: `${props.offset}px`,
    zIndex: String(props.zIndex),
  };
  if (props.position === 'sticky') {
    style.position = 'sticky';
  } else {
    style.position = 'relative';
    if (affixed.value) style.height = `${placeholderHeight.value}px`;
  }
  return style;
});

const innerStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {};
  if (props.position === 'sticky' || !affixed.value) return style;
  style.position = 'fixed';
  style.top = `${props.offset}px`;
  style.left = `${fixedLeft.value}px`;
  style.width = `${fixedWidth.value}px`;
  style.zIndex = String(props.zIndex);
  return style;
});

onMounted(() => {
  scrollContainer.value = resolveTarget();
  measure();
  updateAffix();
});

watch(
  () => props.target,
  () => {
    scrollContainer.value = resolveTarget();
    void nextTick(() => {
      measure();
      updateAffix();
    });
  },
);

watch(scrollY, updateAffix);
watch(() => props.offset, updateAffix);
// vueuse 的监听器在组件卸载时自动清理
watch([viewportWidth, viewportHeight], handleViewportChange);
useEventListener(window, 'scroll', updateAffix, {
  capture: true,
  passive: true,
});
</script>

<template>
  <Primitive
    ref="rootRef"
    as="div"
    data-common-affix
    :data-affixed="String(affixed)"
    :style="rootStyle"
    :class="cn('block w-full min-w-0')"
  >
    <div
      data-common-affix-inner
      :style="innerStyle"
      class="w-full min-w-0"
    >
      <slot></slot>
    </div>
  </Primitive>
</template>
