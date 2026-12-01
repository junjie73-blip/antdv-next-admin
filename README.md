# Antdv Next Vue Admin

[English](./README.en.md) | **简体中文**

现代化企业级后台管理系统模板：Vue 3 + TypeScript + reka-ui / shadcn-vue + Tailwind CSS v4，pnpm Monorepo。内置 Hono + SQLite 真实后端（dev 与前端同端口），提供 RBAC、多级审批、文件管理、定时任务、接口文档与统一日志六个基础模块，并带 chromium / firefox / webkit 三引擎端到端测试。

---

## 技术栈

| 类别   | 技术               | 版本         |
| ------ | ------------------ | ------------ |
| 框架   | Vue 3 + TypeScript | 3.5.43 / 6.0 |
| UI     | reka-ui + shadcn   | 2.11.0       |
| 样式   | Tailwind CSS v4    | ^4.3.3       |
| 状态   | Pinia 3            | ^3.0.4       |
| 路由   | Vue Router         | ^5.3.1       |
| HTTP   | 自研 fetch 请求层  | —            |
| i18n   | vue-i18n           | ^11.4.13     |
| 图表   | ECharts            | ^6.1.0       |
| 构建   | Vite               | ^8.3.3       |
| 后端   | Hono + SQLite      | 4.13.22      |
| 包管理 | pnpm               | 10.12.4      |

绝大多数版本来自根 `pnpm-workspace.yaml` 的 catalog，子包写 `"xxx": "catalog:"`；Hono 与 `@hono/node-server` 直接在 `apps/web/package.json` 声明。这张表对应当前实际安装版本。

---

## 快速开始

```bash
pnpm install          # preinstall 强制 pnpm，npm/yarn 会被拦下
pnpm dev              # 管理后台 http://localhost:6080
```

登录账号：`admin` / `admin123`。

后端由 Hono v4 提供：dev 时插件与 Vite 同端口（6080）应答 `/api/**` 与 `/_ws`，无需独立进程；生产用 `pnpm server:build` + `pnpm server:start` 同源提供页面与接口。数据落在 SQLite（`apps/web/.data/`，可用 `DB_FILE` 覆盖），种子版本变化时自动重建并灌入内置数据。要求 Node `>=22`。接口文档入口：`/docs`（交互式调试）、`/openapi`（OpenAPI 3.1 规范）。

---

## 后端与接口底座

后端源码在 `apps/web/server/`，共 169 个 RESTful 接口：`GET/POST /system/user` 为列表与新增，`GET/PUT/DELETE /system/user/:id` 为详情、更新与删除；`/tree`、`/options`、`/stats` 等动作型或子资源路径单独声明。响应固定 `{ code, data, message }`，业务失败仍为 HTTP 200，以 `code` 区分；链路号与耗时通过 `x-request-id` / `x-trace-id` / `x-response-time` 响应头下发。

DDL 单一真源是 `server/utils/db/sqlite/schema.ts`（51 张表），生成 `server/db/schema.sql` 与 `schema-sql.generated.ts`；内置数据唯一真源是 `server/db/seed-data.sql`（含 53 个权限点）。`server/db-init.ts` 按 `SEED_VERSION = 12` 幂等初始化：版本一致时保留业务数据，版本变化时清表重建并重新播种。配置 / 元数据（报表数据集、图表组件、监控快照、配置面板、详情分组、字段标签、内置权限码）统一存于 `tb_app_data`，`utils/db/**` 只做仓储与查询、不再内嵌记录型数据。运行期只经 `utils/db/**` 读写，强类型列与 `data` JSON 兜底并存，外键显式声明关联（运行时关闭约束以兼容软删除与批量回灌）。

| 模块     | 能力                                                                                           |
| -------- | ---------------------------------------------------------------------------------------------- |
| RBAC 权限 | 用户 / 角色 / 权限三级关联，53 个内置权限点，接口级声明式校验 + 数据级 `all/custom/dept/self` 过滤 |
| 多级审批 | 自定义节点与审批人来源（fixed / leader / role / initiator），串行与并行会签，待办 / 已办 / 通过 / 驳回 / 撤回 |
| 文件管理 | 上传、下载、分片上传（init / part / complete）、元数据与访问权限，本地落盘与内存后端可切换      |
| 定时任务 | 动态创建与启停、5 段 cron、参数与执行日志、防重入与超时中断、状态监控                          |
| 接口文档 | `GET /openapi` 输出 OpenAPI 3.1（169 operations / 128 paths），`GET /docs` 自包含交互页，支持在线调试 |
| 统一日志 | 请求日志、操作审计与错误日志统一采集，分级检索，落库前复用服务端脱敏策略                       |

中间件按 `trace → timing → IP 规则 → 防抖 → 限流 → 租户 → 认证 → RBAC → MFA → 数据范围 → 审计` 顺序挂载；未声明权限的存量接口默认放行，便于渐进收敛。设计取舍见 [数据库与架构设计](./docs/DATABASE_DESIGN.md) 与文档站的[后端服务](./docs/guide/essentials/backend.md)。

---

## 安全能力

