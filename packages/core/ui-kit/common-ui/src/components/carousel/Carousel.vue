<script setup lang="ts">
import type { CarouselEmits, CarouselItemData, CarouselProps } from './types';

import { computed } from 'vue';

import { cn } from '@antdv/shared/utils/cn';
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import {
  CarouselContent,
  CarouselIndicator,
  CarouselIndicatorGroup,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselRoot,
  CarouselViewport,
} from 'reka-ui';

defineOptions({ name: 'Carousel' });

const props = withDefaults(defineProps<CarouselProps>(), {
  autoplay: false,
  autoplayDelay: 3000,
  items: () => [],
  loop: false,
  orientation: 'horizontal',
  showArrows: true,
  showIndicators: true,
  slidesPerView: 1,
});

const emit = defineEmits<CarouselEmits>();

const normalizedItems = computed<CarouselItemData[]>(() =>
  props.items.map((item) =>
    typeof item === 'string' ? { title: item } : item,
  ),
);

/** 每一项占据的百分比宽度；reka 自己负责 scroll-snap 与拖拽 */
const itemStyle = computed(() => ({
  flex: `0 0 ${100 / Math.max(1, props.slidesPerView)}%`,
  minWidth: 0,
}));

const autoplayOptions = computed(() =>
  props.autoplay
    ? { delay: props.autoplayDelay, stopOnInteraction: false }
    : false,
);

function handleChange(index: number) {
  emit('change', index);
}
</script>

<template>
  <CarouselRoot
    data-common-carousel
    role="region"
    aria-roledescription="carousel"
    :orientation="props.orientation"
    :loop="props.loop"
    :autoplay="autoplayOptions"
    :item-count="normalizedItems.length"
    :class="cn('relative w-full min-w-0', props.orientation === 'vertical' && 'h-full')"
    @update:model-value="handleChange"
  >
    <template #default="{ snapCount }">
      <CarouselViewport
        data-common-carousel-viewport
        :class="cn('w-full min-w-0', props.orientation === 'vertical' && 'h-full')"
      >
        <CarouselContent
          data-common-carousel-content
          class="w-full min-w-0"
        >
          <!-- 默认插槽：完全自定义每页；否则按 items prop 渲染 -->
          <slot v-if="$slots.default"></slot>
          <template v-else>
            <CarouselItem
              v-for="(item, index) in normalizedItems"
              :key="index"
              data-common-carousel-item
              :style="itemStyle"
            >
              <slot name="item" :item="item" :index="index">
                <div
                  data-common-carousel-item-body
                  class="flex h-full w-full min-w-0 flex-col overflow-hidden"
                >
                  <img
                    v-if="item.image"
                    :src="item.image"
                    :alt="item.title ?? ''"
                    class="aspect-video w-full shrink-0 object-cover"
                  />
                  <div
                    v-if="item.title || item.description"
                    class="flex min-w-0 flex-col gap-1 p-3"
                  >
                    <div
                      v-if="item.title"
                      class="truncate text-sm leading-5 font-medium"
                    >
                      {{ item.title }}
                    </div>
                    <div
                      v-if="item.description"
                      class="line-clamp-2 text-xs leading-5 text-muted-foreground"
                    >
                      {{ item.description }}
                    </div>
                  </div>
                </div>
              </slot>
            </CarouselItem>
          </template>
        </CarouselContent>
      </CarouselViewport>

      <CarouselPrevious
        v-if="props.showArrows"
        data-common-carousel-previous
        aria-label="上一页"
        class="absolute top-1/2 left-2 z-10 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full border bg-background/90 shadow-sm transition-opacity data-[disabled]:pointer-events-none data-[disabled]:opacity-40"
      >
        <ChevronLeft class="size-4" />
      </CarouselPrevious>
      <CarouselNext
        v-if="props.showArrows"
        data-common-carousel-next
        aria-label="下一页"
        class="absolute top-1/2 right-2 z-10 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full border bg-background/90 shadow-sm transition-opacity data-[disabled]:pointer-events-none data-[disabled]:opacity-40"
      >
        <ChevronRight class="size-4" />
      </CarouselNext>

      <CarouselIndicatorGroup
        v-if="props.showIndicators && snapCount > 0"
        data-common-carousel-indicators
        class="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center justify-center gap-1.5"
      >
        <CarouselIndicator
          v-for="index in snapCount"
          :key="index"
          :index="index - 1"
          data-common-carousel-indicator
          class="inline-flex items-center justify-center rounded-full p-1"
        >
          <template #default="{ active }">
            <span
              :class="
                cn(
                  'block h-1.5 rounded-full transition-all',
                  active ? 'w-4 bg-primary' : 'w-1.5 bg-muted-foreground/40',
                )
              "
            />
          </template>
        </CarouselIndicator>
      </CarouselIndicatorGroup>
    </template>
  </CarouselRoot>
</template>
