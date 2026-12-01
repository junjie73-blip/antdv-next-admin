<script setup lang="ts">
import type { PrimitiveProps } from 'reka-ui';

import { Primitive } from 'reka-ui';

/**
 * menu-ui 结构层的唯一底座。
 *
 * 复用 reka-ui `Primitive` 的 `as` / `asChild` 多态渲染（与 @antdv/shadcn-ui 的
 * Button、Badge、BreadcrumbLink 以及 common-ui 的 Affix 同源），把「渲染成哪个标签」
 * 收敛成一个 prop：业务模板里不再出现 `<nav>` / `<div>` / `<ul>` / `<li>` /
 * `<button>` / `<span>` 等原生标签，只出现语义化封装组件。
 *
 * 未声明为 prop 的一切（class、style、data-*、aria-*、on* 事件监听、onClickCapture
 * 这类带修饰符的监听器）都走 Vue 的自动属性透传落到根上的 Primitive，Primitive 再
 * 原样铺给真实元素 —— DOM 钩子与交互一个都不丢，这也是视觉/行为零偏差的关键。
 */
defineOptions({ name: 'MenuPrimitive' });

const props = withDefaults(defineProps<PrimitiveProps>(), {
  as: 'div',
  asChild: false,
});
</script>

<template>
  <Primitive :as="props.as" :as-child="props.asChild">
    <slot></slot>
  </Primitive>
</template>
