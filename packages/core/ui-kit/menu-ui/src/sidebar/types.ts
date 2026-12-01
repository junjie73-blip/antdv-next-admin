import type { MenuKey } from '@antdv/types';

/** 徽标语气：与 shadcn 语义色一致，default 走 sidebar 前景色 */
export type SidebarNavBadgeTone =
  | 'default'
  | 'destructive'
  | 'info'
  | 'success'
  | 'warning';

export interface SidebarNavBadgeData {
  /** 只画一个状态点，不画数字 */
  dot?: boolean;
  /** 数字超过该值时显示 `n+`；文案徽标不折叠 */
  overflowCount?: number;
  text?: string | number;
  tone?: SidebarNavBadgeTone;
}

/**
 * 官网 Sidebar 菜单项的数据形态。
 *
 * 刻意不绑 vue-router / pinia：`path` 只作为外链 href 与调用方的导航依据，
 * 站内点击一律上抛 `select`，由宿主决定跳转。这样 menu-ui 仍可在任意页面、
 * 任意路由方案里复用（与 BasicMenu 的受控口径一致）。
 */
export interface SidebarNavItemData {
  /** 无 activeKey 时的兜底激活标记；传入 activeKey 后以 activeKey 为准 */
  active?: boolean;
  badge?: SidebarNavBadgeData | string | number;
  children?: SidebarNavItemData[];
  /** 受控 openKeys 缺省时，首次渲染即展开的目录 */
  defaultOpen?: boolean;
  disabled?: boolean;
  /** 外链渲染为 `<a>`，点击交给浏览器，不上抛 select */
  external?: boolean;
  /** iconify 名，沿用项目内的 carbon 图标口径 */
  icon?: string;
  key: MenuKey;
  path?: string;
  title: string;
}

export interface SidebarNavGroupData {
  /** 分组标题带 CollapsibleTrigger，箭头旋转与官网一致 */
  collapsible?: boolean;
  /** 可折叠分组的初始状态 */
  defaultOpen?: boolean;
  items: SidebarNavItemData[];
  key: MenuKey;
  label?: string;
}

export interface ToSidebarNavGroupsOptions {
  /**
   * 默认把所有一级菜单收进一个分组（即官网 "简单分组侧栏"）。
   * 打开后每个带子节点的一级菜单各自成为一个可折叠分组。
   */
  groupByTopLevel?: boolean;
  /** 默认分组的标题；不传则不渲染标题 */
  groupLabel?: string;
}
