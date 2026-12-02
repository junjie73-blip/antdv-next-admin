<script setup lang="ts">
import type { MenuNode } from '../types';
import type { MenuVariant } from '../useMenuStyle';

import { computed } from 'vue';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@antdv/shadcn-ui';
import { cn } from '@antdv/shared/utils/cn';

import { useMenuContext } from '../context';
import MenuList from './MenuList.vue';
import MenuRow from './MenuRow.vue';
import { MenuItemShell } from './structure';

defineOptions({ name: 'MenuItem' });

const props = defineProps<{
  /** 浮层里的缩进基准：面板内第一级不再叠加外层深度 */
  baseDepth?: number;
  node: MenuNode;
  variant: MenuVariant;
}>();

const context = useMenuContext();

const hasChildren = computed(() => props.node.children.length > 0);
const expanded = computed(() => context.openKeys.value.has(props.node.key));

/**
 * 子菜单是"就地展开"还是"浮层"：
 * - 横向栏、浮层面板里：只能浮层（没有"就地"可言）
 * - 侧栏折叠态：整列只剩图标，就地展开会把这一列撑爆，也走浮层
 * - 侧栏展开态：就地展开，展开与否由受控 `openKeys` 决定
 *
 * 禁用项不挂浮层：reka 的 trigger 是 button，带着 `disabled` 时 hover 事件
 * 仍然会冒泡，会出现"灰着的菜单划过弹出子项"。
 */
const flyout = computed(
  () =>
    hasChildren.value &&
    !props.node.disabled &&
    (props.variant !== 'inline' || context.collapsed.value),
);

/** Accordion 的开合结果仍然是受控数据：只上抛，不在这里记状态 */
function onAccordionChange(value: string | string[] | undefined) {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  const shouldOpen = values.includes(String(props.node.key));
  if (shouldOpen !== expanded.value) context.toggle(props.node);
}
</script>

<template>
  <MenuItemShell>
    <HoverCard v-if="flyout" :close-delay="150" :open-delay="60">
      <HoverCardTrigger as-child>
        <MenuRow :base-depth="baseDepth" :node="node" :variant="variant" />
      </HoverCardTrigger>

      <!--
        面板尺寸交给内容（`w-max`）：菜单标题长短不一，定宽会把"组件示例"
        这种短标题也撑成 256px，浮层看起来像一块空板。

        只有顶栏的第一层 portal 到 body；浮层里的子层必须留在父面板 DOM 内。
        否则指针从二级面板移到三级面板时，父 HoverCard 会认为指针离开了内容区，
        150ms 后把整条菜单链收掉——正是"移到最后一级菜单就关闭"的根因。
      -->
      <HoverCardContent
        align="start"
        :class="cn(context.style.panelClass(), 'w-max min-w-[160px] p-1')"
        :portal="variant === 'bar'"
        :side="variant === 'bar' ? 'bottom' : 'right'"
        :side-offset="variant === 'bar' ? 2 : -8"
      >
        <MenuList
          :base-depth="node.depth"
          :nodes="node.children"
          variant="popup"
        />
      </HoverCardContent>
    </HoverCard>

    <template v-else>
      <!--
        就地展开的子树交给 shadcn Accordion：整行作为 Trigger（as-child），
        开合仍由 openKeys 单向受控，点目录只上抛展开状态、不导航。
      -->
      <Accordion
        v-if="hasChildren"
        as-child
        type="multiple"
        :model-value="expanded ? [String(node.key)] : []"
        data-menu-submenu-wrap
        @update:model-value="onAccordionChange"
      >
        <AccordionItem as-child :value="String(node.key)" class="border-0">
          <!--
            shadcn AccordionTrigger 默认 `items-start justify-between gap-4 py-4`
            是给"标题+箭头"的普通折叠面板用的；这里整行就是 MenuRow，
            默认值会在 as-child 合并时盖掉 MenuRow 的 `items-center gap-2`，
            导致图标/文字/箭头整体偏上。显式覆盖后再交给 cn 做冲突消解。
          -->
          <AccordionTrigger
            as-child
            class="flex flex-1 items-center justify-start gap-2 rounded-lg p-0 text-left text-sm font-normal transition-colors hover:no-underline focus-visible:ring-ring/60 focus-visible:ring-2"
          >
            <template #icon></template>
            <MenuRow
              :base-depth="baseDepth"
              :node="node"
              :toggle-on-click="false"
              variant="inline"
            />
          </AccordionTrigger>
          <AccordionContent
            class="overflow-hidden"
            data-menu-submenu
            role="group"
          >
            <MenuList
              :base-depth="node.depth"
              :nodes="node.children"
              variant="inline"
            />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
      <MenuRow v-else :base-depth="baseDepth" :node="node" :variant="variant" />
    </template>
  </MenuItemShell>
</template>
