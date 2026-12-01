/** 轮播项的默认数据结构；也可通过 `item` 插槽完全自定义渲染 */
export interface CarouselItemData {
  description?: string;
  image?: string;
  title?: string;
  [key: string]: any;
}

export interface CarouselProps {
  /** 自动播放时每页停留的毫秒数 */
  autoplayDelay?: number;
  autoplay?: boolean;
  /** 每项为 { title?, description?, image? } 或字符串；也可改用默认插槽自定义每页 */
  items?: (CarouselItemData | string)[];
  /** reka 内部用原生 scroll-snap 实现循环 */
  loop?: boolean;
  orientation?: 'horizontal' | 'vertical';
  showArrows?: boolean;
  showIndicators?: boolean;
  /** 每屏展示的项数，每一项会被设置为 100% / slidesPerView 宽 */
  slidesPerView?: number;
}

export type CarouselEmits = {
  /** 当前页（snap）发生变化 */
  change: [index: number];
};
