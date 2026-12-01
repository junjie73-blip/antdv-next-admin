<script setup lang="ts">
import type { MenuKey } from '@antdv/types';

import type {
  LayoutContentStyle,
  LayoutFooterConfig,
  LayoutNavConfig,
  LayoutRailConfig,
  LayoutShellRegions,
  LayoutSiderConfig,
  LayoutTone,
} from './layout';

import { computed } from 'vue';

import { IconifyIcon as Icon } from '@antdv/icons/icon';
import { SidebarInset, SidebarProvider } from '@antdv/shadcn-ui';

import LayoutContent from './components/layout-content/index.vue';
import LayoutFooter from './components/layout-footer/index.vue';
import LayoutHeader from './components/layout-header/index.vue';
import LayoutSider from './components/layout-sidebar/index.vue';
import LayoutNavRail from './components/layout-sidebar/nav-rail.vue';
import LayoutOverlay from './components/layout-sidebar/overlay.vue';
import LayoutTabbar from './components/layout-tabbar/index.vue';
import { useLayoutStyle } from './hooks/use-layout';
import { layoutRuntime } from './layout';

defineOptions({ name: 'LayoutShell' });

/**
 * 外壳装配：把区域开关落到 DOM 上，并把同一份 `tone` / `logo` / `title` 发给各区域。
 *
 * 这里唯一值得留档的是**嵌套顺序**：
 * 「图标栏 + 侧栏 + 内容列」这一整行必须是横向 flex 容器，不能是内容容器。
 * 迁移前它写的是 `a-layout`，因为 antd 的 LayoutSider 通过 inject 把自己登记给
 * **最近一层 Layout provider**；写成 `a-layout-content` 时侧栏会一路冒泡登记到最外层
 * `.ant-layout`，外层因此拿到 `ant-layout-has-sider`（flex-direction: row），
 * 把我们的 `flex-col` 顶掉 —— 表现就是顶栏变成"左列"、侧栏和内容区被推到视口之外。
 * 自绘壳不再有那套 inject，但顺序一旦写反，症状一模一样，所以保留这段注释。
 *
 * 面包屑、标签页内容、小部件、路由视图都在插槽里：面包屑组件住在 `@antdv/layouts`，
 * 标签页来自 `@antdv/tabs-ui`，小部件带各自的 store —— 本包只负责把它们放在正确的那一行，
 * 并通过插槽作用域告诉面包屑"这一格画在顶栏还是内容列第一行"。
 * 面包屑是否允许出现由 `regions.breadcrumbVisible` 收口（仅垂直侧边导航为 true），
 * 关掉时两个落脚点都不挂插槽，DOM 里不留空壳。
 */
const props = withDefaults(
  defineProps<{
    contentStyle?: LayoutContentStyle;
    footer?: LayoutFooterConfig;
    logo?: string;
    /** 标签页「放大当前页」：退出入口的文案要说明点下去恢复的是什么 */
    maximized?: boolean;
    nav?: LayoutNavConfig;
    overlayOpen?: boolean;
    regions: LayoutShellRegions;
    rail?: LayoutRailConfig;
    sider?: LayoutSiderConfig;
    title?: string;
    tone?: LayoutTone;
  }>(),
  {
    contentStyle: undefined,
    footer: undefined,
    logo: undefined,
    maximized: false,
    nav: undefined,
    overlayOpen: false,
    rail: undefined,
    sider: undefined,
    title: undefined,
    tone: () => ({}),
  },
);

const emit = defineEmits<{
  /** 退出内容全屏 / 还原标签页 */
  exit: [];
  navigate: [key: MenuKey];
  /** 拖拽侧栏右边缘改宽度（宿主把它写进偏好 `sidebarWidth`） */
  'update:sidebarWidth': [width: number];
  toggleCollapse: [];
  toggleSidebar: [];
  'update:openKeys': [keys: MenuKey[]];
  'update:overlayOpen': [open: boolean];
}>();

const style = useLayoutStyle(() => props.tone);

/**
 * 面包屑与侧栏品牌位都是「装配层蓝图说了算」：
 * - 只有垂直侧边导航 `breadcrumbVisible=true`，其余形态两个落脚点都不挂插槽；
 * - 混合双列 `sidebarLogoVisible=false / sidebarMenuOnly=true`，
 *   图标栏与主栏的品牌位、底部折叠条、宽度拖拽条全部让位给导航菜单。
 *
 * 两个字段是可选的，没传时按旧口径"允许"处理 —— 外壳本身是通用渲染层，
 * 策略放在 `@antdv/layouts` 的蓝图表，单测仍可单独验证面包屑落脚点。
 */
