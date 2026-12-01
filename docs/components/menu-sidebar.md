# 菜单与侧栏（`@antdv/menu-ui`）

`menu-ui` 现在提供两套互不冲突的菜单方案：

- **竖向侧栏**：对齐 shadcn-vue Sidebar 文档的 5 类场景（简单分组、嵌套子菜单、Collapsible 分组、NavMain + Footer、双栏邮件布局）。全部基于 `@antdv/shadcn-ui` 的 `Sidebar*` / `Collapsible*` 原子组合，不另写 DOM 与样式。
- **横向菜单**：对齐官网 NavigationMenu 示例（`Home` 特性卡、`Components` 两列网格、`Docs` 链接、`List` / `Simple` / `With Icon` 紧凑面板）。基于 `NavigationMenu*` 原子，保留 reka 的键盘导航与动效。

::: tip 与既有 BasicMenu 的关系

`BasicMenu` 是项目原有的受控侧栏/横向栏，视觉口径与布局壳保持一致，对外 API（props / emits / DOM 契约）未改动。新组件族是**扩展**，用于需要官网 Sidebar / NavigationMenu 组合能力的页面；两者可共存，按场景选用。

:::

### BasicMenu 的结构层

`BasicMenu` 的模板是纯组合式的：不再直接写 `nav` / `div` / `ul` / `li` / `button` / `a` / `span` 等原生标签，所有容器与控件都由 `components/structure/` 下的标准化封装组件承载。唯一引入 reka-ui `Primitive` 的文件是 `MenuPrimitive.vue`（与 `@antdv/shadcn-ui` 的 Button / Badge 同源），其余封装组件通过 `as` 指定语义标签；未声明的 `class`、`style`、`data-*`、`aria-*` 与事件监听（含 `@click.capture`）原样透传，因此 DOM 仍是：

`nav[data-menu-root] > ul[data-menu-tree][role=menubar] > li.menu-item > button|a[data-menu-key]`

| 封装组件 | 标签 | 职责 |
| --- | --- | --- |
| `MenuPrimitive` | `as` 指定 | 唯一底座，reka-ui `Primitive` 的 `as` / `asChild` 多态 |
| `MenuRoot` | `nav` | 根容器与 `[data-menu-root]` 快照钩子 |
| `MenuViewport` | `div` | 横向滚动视口，承载拖拽后吞 click 的捕获守卫 |
| `MenuEdge` | `div` | 左右渐隐层，`side` 决定渐变方向 |
| `MenuScrollAction` | `button` | 左右滚动箭头，文案走 `configureMenu` 注入的 `t` |
| `MenuGroup` | `ul` | 一层菜单树（`role=menubar`） |
| `MenuItemShell` | `li` | 单个菜单项外壳（`li.menu-item`） |
| `MenuRowAction` | `button` / `a` | 可点击行，外链自动切 `a` |
| `MenuText` | `span` | 图标槽 / 标题 / 徽标 / 选中竖条等行内节点 |

`MenuBarScroll` 把原先散在 `BasicMenu` 里的滚动状态、`Scrollbar` 引用、渐隐层与箭头整体收拢，`BasicMenu` 只剩 `MenuRoot` + `MenuList` / `MenuBarScroll` 的组合。所有封装组件都从包根导出，可直接复用；`MenuList` / `MenuRow` 这类消费者仍需要 `BasicMenu` 提供的菜单上下文。

## 引用

```ts
import {
  AppSidebar,
  NavigationMenuBar,
  SidebarMailLayout,
  SidebarNavBadge,
  SidebarNavFooter,
  SidebarNavGroup,
  SidebarNavItem,
  SidebarShell,
  toSidebarNavGroups,
} from '@antdv/menu-ui';
import type {
  NavigationMenuItemData,
  SidebarNavGroupData,
  SidebarNavItemData,
} from '@antdv/menu-ui';
```

所有组件都从包根导出；数据层不依赖 pinia / vue-router，站内点击统一上抛 `select`，由宿主决定跳转。

## 竖向侧栏

### 场景一：简单分组侧栏

```vue
<script setup lang="ts">
import { AppSidebar, SidebarShell } from '@antdv/menu-ui';

const groups = [
  {
    key: 'main',
    label: '主菜单',
    items: [
      { key: 'home', title: '首页', icon: 'carbon:home' },
      { key: 'analytics', title: '分析', icon: 'carbon:chart-line' },
    ],
  },
];
const activeKey = 'home';
</script>

<template>
  <SidebarShell>
    <template #sidebar>
      <AppSidebar :groups="groups" :active-key="activeKey" brand="Antdv Admin" />
    </template>
    <router-view />
  </SidebarShell>
</template>
```

