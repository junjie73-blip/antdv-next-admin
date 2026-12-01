/**
 * BasicMenu 的结构层：所有原生标签都在这里收口。
 *
 * 约定：业务组件（BasicMenu / MenuList / MenuItem / MenuRow / MenuLabel / MenuBadge）
 * 的模板只允许出现组件标签，不允许再出现 nav / div / ul / li / button / a / span。
 * 每个封装组件都基于 `MenuPrimitive`（reka-ui Primitive 的 as 多态），
 * 未声明属性原样透传，DOM 结构与交互契约保持不变。
 */
export { default as MenuEdge } from './MenuEdge.vue';
export { default as MenuGroup } from './MenuGroup.vue';
export { default as MenuItemShell } from './MenuItemShell.vue';
export { default as MenuPrimitive } from './MenuPrimitive.vue';
export { default as MenuRoot } from './MenuRoot.vue';
export { default as MenuRowAction } from './MenuRowAction.vue';
export { default as MenuScrollAction } from './MenuScrollAction.vue';
export { default as MenuText } from './MenuText.vue';
export { default as MenuViewport } from './MenuViewport.vue';
