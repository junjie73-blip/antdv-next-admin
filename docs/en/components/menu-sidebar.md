# Menus and Sidebars (`@antdv/menu-ui`)

`menu-ui` now ships two complementary menu systems:

- **Vertical sidebar**: covers the five official shadcn-vue Sidebar scenarios — simple groups, nested submenus, collapsible groups, nav-main with footer, and the two-column mail layout. Built only from `@antdv/shadcn-ui` `Sidebar*` / `Collapsible*` primitives.
- **Horizontal menu**: covers the official NavigationMenu examples — feature card, two-column component grid, plain link, and the `List` / `Simple` / `With Icon` compact panels. Built from `NavigationMenu*` primitives, keeping reka's keyboard navigation and motion.

::: tip Relation to BasicMenu

`BasicMenu` remains the project's original controlled sidebar/header bar. Its public API (props, emits, DOM contract) is unchanged. The new families are **additive** for pages that need the official composable behavior.

:::

### BasicMenu's structural layer

`BasicMenu` is now a pure composition template: it no longer writes native `nav` / `div` / `ul` / `li` / `button` / `a` / `span` tags directly. Every container and control comes from the standardized wrappers under `components/structure/`. `MenuPrimitive.vue` is the only file importing reka-ui `Primitive` (the same base used by `@antdv/shadcn-ui`'s Button and Badge); the other wrappers pick a semantic tag through `as`, and every undeclared `class`, `style`, `data-*`, `aria-*` and event listener (including `@click.capture`) is forwarded unchanged. The rendered DOM is therefore still:

`nav[data-menu-root] > ul[data-menu-tree][role=menubar] > li.menu-item > button|a[data-menu-key]`

| Wrapper | Tag | Responsibility |
| --- | --- | --- |
| `MenuPrimitive` | via `as` | The single base; reka-ui `Primitive` `as` / `asChild` polymorphism |
| `MenuRoot` | `nav` | Root container and the `[data-menu-root]` snapshot hook |
| `MenuViewport` | `div` | Horizontal scroll viewport; carries the post-drag click guard |
| `MenuEdge` | `div` | Left/right fade layers, `side` picks the gradient direction |
| `MenuScrollAction` | `button` | Scroll arrows; labels come from `configureMenu`'s injected `t` |
| `MenuGroup` | `ul` | One menu level (`role=menubar`) |
| `MenuItemShell` | `li` | Single item frame (`li.menu-item`) |
| `MenuRowAction` | `button` / `a` | Clickable row; external links switch to `a` |
| `MenuText` | `span` | Icon slot, label, badge, active bar and other inline nodes |

`MenuBarScroll` absorbs the scroll state, `Scrollbar` ref, fade layers and arrows that used to live inside `BasicMenu`, leaving `BasicMenu` as just `MenuRoot` + `MenuList` / `MenuBarScroll`. All wrappers are exported from the package root for reuse; consumers such as `MenuList` / `MenuRow` still need the context provided by `BasicMenu`.

## Imports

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

Everything is exported from the package root. The data layer has no pinia or vue-router dependency: internal clicks emit `select`, and the host decides navigation.

## Vertical sidebar

### 1. Simple grouped sidebar

```vue
<script setup lang="ts">
import { AppSidebar, SidebarShell } from '@antdv/menu-ui';

const groups = [
  {
    key: 'main',
    label: 'Main',
    items: [
      { key: 'home', title: 'Home', icon: 'carbon:home' },
      { key: 'analytics', title: 'Analytics', icon: 'carbon:chart-line' },
    ],
  },
];
</script>

<template>
  <SidebarShell>
    <template #sidebar>
      <AppSidebar :groups="groups" active-key="home" brand="Antdv Admin" />
    </template>
    <router-view />
  </SidebarShell>
</template>
```

`SidebarShell` composes `SidebarProvider` + `SidebarInset`: it owns open state, the mobile sheet, and the `cmd/ctrl + b` shortcut. `AppSidebar` renders only the sidebar content.

### 2. Nested submenus

`SidebarNavItem` renders `children` recursively: the row is a `CollapsibleTrigger`, the subtree is `SidebarMenuSub` + `SidebarMenuSubButton`. Expansion is controlled by `openKeys`; without it the component manages local state and opens ancestors of `activeKey`.

```ts
const groups = [
  {
    key: 'main',
    label: 'Main',
    items: [
      {
        key: 'components',
        title: 'Components',
        icon: 'carbon:apps',
        children: [
          { key: 'form', title: 'Form', children: [{ key: 'basic-form', title: 'Basic Form' }] },
          { key: 'table', title: 'Table' },
        ],
      },
    ],
  },
];
```

### 3. Collapsible group

Set `collapsible: true` (and optionally `defaultOpen`). The label becomes a `CollapsibleTrigger`, the arrow rotates with `group-data-[state=open]/collapsible:rotate-90`, and the content uses `animate-collapsible-up/down`.

```ts
const groups = [
  { key: 'help', label: 'Help', collapsible: true, defaultOpen: false, items: [{ key: 'faq', title: 'FAQ' }] },
];
```

### 4. Nav main with footer

Use the `header` / `footer` slots, or pass `footerItems` for a data-driven footer (the official Account / Billing / Sign out block).

```vue
<AppSidebar
  :groups="groups"
  :footer-items="[
    { key: 'account', title: 'Account', icon: 'carbon:user' },
    { key: 'billing', title: 'Billing', icon: 'carbon:wallet' },
    { key: 'logout', title: 'Sign out', icon: 'carbon:logout' },
  ]"
/>
```

### 5. Two-column mail layout

`SidebarMailLayout` splits the content area into list/detail panes and stacks them below the `md` breakpoint.

```vue
<template>
  <SidebarMailLayout :groups="groups" list-title="Inbox" @select="openMail">
    <template #list><MailList /></template>
    <template #detail><MailDetail /></template>
  </SidebarMailLayout>
</template>
```

### Vertical API

#### `SidebarShell`

| prop | default | description |
| --- | --- | --- |
| `open` / `defaultOpen` | — / `true` | Open state, `v-model:open` supported |
| `withTrigger` | `true` | Show the expand button in the header |
| `class` | — | Extra class on the provider root |

Slots: `sidebar`, `header`, `default`.

#### `AppSidebar`

| prop | default | description |
| --- | --- | --- |
| `groups` | `[]` | `SidebarNavGroupData[]` |
| `activeKey` | — | Active item; highlights it and opens ancestors |
| `openKeys` / `defaultOpenKeys` | — / `[]` | Nested expansion, `v-model:openKeys` supported |
| `footerItems` | `[]` | Footer items |
| `brand` / `brandIcon` | — | Brand text and iconify icon |
| `side` | `'left'` | `'left' \| 'right'` |
| `variant` | `'sidebar'` | `'sidebar' \| 'floating' \| 'inset'` |
| `collapsible` | `'icon'` | `'icon' \| 'offcanvas' \| 'none'` |

Events: `select [item]`, `update:openKeys [keys]`. Slots: `header`, `content`, `content-after`, `footer`.

#### `SidebarNavGroupData`

| field | description |
| --- | --- |
| `key` | Unique group id |
| `label` | Group label |
| `collapsible` / `defaultOpen` | Collapsible group and its initial state |
| `items` | `SidebarNavItemData[]` |

#### `SidebarNavItemData`

| field | description |
| --- | --- |
| `key` / `title` | Id and visible text |
| `icon` | Iconify name (e.g. `carbon:home`) |
| `path` / `external` | Internal path / external link (renders `<a>`, no `select`) |
| `disabled` / `active` | Disabled / fallback active flag |
| `badge` | `SidebarNavBadgeData` or string/number |
| `children` | Recursive submenu |
| `defaultOpen` | Initially expanded when uncontrolled |

`SidebarNavBadge` supports `dot`, `text`, `overflowCount`, and `tone` (`default` / `destructive` / `info` / `success` / `warning`). In icon-collapsed mode labels, arrows, and badges are hidden via `group-data-[collapsible=icon]:hidden`; `SidebarMenuButton`'s `tooltip` shows the title.

### Adapting backend menus

```ts
import { toSidebarNavGroups } from '@antdv/menu-ui';

const groups = toSidebarNavGroups(menuConfigs, { groupLabel: 'Navigation' });
const grouped = toSidebarNavGroups(menuConfigs, { groupByTopLevel: true });
```

The adapter reuses `toMenuNodes()` for `hidden` filtering, external-link detection, and `badge.status → tone` mapping.

## Horizontal menu (NavigationMenu)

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
      { key: 'intro', title: 'Introduction', description: 'Reusable components', path: '/docs' },
      { key: 'install', title: 'Installation', description: 'Setup and structure', path: '/docs/installation' },
    ],
  },
  {
    key: 'components',
    title: 'Components',
    panel: 'grid',
    children: [
      { key: 'alert-dialog', title: 'Alert Dialog', description: 'Modal dialog' },
      { key: 'hover-card', title: 'Hover Card', description: 'Preview content' },
    ],
  },
  { key: 'docs', title: 'Docs', path: '/docs' },
];
</script>