`SidebarShell` 是 `SidebarProvider` + `SidebarInset` 的布局壳：管理展开态、移动端抽屉与 `cmd/ctrl + b` 快捷键；`AppSidebar` 只负责侧栏内容。

### 场景二：多级嵌套菜单

`SidebarNavItem` 递归渲染 `children`：目录是 `CollapsibleTrigger`，子树是 `SidebarMenuSub` + `SidebarMenuSubButton`。展开集由 `openKeys` 受控；不传时组件自己管理，并会按 `activeKey` 默认展开祖先。

```ts
const groups = [
  {
    key: 'main',
    label: '主菜单',
    items: [
      {
        key: 'components',
        title: '组件示例',
        icon: 'carbon:apps',
        children: [
          { key: 'form', title: '表单', children: [{ key: 'basic-form', title: '基础表单' }] },
          { key: 'table', title: '表格' },
        ],
      },
    ],
  },
];
```

```vue
<AppSidebar :groups="groups" :active-key="'basic-form'" @select="(item) => router.push(item.path)" />
```

### 场景三：Collapsible 分组

给分组加 `collapsible: true`（以及可选 `defaultOpen`）。标题变成 `CollapsibleTrigger`，箭头按官网的 `group-data-[state=open]/collapsible:rotate-90` 旋转，内容区带 `animate-collapsible-up/down`。

```ts
const groups = [
  { key: 'help', label: '帮助', collapsible: true, defaultOpen: false, items: [{ key: 'faq', title: '常见问题' }] },
];
```

### 场景四：NavMain + Footer

`AppSidebar` 的 `header` / `footer` 插槽用于品牌区与账户区；也可以用 `footerItems` 直接渲染数据驱动的页脚（官网 Account / Billing / Sign out 那一段）。

```vue
<AppSidebar
  :groups="groups"
  :footer-items="[
    { key: 'account', title: '账户', icon: 'carbon:user' },
    { key: 'billing', title: '账单', icon: 'carbon:wallet' },
    { key: 'logout', title: '退出登录', icon: 'carbon:logout' },
  ]"
/>
```

### 场景五：双栏邮件布局

`SidebarMailLayout` 在 SidebarShell 的内容区再切「列表 / 详情」两栏，窄屏自动改为上下堆叠。

```vue
<script setup lang="ts">
import { SidebarMailLayout } from '@antdv/menu-ui';
</script>

<template>
  <SidebarMailLayout :groups="groups" list-title="收件箱" @select="openMail">
    <template #list><MailList /></template>
    <template #detail><MailDetail /></template>
  </SidebarMailLayout>
</template>
```

### 竖向组件 API

#### `SidebarShell`

| prop | 默认 | 说明 |
| --- | --- | --- |
| `open` / `defaultOpen` | — / `true` | 展开态，`v-model:open` 可用 |
| `withTrigger` | `true` | 顶栏左侧的展开按钮 |
| `class` | — | 传给 provider 根元素 |

插槽：`sidebar`（放 `AppSidebar`）、`header`、`default`（主内容）。

#### `AppSidebar`

| prop | 默认 | 说明 |
| --- | --- | --- |
| `groups` | `[]` | `SidebarNavGroupData[]` |
| `activeKey` | — | 当前激活项，命中叶子时高亮并默认展开祖先 |
| `openKeys` / `defaultOpenKeys` | — / `[]` | 嵌套目录展开集，`v-model:openKeys` 可用 |
| `footerItems` | `[]` | 页脚菜单项 |
| `brand` / `brandIcon` | — | 顶部品牌文字与 iconify 图标 |
| `side` | `'left'` | `'left' \| 'right'` |
| `variant` | `'sidebar'` | `'sidebar' \| 'floating' \| 'inset'` |
| `collapsible` | `'icon'` | `'icon' \| 'offcanvas' \| 'none'` |

事件：`select [item]`、`update:openKeys [keys]`。插槽：`header`、`content`、`content-after`、`footer`。

#### `SidebarNavGroupData`

| 字段 | 说明 |
| --- | --- |
| `key` | 分组唯一标识 |
| `label` | 分组标题 |
| `collapsible` / `defaultOpen` | 是否可折叠及初始状态 |
| `items` | `SidebarNavItemData[]` |

#### `SidebarNavItemData`