模板内建安全中心（安全总览 / 审计日志 / 脱敏策略 / AI 安全策略 / AI 调用审计）：全链路五元组审计、策略驱动的服务端脱敏、菜单与按钮两级权限、AI 提示词注入检测与输出审核、调用限流与风险分级。后端另提供接口级 RBAC、数据范围过滤与请求 / 审计 / 错误三类日志。设计边界、合规对照与扩展点见 [SECURITY.md](./SECURITY.md)。

---

## 界面预览

> 以下截图均取自本地 dev 环境（`admin` / `admin123`），浅色主题、1440×900。

### 分析面板

数据总览 + ECharts 趋势图，所有配色走 design token，切换主题预设自动跟随。

![分析面板](./screenshots/01-analysis.png)

### 系统管理

左侧部门树 + 右侧数据表格，表格统一带操作栏；新增 / 编辑走弹窗表单，详情走抽屉。

![用户管理](./screenshots/02-system-user.png)

<details>
<summary>展开更多页面截图</summary>

**组件示例**

![组件示例](./screenshots/03-components.png)

**系统日志（操作日志 / 登录日志 / 错误日志 合并为标签页）**

![系统日志](./screenshots/04-system-log.png)

**弹窗表单（完整字段 + 常驻底部按钮）**

![弹窗表单](./screenshots/05-modal-form.png)

</details>

---

## 仓库结构

```
apps/
├── web/                  # 管理后台（@antdv/web）
│   ├── src/
│   │   ├── api/          # 接口封装（request.ts 提供 get/post/put/del）
│   │   ├── composables/  # 应用内组合式函数（re-export @antdv/request）
│   │   ├── config/       # constants（缓存键名、登录路径等）
│   │   ├── layouts/      # 应用侧布局装配（外壳来自 @antdv/layouts）
│   │   ├── locales/      # zh-CN / en-US
│   │   ├── plugins/      # 运行时注入（请求层凭证、vue-query、表格、UI 外壳）
│   │   ├── router/       # 文件约定路由 + 守卫注册（守卫来自 @antdv/router）
│   │   ├── stores/       # user / app / route / dict / tabs
│   │   ├── utils/        # ws.ts 单例、cache、crypto、安全初始化
│   │   └── views/        # 页面：login system dashboard screen components ...
│   ├── e2e/              # Playwright 端到端（三引擎）
│   └── server/           # Hono 后端源码
│       ├── api/          # 169 个 handler；文件名组织源码，defineRoute 声明 URL
│       ├── contracts/    # 状态码、错误、DTO 与权限契约（框架无关）
│       ├── db/           # schema.sql、seed-data.sql 及其 generated 常量
│       ├── middleware/   # 13 个中间件（auth / rbac / 限流 / 审计 / 数据范围 ...）
│       ├── utils/        # 仓储、安全、存储、调度、OpenAPI 生成
│       └── *.ts/*.mjs    # 运行时：app / runtime / 路由注册 / 建库 / 调度与日志钩子 / 构建脚本
docs/                     # VitePress 文档站，与 apps/ 齐平的独立包，不参与应用构建
packages/                 # 运行时子包（core/{base,ui-kit,composables,preferences} / request / layouts / router / enums / utils / directives ...）
internal/                 # 构建与规范工具（vite-config / lint-configs / tsconfig / node-utils）
scripts/                  # vsh 等仓库任务
.changeset/               # 版本与变更说明
.github/workflows/        # ci.yml（门禁）+ docs.yml
```

> **关键约束**：`packages/*` 之间**不许** import `pinia` / `vue-router` / store，需要的能力靠依赖注入拿，这样它们才能在别的项目里单点复用；子包对外被消费的是 **`dist` 产物**，改完 `packages/*/src` 记得 `pnpm --filter <pkg> build` 并重启 dev。

---

## 开发脚本

```bash
pnpm build            # 全量构建（turbo）
pnpm dev:web          # 只启动 web（页面 + 同端口接口）
pnpm build:web        # 只构建前端静态产物
pnpm server           # 构建并启动生产后端（页面与接口同源）
pnpm server:build     # 只构建后端到 apps/web/.hono/
pnpm server:start     # 启动已构建的后端
pnpm lint             # eslint（vsh lint）
pnpm check            # 循环依赖 + 依赖方向 + 类型检查 + 拼写
pnpm test:unit        # vitest，按 turbo 任务图先构建依赖
pnpm test:e2e         # Playwright，chromium / firefox / webkit
pnpm check:type       # vue-tsc（有存量类型债务，报告但不拦截）
pnpm docs:dev         # VitePress 文档站（http://localhost:5200）
pnpm changeset        # 记录变更说明
```

服务端类型检查 0 错误、DDL 50/50 可执行、六个模块单测 63/63；web 单测 180/181（唯一失败为存量用例 `src/api/__tests__/request.spec.ts:103`）。CI（`.github/workflows/ci.yml`）分三个 job：`quality`（lint + 循环依赖 + 单测，拦截）、`e2e`（三引擎矩阵，拦截）、`type-check`（存量债务，报告但不拦截）。

---

## 贡献指南

- 提交信息遵循 Angular 提交规范（Conventional Commits），可用 `pnpm commit` 交互式生成；
- 提交前确保 `pnpm lint`、`pnpm test:unit` 通过；
- 影响发布产物的改动请补一条 changeset（`pnpm changeset`）。

---

## License

MIT，见 `LICENSE`。