const showBreadcrumb = computed(
  () =>
    props.regions.breadcrumbVisible !== false && !props.regions.shellHidden,
);
const showSidebarLogo = computed(
  () => props.regions.sidebarLogoVisible !== false,
);
const headerNavInFlow = computed(() => props.regions.headerLead === 'logo');
const showHeader = computed(
  () => props.regions.headerVisible && !props.regions.shellHidden,
);
const showTopHeader = computed(() => showHeader.value && headerNavInFlow.value);
const showColumnHeader = computed(
  () => showHeader.value && !headerNavInFlow.value,
);

/** 浮层形态下常驻侧栏让位（同一时间只能有一列菜单） */
const showSidebar = computed(
  () => props.regions.sidebarVisible && !props.regions.overlaySidebar,
);
const showNavRail = computed(
  () => props.regions.navRailVisible && !props.regions.overlaySidebar,
);
const showOverlay = computed(
  () => props.regions.overlaySidebar && !props.regions.shellHidden,
);

/**
 * 顶栏左侧的侧栏触发按钮。
 *
 * 常驻侧栏在场时，折叠入口住在这一列的底部（见 `LayoutSider`），顶栏不再重复一个；
 * 另两种情况仍要顶栏入口：
 * - 浮层形态（窄屏 / 抽屉）：侧栏是抽屉，没有"底部折叠条"这个位置；
 * - 只剩图标栏、侧栏因为当前分区没有子菜单而让位：那一列根本不渲染，按钮也没地方住。
 */
const hasSidebarArea = computed(
  () => props.regions.sidebarVisible || props.regions.navRailVisible,
);
const persistentSidebar = computed(
  () => props.regions.sidebarVisible && !props.regions.overlaySidebar,
);
const showSidebarTrigger = computed(
  () => hasSidebarArea.value && !persistentSidebar.value,
);

/** 触发按钮的图标要反映"点了会变成什么"：浮层看抽屉开合，常驻看折叠态 */
const sidebarOpen = computed(() =>
  props.regions.overlaySidebar ? props.overlayOpen : !props.sider?.collapsed,
);

/**
 * 侧栏 / 抽屉那一列的输入。
 *
 * `title` 与图标栏同源（宿主传下来的产品名）：以前只有 `railProps` 补了它，
 * 使用方不显式塞 `sider.title` 时，品牌那一行只剩图没有字。
 *
 * Logo 的默认显隐：图标栏在场时品牌位在图标栏，顶栏带 Logo 的形态在顶栏，
 * 这两种情况这一列都不该重复占一行高度。
 * 注意这里**不**排除浮层形态 —— 窄屏下常驻那一列变成抽屉，
 * 而面包屑系形态（垂直 / 双列）的顶栏没有品牌位，再不画整站就找不到 Logo 了。
 * 使用方显式传 `showLogo` 时以它为准。
 */
const siderProps = computed(() => ({
  collapsed: false,
  keepIconSlot: true,
  logo: props.logo,
  menus: [],
  openKeys: [],
  selectedKeys: [],
  ...props.sider,
  menuOnly: props.regions.sidebarMenuOnly === true,
  // 蓝图说"侧栏不放 Logo"时优先级最高，使用方显式给的 showLogo 也压不过
  showLogo: showSidebarLogo.value
    ? (props.sider?.showLogo ?? (!showNavRail.value && !headerNavInFlow.value))
    : false,
  title: props.sider?.title ?? props.title,
  tone: props.tone,
}));

const railProps = computed(() => ({
  ...props.rail,
  logo: props.rail?.logo ?? props.logo,
  // 图标栏没有数据时整列都不渲染（模板上按 `props.rail` 拦住），这里只补类型
  menus: props.rail?.menus ?? [],
  showLogo: props.rail?.showLogo ?? showSidebarLogo.value,
  title: props.rail?.title ?? props.title,
  tone: props.tone,
}));

/**
 * 导航柱的显隐归蓝图（`headerNavVisible`），数据归使用方（`nav.menus`）：
 * 只看菜单非空的话，侧边导航这类"Logo 在顶栏、菜单在左列"的形态会被顶栏那份
 * 一级菜单多渲染一根柱 —— 同一个 `nav` 对象两处读，开关就永远对不上账。
 */
const navProps = computed(() =>
  props.regions.headerNavVisible && props.nav
    ? { ...props.nav, tone: props.tone }
    : undefined,
);

/** 面包屑落脚点：顶栏横贯全宽的形态只能把它放在内容列第一行 */
const breadcrumbVariant = computed<'content' | 'header'>(() =>
  showTopHeader.value ? 'content' : 'header',
);

const exitLabel = computed(() =>
  layoutRuntime.t(
    props.maximized ? 'shell.restoreTabs' : 'shell.exitFullContent',
  ),
);
</script>