<template>
  <NavigationMenuBar :items="items" :viewport="false" @select="(item) => router.push(item.path)" />
</template>
```

| `panel` | Official example | Layout |
| --- | --- | --- |
| `feature` | Home | Feature card with `row-span-3` plus link grid |
| `grid` | Components | Two-column cards with descriptions |
| `list` | List | Single compact column |
| `simple` | Simple | Narrower compact column |
| `icons` | With Icon | Icon + title rows |

`children[].icon` renders in the `icons` panel. Without `panel`, the default is `grid`. `viewport: false` renders the panel under the trigger (official example); the default `true` uses reka's shared viewport for motion.

| prop | default | description |
| --- | --- | --- |
| `items` | `[]` | `NavigationMenuItemData[]` |
| `activeKey` | — | Active item, sets `data-active` / `aria-current` |
| `modelValue` / `defaultValue` | — / `null` | Open item key, `v-model` supported |
| `viewport` | `true` | Use the shared viewport |
| `class` | — | Extra root class |

| event | payload | description |
| --- | --- | --- |
| `select` | `[item]` | Leaf or panel item clicked; external links do not emit |
| `feature-select` | `[feature]` | Feature card clicked |
| `update:modelValue` | `[key]` | Open item changed |

Vertical open state, mobile drawer, shortcuts, and focus rings come from shadcn Sidebar primitives; horizontal keyboard navigation and motion come from reka NavigationMenu. Icons use iconify names, never native emoji. Active, badge, and disabled states expose `data-*` hooks for analytics and E2E tests.

Run the live example at `/components/menu-sidebar`.
