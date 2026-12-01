// / <reference types="vite/client" />
// / <reference types="vitest/globals" />
// / <reference types="vite-plugin-pwa/client" />
// / <reference types="vue-router/auto" />
// 甘特图来自 @antdv/common-ui/report，frappe-gantt 的最小声明放在子包里；
// 宿主 type-check 编译的是子包源码，必须显式带上，否则报 TS7016。
// / <reference path="../../../packages/core/ui-kit/common-ui/src/report/types/frappe-gantt.d.ts" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';

  const component: DefineComponent<{}, {}, any>;
  export default component;
}

/**
 * 下面这些 `boolean` 只是 env-parse 按 `.env` 里的字面量推出来的"看起来的类型"：
 * Vite 运行时注入的值**一律是字符串**（`'true'` / `'false'` / `''`）。
 * 所以不要写 `import.meta.env.VITE_X === true` —— 它恒为 false，开关看着配了却永远不生效。
 * 判断开关统一用 `isEnvEnabled(import.meta.env.VITE_X)`（来自 `@antdv/shared/utils/env`）。
 */
interface ImportMetaEnv {
  // Auto generate by env-parse
  readonly VITE_APP_TITLE: string
  /**
   * 微前端：需要子应用真的跑在注册表配的端口上（见 src/config/micro-app.ts）再打开，
   * 否则「微前端」菜单页会去连不通的地址。用 isEnvEnabled 判断，不要写 === true。
   */
  readonly VITE_MICRO_APP: boolean
  readonly VITE_NAMESPACE: string
  /**
   * 实时通知推送（顶栏铃铛）的 WebSocket 端点，见 src/utils/ws.ts。
   * 留空 = 不连接。部署后端服务后填完整地址，例如 ws://localhost:6080/_ws，
   * token 由前端自动附加。
   */
  readonly VITE_WS_URL: string
  readonly VITE_APP_BASE_API: string
  readonly VITE_ARCHIVER: boolean
  /**
   * 缓存加密密钥（SM4，必须为 32 字符，请替换为你自己的随机密钥）
   * 生成方式: node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
   */
  readonly VITE_CACHE_ENCRYPT_KEY: string
  /**
   * 生产：前端静态产物与后端服务同源部署（node .output/server/index.mjs）。
   * /api/* 由后端服务应答，SQLite 数据在 apps/web/.data（可用 DB_FILE 覆盖）。
   */
  readonly VITE_COMPRESS: boolean
  readonly VITE_INJECT_APP_LOADING: boolean
  readonly VITE_PORT: number
  readonly VITE_PWA: boolean
  readonly VITE_VISUALIZER: boolean
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare namespace NodeJS {
  interface ProcessEnv {
    NODE_ENV?: 'development' | 'production' | 'test';
    [key: string]: string | undefined;
  }
}

declare module 'virtual:pwa-register/vue' {
  import type { RegisterSWOptions } from 'vite-plugin-pwa/types';

  import type { Ref } from 'vue';

  export function useRegisterSW(options?: RegisterSWOptions): {
    needRefresh: Ref<boolean>;
    offlineReady: Ref<boolean>;
    updateServiceWorker: (reloadPage?: boolean) => Promise<void>;
  };
}

/**
 * `vite-plugin-svg-icons` 只导出运行时虚拟模块，包里没带 client 类型声明，
 * main.ts 的 `import 'virtual:svg-icons-register'` 因此需要一个显式声明。
 */
declare module 'virtual:svg-icons-register' {
  const register: () => void;
  export default register;
}

/**
 * 首屏 Loading 遮罩（internal/vite-config 的 vite-plugin-app-loading）。
 * 遮罩注入在 `#app` 之外，插件默认 `autoRemove: false`，
 * 所以入口必须显式调用一次 `loadingFadeOut()`，否则它永远盖着页面。
 * 约定：关掉 VITE_INJECT_APP_LOADING 时插件依然注册虚拟模块，
 * 这些函数变成找不到容器的空操作 —— 因此这里不需要条件导入。
 */
declare module 'virtual:app-loading' {
  /** 立即移除 loading 容器（无动画） */
  export function removeAppLoading(): void;
  /** 带淡出动画移除 loading 容器 */
  export function loadingFadeOut(): void;
  export function useAppLoading(): {
    element: Element | null;
    fadeOut: typeof loadingFadeOut;
    remove: typeof removeAppLoading;
  };
  export default loadingFadeOut;
}