<template>
  <SidebarProvider :open="sidebarOpen" class="h-full min-h-0">
    <div :class="style.shellClass()">
      <!-- 顶栏横贯全宽：水平 / 混合 / 侧边导航（Logo 在顶栏，侧栏从下一行开始） -->
      <LayoutHeader
        v-if="showTopHeader"
        data-layout-shell="header-full"
        :lead="props.regions.headerLead"
        :logo="props.logo"
        :nav="navProps"
        :show-sidebar-trigger="showSidebarTrigger"
        :sidebar-open="sidebarOpen"
        :title="props.title"
        :tone="props.tone"
        @navigate="emit('navigate', $event)"
        @toggle-sidebar="emit('toggleSidebar')"
      >
        <template #tools>
          <slot name="tools"></slot>
        </template>
        <template #user>
          <slot name="user"></slot>
        </template>
      </LayoutHeader>

      <div :class="style.rowClass()">
        <!-- 图标栏：双列菜单放一级，混合双列放二级 -->
        <LayoutNavRail
          v-if="showNavRail && props.rail"
          v-bind="railProps"
          @navigate="emit('navigate', $event)"
        />

        <!-- 常驻侧栏：数据源由蓝图决定（整棵树 / 当前一级子树 / 图标栏子树） -->
        <LayoutSider
          v-if="showSidebar"
          v-bind="siderProps"
          @navigate="emit('navigate', $event)"
          @toggle-collapse="emit('toggleCollapse')"
          @update:open-keys="emit('update:openKeys', $event)"
          @update:width="emit('update:sidebarWidth', $event)"
        />

        <!-- 主内容列 -->
        <SidebarInset :class="[style.columnClass(), 'bg-transparent']">
          <!-- 顶栏嵌在内容列：垂直 / 双列（左侧栏占满整高，Logo 在侧栏顶部） -->
          <LayoutHeader
            v-if="showColumnHeader"
            data-layout-shell="header-column"
            :lead="props.regions.headerLead"
            :logo="props.logo"
            :nav="navProps"
            :show-sidebar-trigger="showSidebarTrigger"
            :sidebar-open="sidebarOpen"
            :title="props.title"
            :tone="props.tone"
            @navigate="emit('navigate', $event)"
            @toggle-sidebar="emit('toggleSidebar')"
          >
            <template #breadcrumb>
              <slot
                v-if="showBreadcrumb"
                name="breadcrumb"
                :variant="breadcrumbVariant"
              ></slot>
            </template>
            <template #tools>
              <slot name="tools"></slot>
            </template>
            <template #user>
              <slot name="user"></slot>
            </template>
          </LayoutHeader>

          <!--
          顶栏横贯全宽的形态本来会把面包屑退到内容列第一行；
          但面包屑已收口为「垂直侧边导航专属」，其余形态这里连插槽都不挂。
        -->
          <slot
            v-if="showBreadcrumb && showTopHeader"
            name="breadcrumb"
            :variant="breadcrumbVariant"
          ></slot>

          <!-- 标签页栏来自 @antdv/tabs-ui 的 TabsBar，由使用方放在这一行 -->
          <LayoutTabbar v-if="props.regions.tabsVisible">
            <slot name="tabs"></slot>
          </LayoutTabbar>

          <LayoutContent
            :content-style="props.contentStyle"
            :padded="!props.regions.shellHidden"
            :tone="props.tone"
          >
            <template #overlay>
              <slot name="content-overlay"></slot>
            </template>
            <slot></slot>
          </LayoutContent>

          <LayoutFooter
            v-if="props.regions.footerVisible"
            v-bind="props.footer"
          />
        </SidebarInset>
      </div>

      <!-- 浮层菜单：窄屏（或蓝图声明为浮层的形态）下把常驻侧栏升级为抽屉 -->
      <LayoutOverlay
        v-if="showOverlay"
        :open="props.overlayOpen"
        :tone="props.tone"
        @update:open="emit('update:overlayOpen', $event)"
      >
        <LayoutSider
          v-bind="siderProps"
          overlay
          @navigate="emit('navigate', $event)"
          @update:open-keys="emit('update:openKeys', $event)"
        />
      </LayoutOverlay>

      <!-- 隐藏外壳时唯一的退出入口：悬浮在右下角，避免用户「被困在」全屏页面里 -->
      <button
        v-if="props.regions.shellHidden"
        type="button"
        data-layout-exit-full
        :class="style.exitButtonClass()"
        :aria-label="exitLabel"
        :title="exitLabel"
        @click="emit('exit')"
      >
        <Icon
          :icon="props.maximized ? 'carbon:fit-to-screen' : 'carbon:exit'"
        />
        <span>{{ exitLabel }}</span>
      </button>
    </div>
  </SidebarProvider>
</template>
