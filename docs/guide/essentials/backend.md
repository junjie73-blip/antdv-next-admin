# 后端服务（Hono）

项目内置一个真实的后端接口服务：基于 Hono v4 + SQLite，提供 169 个 RESTful 接口、统一响应契约、服务端权限校验与操作审计。前端 `/api/**` 全部由它应答，不再有任何浏览器内拦截或快照。

```
开发：apps/web dev server ── 6080
   ├── Vite 负责页面模块与 HMR
   └── Hono dev server 插件负责 /api/** 与 /_ws（源码在 apps/web/server）

生产：node .hono/server.mjs ── 同源
   ├── 静态页面（public，来自 vite build 的 dist）
   └── /api/** 与 /_ws 由 Hono 服务端提供
```

- 配置：`apps/web/server/app.ts`；源码：`apps/web/server/`；SQLite 数据库落在 `apps/web/.data/`（可用 `DB_FILE` 覆盖）。
- dev 由内置 `hono-dev-server` 插件与前端共用 Vite dev server，无需独立端口或反向代理。
- 生产用 `pnpm server:build` 构建 Node 服务，`pnpm server:start` 启动；前端静态产物会被复制到 `public/`，与接口同源。
- 环境用 `APP_ENV`（优先）/ `NODE_ENV` 判定；启动时按 `SEED_VERSION` 判定是否重建：版本一致时保留业务数据，版本变化时清表重建并重新播种。

## 自动路由注册

接口分发由 Hono 显式路由注册：每个 handler 用 `defineRoute({ method, path, handler })` 声明，`method` 与 `path` 是 URL 的唯一真源。在 `apps/web/server/api/` 下新增文件后，运行 `node server/generate-routes.mjs` 重新生成 `server/routes.generated.ts`（当前 169 个 handler / 128 个唯一路径）：

```ts
// server/api/system/tag/list.get.ts
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

export default defineRoute({
  method: 'GET',
  path: '/system/tag',
  handler({ query }) {
    return success(
      { items: [{ id: 1, name: String(query.keyword ?? '') }], total: 1 },
      'ok',
    );
  },
});
```

- 路径遵循 RESTful：`GET /system/tag` 列表、`POST /system/tag` 新增、`GET/PUT/DELETE /system/tag/:id` 详情/更新/删除；`/tree`、`/options`、`/stats` 等动作型或子资源路径单独声明。
- 文件名只用于组织源码，不决定 URL；同一路径的不同方法拆成不同文件。
- 注册器按路径 specificity 排序，静态路径优先于 `/:id` 动态段，避免详情接口抢占列表接口。
- `defineRoute` 只做请求适配、异常归一、统一信封、链路响应头与审计，不参与路由分发；可选的 `permission` 字段会写入接口权限注册表。

## 统一响应契约

所有接口固定返回 `{ code, data, message }`；业务失败 HTTP 仍是 200，由 `code` 区分。链路号与耗时通过响应头 `x-request-id` / `x-trace-id` / `x-response-time` 下发。

请求依次经过 `trace → timing → IP 规则 → 防抖 → 限流 → 租户 → 认证 → RBAC → MFA → 数据范围 → 审计` 中间件。RBAC 按 `method + path` 反查接口权限码，数据级权限支持 `all/custom/dept/self` 四种范围；未声明权限的存量接口默认放行，便于渐进收敛。

## 数据读写

SQLite 是唯一存储。DDL 单一真源是 `apps/web/server/utils/db/sqlite/schema.ts`（51 张表），生成 `server/db/schema.sql` 与 `server/db/schema-sql.generated.ts`；内置数据唯一真源是 `server/db/seed-data.sql`（含 53 个权限点）及其 generated 常量。`server/db-init.ts` 按 `SEED_VERSION = 12` 幂等初始化：版本一致时执行 `SCHEMA_SQL` 并保留业务数据，版本变化时先 DROP 再重建并播种。配置 / 元数据（报表数据集、图表组件、监控快照、配置面板、详情分组、字段标签、内置权限码）统一存于 `tb_app_data`，经 `readAppData<T>(key)` 读取；`utils/db/**` 不再内嵌记录型数据。

表结构参考 `backend/prisma/schema.prisma`：强类型业务列 + `data` JSON 兜底 + `tenant_id` + 软删除与审计字段，关联用显式外键声明（运行时关闭外键约束以兼容软删除与批量回灌），高频过滤字段建索引。业务读写统一走 `utils/db/**`，写入时同步刷新强类型列镜像。

## 基础能力模块

| 模块     | 实现位置与能力                                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| RBAC 权限 | `utils/db/permission.ts`、`middleware/rbac.ts`、`api/system/permission/**`、`api/system/user/[id]/roles.*`、`api/system/role/[id]/permissions.*`；用户 / 角色 / 权限三级关联，接口级 + 数据级校验 |
| 多级审批 | `utils/db/approval-template.ts`、`utils/db/approval-task.ts`、`utils/approval-advanced.ts`、`api/approval/**`；自定义节点与审批人来源（fixed / leader / role / initiator），串行与并行会签，待办 / 已办 / 通过 / 驳回 / 撤回 |
| 文件管理 | `utils/storage/**`、`utils/db/upload-session.ts`、`api/system/file/**`；上传、下载、分片上传（init / part / complete）、元数据与访问权限，本地落盘与内存后端可切换 |
| 定时任务 | `utils/scheduler/**`、`utils/db/job.ts`、`api/job/**`、`job-bootstrap.ts`；动态创建与启停、5 段 cron、参数与执行日志、防重入与超时中断、状态监控 |
| 接口文档 | `utils/openapi-generator.ts`、`utils/openapi-spec.ts`；`GET /openapi` 输出 OpenAPI 3.1，`GET /docs` 提供自包含交互页 |
| 统一日志 | `utils/db/request-log.ts`、`utils/db/error-log.ts`、`logging-setup.ts`、`api/system/*log*`、`api/log/search`；请求 / 审计 / 错误日志统一采集、分级检索，落库前复用服务端脱敏策略 |

## 接口文档与验证

`GET /openapi` 输出 OpenAPI 3.1 规范（169 operations / 128 unique paths），由生成器扫描 `server/api` 源码得到，不 import 或执行 handler；`GET /docs` 是自包含交互页，左侧按 tag 分组、右侧展示参数与错误码并支持在线调试，无外部 CDN 依赖。

- `pnpm build:web`：构建前端静态产物。
- `pnpm server:build` / `pnpm server:start`：构建并启动生产后端服务。
- `pnpm test:unit`：单测；服务端类型检查 0 错误、DDL 50/50 可执行、六个模块单测 63/63。
- `pnpm test:e2e`：Playwright 三引擎端到端验证。

更完整的表结构、字段类型映射与关联选型见 [数据库与架构设计](/DATABASE_DESIGN)。
