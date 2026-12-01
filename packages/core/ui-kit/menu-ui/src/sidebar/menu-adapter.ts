import type { MenuBadge, MenuConfig, MenuKey } from '@antdv/types';

import { toMenuNodes } from '../menu-tree';
import type {
  SidebarNavBadgeData,
  SidebarNavBadgeTone,
  SidebarNavGroupData,
  SidebarNavItemData,
  ToSidebarNavGroupsOptions,
} from './types';

const BADGE_TONES: Record<string, SidebarNavBadgeTone> = {
  default: 'default',
  error: 'destructive',
  processing: 'info',
  success: 'success',
  warning: 'warning',
};

function toSidebarBadge(badge?: MenuBadge): SidebarNavBadgeData | undefined {
  if (!badge) return undefined;
  return {
    dot: badge.dot,
    overflowCount: badge.overflowCount,
    text: badge.text,
    tone: badge.status ? BADGE_TONES[badge.status] ?? 'default' : 'default',
  };
}

function toSidebarItem(node: ReturnType<typeof toMenuNodes>[number]): SidebarNavItemData {
  return {
    badge: toSidebarBadge(node.badge),
    children: node.children.map(toSidebarItem),
    disabled: node.disabled,
    external: Boolean(node.external),
    icon: node.icon,
    key: node.key,
    path: node.path,
    title: node.title,
  };
}

/**
 * 把后端下发的 `MenuConfig[]` 归一成官网 Sidebar 的数据形态。
 *
 * 只做数据变换：不注入状态、不写路由。分组策略可切：
 * - 默认：所有可见一级项进同一分组（官网 "简单分组侧栏"）；
 * - `groupByTopLevel`：每个带子节点的一级项自成可折叠分组（官网 "Collapsible 分组"）。
 *
 * `hidden` 过滤与外链判定复用 `toMenuNodes`，不在这一层重新实现。
 */
export function toSidebarNavGroups(
  menus: MenuConfig[],
  options: ToSidebarNavGroupsOptions = {},
): SidebarNavGroupData[] {
  const { groupByTopLevel = false, groupLabel } = options;
  const roots = toMenuNodes(menus);

  if (!groupByTopLevel) {
    return [
      {
        key: '__menu_ui_default__' as MenuKey,
        label: groupLabel,
        items: roots.map(toSidebarItem),
      },
    ];
  }

  return roots.map((node) => ({
    collapsible: node.children.length > 0,
    defaultOpen: true,
    items: node.children.length > 0 ? node.children.map(toSidebarItem) : [toSidebarItem(node)],
    key: node.key,
    label: node.title,
  }));
}
