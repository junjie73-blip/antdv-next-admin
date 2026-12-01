<script setup lang="ts">
import type {
  NavigationMenuItemData,
  SidebarNavGroupData,
  SidebarNavItemData,
} from '@antdv/menu-ui';

import { ref } from 'vue';

import { Card } from '@antdv/common-ui';
import {
  AppSidebar,
  NavigationMenuBar,
  SidebarMailLayout,
  SidebarShell,
} from '@antdv/menu-ui';

defineOptions({ name: 'DemoMenuSidebar' });

const sidebarGroups: SidebarNavGroupData[] = [
  {
    collapsible: true,
    defaultOpen: true,
    items: [
      {
        children: [
          { key: 'history', title: '历史记录' },
          { key: 'starred', title: '已收藏' },
        ],
        icon: 'carbon:home',
        key: 'home',
        title: '首页',
      },
      {
        badge: { text: 128, tone: 'destructive' },
        icon: 'carbon:chart-line',
        key: 'analytics',
        title: '分析面板',
      },
      { badge: { dot: true, tone: 'warning' }, icon: 'carbon:notification', key: 'notice', title: '通知' },
    ],
    key: 'main',
    label: '主菜单',
  },
  {
    items: [
      { icon: 'carbon:settings', key: 'settings', title: '设置' },
      { external: true, icon: 'carbon:book', key: 'docs', path: 'https://www.shadcn-vue.com', title: '组件文档' },
    ],
    key: 'preferences',
    label: '偏好',
  },
];

const footerItems: SidebarNavItemData[] = [
  { icon: 'carbon:user', key: 'account', title: '账户' },
  { icon: 'carbon:wallet', key: 'billing', title: '账单' },
];

const navItems: NavigationMenuItemData[] = [
  {
    children: [
      { description: '可复用组件与 Tailwind CSS', key: 'intro', path: '/docs', title: 'Introduction' },
      { description: '安装与目录结构', key: 'installation', path: '/docs/installation', title: 'Installation' },
      { description: '标题、段落与列表样式', key: 'typography', path: '/docs/typography', title: 'Typography' },
    ],
    featured: {
      description: 'Beautifully designed components built with Tailwind CSS.',
      path: '/docs',
      title: 'shadcn/vue',
    },
    key: 'home',
    panel: 'feature',
    title: 'Home',
  },
  {
    children: [
      { description: '中断当前操作的模态对话框', key: 'alert-dialog', title: 'Alert Dialog' },
      { description: '悬停预览内容', key: 'hover-card', title: 'Hover Card' },
      { description: '显示任务进度', key: 'progress', title: 'Progress' },
      { description: '视觉或语义地分隔内容', key: 'scroll-area', title: 'Scroll-area' },
    ],
    key: 'components',
    panel: 'grid',
    title: 'Components',
  },
  { key: 'docs', path: '/components', title: 'Docs' },
  {
    children: [
      { icon: 'carbon:circle-outline', key: 'backlog', title: 'Backlog' },
      { icon: 'carbon:time', key: 'todo', title: 'To Do' },
      { icon: 'carbon:checkmark', key: 'done', title: 'Done' },
    ],
    key: 'status',
    panel: 'icons',
    title: 'With Icon',
  },
];

const activeSidebarKey = ref('starred');
const lastEvent = ref('尚未触发');

function onSelect(item: SidebarNavItemData | NavigationMenuItemData) {
  lastEvent.value = `select: ${String(item.key)}`;
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h2 class="text-2xl font-bold">菜单与侧栏</h2>
      <p class="mt-2 text-sm text-muted-foreground">
        竖向侧栏基于 shadcn Sidebar / Collapsible 原子，横向菜单基于 NavigationMenu 原子；示例均可交互。
      </p>
      <p class="mt-1 text-sm text-muted-foreground" data-demo-last-event>
        {{ lastEvent }}
      </p>
    </div>

    <Card title="竖向侧栏：分组、嵌套、徽标与折叠" variant="borderless">
      <SidebarShell class="min-h-[520px]">
        <template #sidebar>
          <AppSidebar
            :active-key="activeSidebarKey"
            :brand="'Antdv Admin'"
            brand-icon="carbon:application"
            :footer-items="footerItems"
            :groups="sidebarGroups"
            @select="onSelect"
          />
        </template>
        <div class="p-6">
          <h3 class="text-lg font-semibold">主内容区</h3>
          <p class="mt-2 text-sm text-muted-foreground">
            点击左侧触发器可折叠侧栏；当前激活项为「已收藏」，祖先目录默认展开。
          </p>
        </div>
      </SidebarShell>
    </Card>

    <Card title="横向菜单：官网 NavigationMenu 五种面板" variant="borderless">
      <div class="overflow-x-auto py-2">
        <NavigationMenuBar :items="navItems" :viewport="false" @select="onSelect" />
      </div>
    </Card>

    <Card title="双栏邮件布局" variant="borderless">
      <SidebarMailLayout
        :active-key="activeSidebarKey"
        :footer-items="footerItems"
        :groups="sidebarGroups"
        list-title="收件箱"
        class="min-h-[420px]"
        @select="onSelect"
      >
        <template #list>
          <ul class="divide-y text-sm">
            <li class="cursor-pointer px-4 py-3 hover:bg-accent">关于组件文档的那点事</li>
            <li class="cursor-pointer px-4 py-3 hover:bg-accent">周报：侧栏交互复核</li>
            <li class="cursor-pointer px-4 py-3 hover:bg-accent">下周的发布清单</li>
          </ul>
        </template>
        <template #detail>
          <div class="p-6">
            <h3 class="text-lg font-semibold">关于组件文档的那点事</h3>
            <p class="mt-2 text-sm text-muted-foreground">
              窄屏下列表与详情纵向堆叠，侧栏由 SidebarProvider 自动切换为抽屉。
            </p>
          </div>
        </template>
      </SidebarMailLayout>
    </Card>
  </div>
</template>
