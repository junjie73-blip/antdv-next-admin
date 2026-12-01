import type { MenuKey } from '@antdv/types';

/** 官网横向菜单示例中的五种面板排布 */
export type NavigationMenuPanelLayout =
  | 'feature'
  | 'grid'
  | 'icons'
  | 'list'
  | 'simple';

export interface NavigationMenuFeatureData {
  description?: string;
  path?: string;
  title: string;
}

/** 横向菜单项：目录用 children 打开面板，叶子直接渲染链接 */
export interface NavigationMenuItemData {
  active?: boolean;
  /** 顶部或面板内的小徽标文本，不做数字溢出折叠 */
  badge?: string | number;
  children?: NavigationMenuItemData[];
  description?: string;
  disabled?: boolean;
  external?: boolean;
  /** 仅当 panel 为 feature 时生效 */
  featured?: NavigationMenuFeatureData;
  icon?: string;
  key: MenuKey;
  panel?: NavigationMenuPanelLayout;
  path?: string;
  title: string;
}
