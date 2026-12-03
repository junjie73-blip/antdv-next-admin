# 邹俊杰

| 电话 | 邮箱 | 求职意向 | 工作年限 |
| --- | --- | --- | --- |
| 18779480763 | wz19121@yeah.net | 前端开发工程师 | 2 年 |

## 核心优势

- 2 年前端开发经验，以 Vue3 + TypeScript 为核心技术栈，独立完成从需求分析、前端架构、组件封装到性能优化与工程化落地的全链路交付。
- 主导企业级 AI Native 全栈管理后台从 0 到 1 建设：Vue3 + Vite + Pinia + Tailwind CSS v4 前端，Hono + SQLite 后端，设计 169 个 RESTful 接口与 51 张数据表，落地 RBAC、多级审批、文件管理、定时任务、统一日志、AI 工具链六大底座模块。
- 工程化与质量保障：搭建 pnpm + Turbo Monorepo 统一管理 8 个前端包，封装 DataPage / BasicTable / TableAction 等通用组件；Vitest 单测 + Playwright 三引擎 E2E 覆盖核心流程，服务端全量类型检查零错误。
- 性能优化实战：自研 fetch 请求层统一错误上报与消息去重，采用虚拟滚动、Web Worker 异步解析与瓦片预加载解决万级数据渲染卡顿，首屏与交互响应显著改善。
- AI 协同开发：基于 Claude Code / Qoder 构建「需求 → 代码 → 测试 → 审查」闭环；设计 packages/ai-tools 纯工具层，通过 confirm_action 实现危险操作人工确认。

## 专业技能

- **前端核心**：Vue3 / Vue2、TypeScript、JavaScript（ES6+）、Vue Router、Pinia / Vuex
- **UI 与可视化**：reka-ui / shadcn-vue、Tailwind CSS v4、Element Plus、ECharts、Canvas / WebGL / Mapbox GL JS
- **工程化**：Vite 8、Webpack、pnpm Workspace、Turbo Monorepo、私有 npm 组件库、CI/CD
- **质量与性能**：Vitest、Playwright（Chromium / Firefox / WebKit）、Chrome DevTools 性能分析、虚拟滚动、Web Worker
- **后端与数据**：Hono v4、Node.js、SQLite、PostgreSQL、RESTful API、OpenAPI 3.1、BFF 架构
- **部署运维**：Nginx、PM2、Docker、同源静态服务

## 工作经历

### 江西子午普适信息技术有限公司｜前端开发工程师

2024.08 - 至今

- 负责遥感影像处理系统与企业级 AI Native 管理后台的前端架构与核心模块开发，基于 Vue3 + TypeScript 实现复杂表单、动态图表、地图交互与统一权限中心。
- 主导管理后台后端底座设计：169 个 RESTful 接口、51 张 SQLite 数据表、53 个内置权限点，覆盖 RBAC 数据范围过滤、多级审批会签、分片上传、5 段 cron 调度与请求 / 审计 / 错误三类日志；`/docs` 提供自包含交互式调试页，`/openapi` 输出 OpenAPI 3.1 规范。
- 搭建 pnpm + Turbo Monorepo 工程体系，统一 8 个前端包的构建、类型检查与测试流程；封装 DataPage / BasicTable / TableAction 等通用组件，形成可复用业务组件库，减少重复开发。
- 性能优化：自研 fetch 请求层统一错误上报与 1200ms 消息去重；通过虚拟滚动、Web Worker 异步解析、瓦片预加载优化大数据场景，关键操作响应显著改善。
- 质量与 AI 协同：Vitest 单测 + Playwright 三引擎 E2E 覆盖核心流程；设计 packages/ai-tools 纯工具层，Copilot 上下文通过 `<route lang="json">` 注入，危险操作经 confirm_action 人工确认后执行。

## 项目经历

### 遥感影像处理系统｜前端开发工程师

2025.08 - 2026.04｜Vue3 + TypeScript + Pinia + Element Plus + Mapbox GL JS + WebGL + Web Worker + Vite

项目背景：面向政企客户的 SaaS 化影像解译平台，支持 TB 级卫星影像在线浏览、标注与 AI 变化检测。

- 设计并实现「卷帘对比」「双屏联动」「时序播放」等专业地理交互组件，支撑影像解译核心业务流程。
- 基于 WebGL 自定义图层重构大图渲染管线，配合 Canvas 离屏渲染降低主线程绘制压力，万级图斑渲染帧率由约 12fps 提升至 50fps 以上，拖拽流畅度满足专业作业要求。
- 使用 Web Worker 分离影像金字塔切片与格式转换等预处理逻辑，避免主线程阻塞，首屏加载时间缩短约 55%。
- 引入虚拟滚动处理万级矢量数据列表，DOM 节点数从 1 万+ 压缩至约 30 个，长列表滚动无卡顿。
- 借助 AI 工具辅助生成 Mapbox 样式配置与测试用例，模块开发周期缩短约 30%，业务方提前约 2 周完成验收上线。

### Antdv Next Vue Admin｜前端架构与核心开发

2024.08 - 至今｜Vue 3 + TypeScript + Vite 8 + Pinia 3 + Tailwind CSS v4 + Hono v4 + SQLite + pnpm Turbo Monorepo

项目背景：现代化企业级后台管理系统，前端采用 Vue3 + TypeScript + reka-ui / shadcn-vue + Tailwind CSS v4，后端由 Hono + SQLite 同源提供，内置六大基础业务模块与三引擎端到端测试。

- 前端架构：基于 Vite 8 + Vue Router 5 搭建 hash 路由与 7 种布局蓝图，抽象 DataPage / BasicTable / TableAction 等通用组件；统一 design token 与浅色 / 深色主题，菜单由声明式配置派生并支持权限与 i18n 自动注入。
- 后端一体化：定义 169 个 RESTful 接口与统一响应信封，按 specificity 排序注册路由避免动态段吞并静态路径；实现 51 张强类型数据表与 JSON 兜底列、种子版本幂等初始化、11 层中间件（trace / 限流 / 租户 / 认证 / RBAC / MFA / 数据范围 / 审计）串联。
- 六大业务模块：RBAC 用户-角色-权限三级关联与 all/custom/dept/self 数据范围过滤；多级审批支持固定 / 上级 / 角色 / 发起人四类审批人来源与串并行会签；文件管理支持分片上传与本地 / 内存后端切换；定时任务支持 5 段 cron、防重入与超时中断；统一日志采集请求 / 审计 / 错误三类事件并服务端脱敏；AI 工具层与 Copilot 危险操作确认闭环。
- 性能与质量：自研 fetch 请求层统一 HTTP 与业务码错误处理、1200ms 消息去重；表格默认 10/20/50/100 分页与虚拟滚动；Vitest 单测覆盖六大模块 63 条用例，Playwright 在 Chromium / Firefox / WebKit 三引擎执行 E2E，服务端类型检查零错误。
- 交付价值：dev 环境前端与接口同端口启动，生产构建为纯静态资源 + Hono 同源服务；`/docs` 与 `/openapi` 自动生成接口文档，前后端联调成本显著降低。

## 教育经历

南昌航空大学｜本科｜信息工程｜2019 - 2023
