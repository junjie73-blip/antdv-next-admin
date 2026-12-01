export interface AffixProps {
  /** 固钉后距滚动容器顶部的像素距离 */
  offset?: number;
  /** 'fixed' 用 JS 切换 fixed 定位；'sticky' 用 CSS sticky 简化模式 */
  position?: 'fixed' | 'sticky';
  /** 滚动容器选择器或元素，默认 window */
  target?: string | Element;
  zIndex?: number;
}

export type AffixEmits = {
  /** 固钉状态变化 */
  change: [affixed: boolean];
};