| 字段 | 说明 |
| --- | --- |
| `key` / `title` | 唯一标识与显示文本 |
| `icon` | iconify 名（如 `carbon:home`） |
| `path` / `external` | 站内路径 / 外链；外链渲染 `<a>` 且不上抛 select |
| `disabled` / `active` | 禁用 / 兜底激活标记 |
| `badge` | `SidebarNavBadgeData` 或字符串/数字 |
| `children` | 子菜单，递归渲染 |
| `defaultOpen` | 非受控时首次渲染即展开 |

`SidebarNavBadge` 支持 `dot`、`text`、`overflowCount` 与 `tone`（`default` / `destructive` / `info` / `success` / `warning`）。折叠为图标时，标题、箭头与徽标由 `group-data-[collapsible=icon]:hidden` 收起，鼠标悬停由 `SidebarMenuButton` 的 `tooltip` 显示标题。

### 把后端菜单转成侧栏数据

```ts
import { toSidebarNavGroups } from '@antdv/menu-ui';

// 所有一级项收进一个分组
const groups = toSidebarNavGroups(menuConfigs, { groupLabel: '导航' });

// 每个带 children 的一级项各自成为可折叠分组
const grouped = toSidebarNavGroups(menuConfigs, { groupByTopLevel: true });
```

适配层复用 `toMenuNodes()`：`hidden` 过滤、`isExternal` 判定、`badge.status → tone` 映射都在这里完成，不在视图层重复实现。

## 横向菜单（NavigationMenu）

### 基础用法

```vue
<script setup lang="ts">
import { NavigationMenuBar } from '@antdv/menu-ui';
import type { NavigationMenuItemData } from '@antdv/menu-ui';

const items: NavigationMenuItemData[] = [
  {
    key: 'home',
    title: 'Home',
    panel: 'feature',
    featured: { title: 'shadcn/vue', description: 'Beautifully designed components.' },
    children: [
      { key: 'intro', title: 'Introduction', description: '可复用组件', path: '/docs' },
      { key: 'install', title: 'Installation', description: '安装与目录', path: '/docs/installation' },
    ],
  },
  {
    key: 'components',
    title: 'Components',
    panel: 'grid',
    children: [
      { key: 'alert-dialog', title: 'Alert Dialog', description: '模态对话框' },
      { key: 'hover-card', title: 'Hover Card', description: '悬浮卡片' },
    ],
  },
  { key: 'docs', title: 'Docs', path: '/docs' },
];
</script>

<template>
  <NavigationMenuBar :items="items" :viewport="false" @select="(item) => router.push(item.path)" />
</template>
```

### 五种面板排布

| `panel` | 官网场景 | 布局 |
| --- | --- | --- |
| `feature` | Home | 特性卡 `row-span-3` + 右侧链接网格 |
| `grid` | Components | 两列卡片，带标题与描述 |
| `list` | List | 单列紧凑行 |
| `simple` | Simple | 更窄的单列紧凑行 |
| `icons` | With Icon | 图标 + 标题的单行 |

`children[].icon` 在 `icons` 面板里按官网示例显示；不传 `panel` 时默认 `grid`。`viewport: false` 时面板贴触发项渲染（官网示例口径），默认 `true` 用 reka 统一 viewport 做运动过渡。

### API 与事件

| prop | 默认 | 说明 |
| --- | --- | --- |
| `items` | `[]` | `NavigationMenuItemData[]` |
| `activeKey` | — | 当前激活项，写 `data-active` / `aria-current` |
| `modelValue` / `defaultValue` | — / `null` | 打开的目录 key，`v-model` 可用 |
| `viewport` | `true` | 是否使用统一 viewport |
| `class` | — | 根元素附加类名 |

| 事件 | 载荷 | 说明 |
| --- | --- | --- |
| `select` | `[item]` | 点叶子项或面板项；外链不触发 |
| `feature-select` | `[feature]` | 点特性卡 |
| `update:modelValue` | `[key]` | 面板打开项变化 |

### 可访问性与响应式

- 竖向侧栏的展开/折叠、移动端抽屉、快捷键与焦点环都由 shadcn Sidebar 原子提供；双栏布局在 `md` 断点以下改为纵向堆叠。
- 横向菜单沿用 reka 的 `NavigationMenu` 键盘导航（方向键、Enter、Esc）与进出场动画；图标写 iconify 名，不使用 emoji。
- 徽标、激活态与禁用态都带 `data-*` 标记，便于业务侧做埋点与 E2E 断言。

可运行示例见 `/components/menu-sidebar`（文档侧栏「菜单与侧栏」）。
