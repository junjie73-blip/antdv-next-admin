# 后端数据库设计说明书

> 适用范围：`apps/web/server`（Hono v4 + SQLite / db0 + node:sqlite）。
> 本文描述真实持久化架构，不涉及任何浏览器内拦截或快照数据。
> DDL 单一真源：`apps/web/server/utils/db/sqlite/schema.ts`；内置数据单一真源：`apps/web/server/db/seed-data.sql`。
> 字段建模范式对标 `backend/prisma/schema.prisma`：强类型列 + 显式关系 + 租户隔离 + 软删除 + 审计字段。

---

## 1. 设计总览

系统只有一种存储——SQLite 数据库文件（默认 `apps/web/.data/app.sqlite`，可用 `DB_FILE` 覆盖；生产默认 `app.production.sqlite`）。所有业务接口通过 `utils/db/**` 的仓储层读写，Hono 服务启动时由 `server/db-init.ts` 执行两份标准 SQL：`schema.sql`（DDL 幂等建表）+ `seed-data.sql`（内置数据）。运行时不再有任何数据生成器，内置数据的唯一真源就是这份 SQL。

表结构采用 **"强类型业务列 + JSON 兜底 + 显式关联"** 的混合模型，对标 Prisma schema 的关键范式：

| Prisma 写法 | 本项目实现 | 说明 |
| --- | --- | --- |
| `id String @id @default(uuid())` | `_pk TEXT PRIMARY KEY`（cuid2） | 物理主键不对外；对外契约仍是 number `id` |
| `@unique` | `biz_id TEXT UNIQUE` | 业务 id 唯一约束，同时是外键引用目标 |
| 强类型标量字段（`String` / `Int` / `Boolean` / `DateTime`） | `"username" TEXT` / `"deptId" REAL` / `"enabled" INTEGER` | 真实列，可 `WHERE`、`ORDER BY`、建索引 |
| `Json?` | `data TEXT NOT NULL`（JSON 编解码） | 承载未登记扩展字段，保证旧 handler 零回归 |
| `@relation` + 外键 | 4 张关联表 + `FOREIGN KEY ... REFERENCES <表>(biz_id)` | 显式关系建模，见 §3.3 |
| `tenant_id` + 行级隔离 | `tenant_id TEXT NOT NULL DEFAULT 'default'` | 多租户预留，由 `tenant-resolver` 注入上下文 |
| `is_deleted` / `deletedAt` | `deleted INTEGER DEFAULT 0` / `deleted_at TEXT` | 软删除，业务删除不物理抹除 |
| `createdAt` / `updatedAt` | `created_at` / `updated_at`（ISO TEXT） | 审计时间列，建索引支撑时间范围查询 |
| `@@index` / `@@unique` | `CREATE INDEX IF NOT EXISTS idx_...` | 高频过滤列 + 系统列自动建索引 |

**为什么保留 `data` JSON 列？** 对应 Prisma 的 `Json` 字段：它承载 36 张表里 319 个已登记字段之外的扩展数据，也是仓储层对外的业务真源。强类型列是它的"可查询投影"，写入时同步刷新。这样既获得 SQL 的索引/关系/可迁移性，又不破坏既有的 130 个 handler 的数组式读写语义。

---

## 2. 数据库设计时序图

### 2.1 启动建库与版本迁移时序

```mermaid
sequenceDiagram
    autonumber
    participant OP as 运维/启动脚本
    participant HN as Hono 服务 (.hono/server.mjs)
    participant DI as db-init.ts
    participant DB as SQLite(app.sqlite)

    OP->>HN: APP_ENV=production DB_FILE=/data/app.sqlite pnpm server:start
    HN->>DI: initializeDatabase()
    DI->>DB: getDb({ skipDdl: true }) 裸连接（不先建索引）
    DI->>DB: CREATE TABLE IF NOT EXISTS __meta
    DI->>DB: SELECT value FROM __meta WHERE key=seed_version
    alt 版本缺失或不一致（结构可能变化）
        DI->>DB: PRAGMA foreign_keys=OFF
        DI->>DB: DROP 全部实体表/关联表（旧骨架 → 新强类型列）
        DI->>DB: exec(SCHEMA_SQL)：51 张表 + 强类型列 + 索引 + 外键声明
        DI->>DB: exec(SEED_SQL)：BEGIN → 914 行 INSERT → 写 seed_version → COMMIT
        DB-->>DI: 新结构与内置数据就绪
    else 版本一致
        DI->>DB: exec(SCHEMA_SQL) 补建缺失索引（CREATE IF NOT EXISTS）
        DB-->>DI: 保留库内既有数据（跨重启不丢）
    end
    HN-->>OP: 服务就绪，接口开始对外
```

> **为何先读版本再建索引**：旧结构库没有强类型列，直接执行新 `CREATE INDEX ... ON tb_user("username")` 会报 `no such column`。因此 `getDb()` 支持 `skipDdl`，让 db-init 先判断是否需要 DROP 重建。
>
> `SEED_VERSION` 当前为 **11**（v10→v11 增加业务底座表；v9→v10 即本次"JSON 骨架 → 强类型列 + 租户 + 外键"升级）。`seed-data.sql` 由 `pnpm db:seed` 从完整库导出（`test/export-seed.spec.ts`），`_pk` 固定、`INSERT OR REPLACE` 幂等。

### 2.2 接口请求读写时序

```mermaid
sequenceDiagram
    autonumber
    participant C as 前端请求
    participant MW as Hono 中间件链
    participant API as defineRoute handler
    participant RT as runtime 适配
    participant CO as utils/db 仓储
    participant CL as collection Proxy
    participant DB as SQLite

    C->>MW: GET /api/system/user?pageNum=1
    MW->>MW: trace→timing→ip-rule→ddos→rate-limit→auth→mfa→data-scope→audit
    alt 命中拦截
        MW-->>C: HTTP 403/429 + {code,data,message}
    else 放行
        MW->>API: next()
        API->>RT: defineRoute 包装（Hono Context → ApiRouteInput）
        RT->>API: context（body/query/params/headers, tenantId）
        API->>CO: USER_DB.filter(...)
        CO->>CL: defineCollection 代理数组操作
        CL->>DB: SELECT _pk,biz_id,tenant_id,<强类型列>,data FROM tb_user WHERE deleted=0
        DB-->>CL: 行集（强类型列 + data JSON）
        CL-->>CO: 以 data JSON 反序列化为业务对象（零语义回归）
        CO-->>API: 分页后的 records
        API-->>RT: success(envelope)
        RT-->>C: HTTP 200 + x-request-id/x-trace-id/x-response-time
    end
```

> 写入路径（`insert` / `update`）由 `SqliteStore` 同步刷新强类型列：`data` JSON 仍然是业务真源，强类型列是可查询镜像，两者在同一条 SQL 语句内原子更新。

### 2.3 实体关系图（E-R）

```mermaid
erDiagram
    TB_USER ||--o{ TB_USER_DEPT : "user_id → biz_id"
    TB_DEPT ||--o{ TB_USER_DEPT : "dept_id → biz_id"
    TB_USER ||--o{ TB_USER_ROLE : "user_id → biz_id"
    TB_ROLE ||--o{ TB_USER_ROLE : "role_id → biz_id"
    TB_USER ||--o{ TB_USER_POST : "user_id → biz_id"
    TB_POST ||--o{ TB_USER_POST : "post_id → biz_id"
    TB_ROLE ||--o{ TB_ROLE_MENU : "role_id → biz_id（menu_id 无实体表）"
    TB_APPROVAL ||--o{ TB_APPROVAL_INSTANCE : "contains"
    TB_APPROVAL_GROUP ||--o{ TB_APPROVAL_INSTANCE : "groups"

    TB_USER {
        TEXT _pk PK "cuid2 物理主键"
        TEXT biz_id UK "对外 number id，外键引用目标"
        TEXT tenant_id "租户隔离，默认 default"
        TEXT username "强类型列，可索引"
        REAL deptId "强类型列，指向 TB_DEPT.biz_id"
        TEXT roles "JSON 列（string[]）"
        TEXT data "完整业务对象 JSON 兜底"
        INT deleted "软删除标记"
    }
    TB_ROLE_MENU {
        TEXT _pk PK
        TEXT tenant_id
        TEXT role_id FK "→ TB_ROLE.biz_id"
        TEXT menu_id "菜单即权限，代码常量无实体表"
        TEXT payload "JSON 扩展"
        INT deleted
    }
```

> 说明：菜单（`GET /api/menus`）的种子是代码中的常量数组，不落实体表；`tb_role_menu` 表达"角色被授予哪些菜单权限"的授权关系，`menu_id` 因此不建外键。其余 3 张关联表的两端都有实体表，均声明了 `FOREIGN KEY`。

---

## 3. 表结构设计

### 3.1 通用系统列（所有实体表一致）

| 列 | 类型 | 约束 | 用途与选型依据 |
| --- | --- | --- | --- |
| `_pk` | TEXT | PRIMARY KEY | 物理主键，cuid2 生成。对标 Prisma `@id @default(uuid())`：不外露、抗枚举、便于多库合并。 |
| `biz_id` | TEXT | **UNIQUE** + INDEX | 对外业务 id 的文本形态。历史契约 `id` 是 number，单独存 `biz_id` 可在不改前端契约的前提下平滑演进；`UNIQUE` 使其可安全作为外键引用目标（对标 Prisma `@unique`）。 |
| `tenant_id` | TEXT | NOT NULL DEFAULT `'default'`, INDEX | 租户隔离。对标 Prisma schema 的 `tenant_id`：当前单租户部署填 `default`，多租户时由 `tenant-resolver` 中间件注入并按此列过滤。 |
| `data` | TEXT | NOT NULL | 整行业务数据的 JSON（对标 Prisma `Json`）。业务真源：对外返回、筛选、分页都基于它，字段增删零 DDL。 |
| `deleted` | INTEGER | DEFAULT 0, INDEX | 软删除标记（对标 `is_deleted`）。所有业务删除都不物理抹除。 |
| `deleted_at` | TEXT | nullable | 删除时间，与 `deleted` 配套用于审计与数据恢复。 |
| `created_at` | TEXT | NOT NULL, INDEX | 创建时间（ISO 字符串），支撑时间范围查询与列表默认排序。 |
| `updated_at` | TEXT | NOT NULL | 更新时间，供乐观锁与同步场景使用。 |

### 3.2 强类型业务列（对标 Prisma 标量字段）

`schema.ts` 的 `ENTITY_FIELDS` 登记了 36 张表共 **319 个字段**（从完整库全量提取）。`entityDdl()` 按类型生成真实列：

| 字段 kind | SQL 类型 | 编码规则 | 典型字段 |
| --- | --- | --- | --- |
| `text` | TEXT | 字符串原样写入 | `username`、`nickname`、`email`、`status` 之外的枚举名 |
| `real` | REAL | 数值原样写入 | `id`、`deptId`、`sortOrder`、`timeoutHours` |
| `integer` | INTEGER | boolean → 1/0；数值原样 | `enabled`、`autoAction` 布尔位 |
| `json` | TEXT | `JSON.stringify` 写入，读取时 `JSON.parse` | `roles`、`menuIds`、`userIds`、`value`（混合类型） |

**命名与保留字**：列名与业务对象字段名一致（camelCase），并用双引号包裹，规避 `group` / `values` / `key` / `type` 等 SQL 保留字。这与 Prisma `@@map` 的"模型字段名与数据库列名解耦"思路一致——这里直接让两者同名，省去映射层。

**索引策略**（对标 `@@index`）：
- 系统列自动建：`idx_<table>_deleted`、`idx_<table>_biz`、`idx_<table>_created`、`idx_<table>_tenant`；
- 高频过滤字段自动建：`status`、`deptId`、`type`、`username`、`roleId`、`userId`、`applicantId`、`assigneeId`。

**核验**：`schema.ts` 零 import，可直接被 Node 原生 type-strip 加载；`ALL_DDL` 在内存库执行 **41/41 通过**。

### 3.3 关联表设计（4 张，显式外键）

| 关联表 | 左键 | 右键 | 外键 | 语义 |
| --- | --- | --- | --- | --- |
| `tb_user_dept` | user_id | dept_id | 两端 → `tb_user(biz_id)` / `tb_dept(biz_id)` | 用户 ↔ 部门 |
| `tb_user_role` | user_id | role_id | 两端 → `tb_user(biz_id)` / `tb_role(biz_id)` | 用户 ↔ 角色 |
| `tb_user_post` | user_id | post_id | 两端 → `tb_user(biz_id)` / `tb_post(biz_id)` | 用户 ↔ 岗位 |
| `tb_role_menu` | role_id | menu_id | 左键 → `tb_role(biz_id)` | 角色 ↔ 菜单权限（菜单无实体表） |

关联表列：`_pk`、`tenant_id`、左键、右键、`payload`（JSON 扩展）、`deleted`、`deleted_at`、`created_at`；对左右键、删除标记、租户各建索引。DDL 中的外键形如：

```sql
FOREIGN KEY ("role_id") REFERENCES tb_role(biz_id) ON DELETE NO ACTION
```

`ON DELETE NO ACTION` 对应 Prisma 的默认引用动作：业务删除一律软删除（`deleted=1`），不触发级联。

**为什么运行时 `PRAGMA foreign_keys = OFF`？** 与 Prisma 默认强制外键不同，这里选择"DDL 声明关系、应用层维护完整性"，理由：
1. **软删除语义**：外键无法表达"逻辑上已解除但物理保留"，独立关联表 + `deleted` 列天然支持；
2. **批量重放**：`SEED_SQL` 按表分组回灌 914 行，关闭强制可避免父表/子表插入顺序耦合；
3. **仓储一致性**：所有读写统一经 `DataStore.link/unlink/links` 与 `linkDef()`，关系完整性在应用层校验，与 `data` JSON 的写入处于同一事务边界。

> 这 4 张关联表已灌入真实关系数据：**用户-部门 50 条、用户-角色 36 条、角色-菜单 25 条**（用户-岗位当前源数据为空）。关系从旧 `data` JSON 中的 `deptId` / `roles` / `menuIds` / `userIds` 派生，历史数据无丢失。

### 3.4 元数据表

`__meta`：仅 `key` / `value` 两列，存 `seed_version`。`initializeDatabase()` 比对常量 `SEED_VERSION`（当前 **11**）：不一致时 DROP 全部业务表并按新 DDL 重建、回灌 `SEED_SQL`；一致时零写操作保住跨重启数据。

### 3.5 业务底座模块表（新增）

| 表 | 关键业务字段 | 用途 |
| --- | --- | --- |
| `tb_permission` | code / name / module / type / resource / action / scope / status / sortOrder | RBAC 权限点，用户→角色→权限三级关联 |
| `tb_role_permission` | role_id → tb_role(biz_id)、permission_id → tb_permission(biz_id) | 角色-权限关联（外键声明） |
| `tb_approval_template` | name / code / status / mode / nodes(JSON) / owner / version | 自定义审批流程模板，支持串行/并行节点 |
| `tb_approval_task` | recordId / nodeId / assignee / status / action / round / step | 审批待办/已办任务，按审批人隔离 |
| `tb_job` | code / handler / cron / params(JSON) / enabled / status / overlap / timeoutMs / nextRunAt | 定时任务定义 |
| `tb_job_run` | jobId / trigger / status / startedAt / finishedAt / durationMs / error | 任务执行日志与状态监控 |
| `tb_upload_session` | uploadId / totalChunks / uploadedChunks(JSON) / storageKey / status | 分片上传会话 |
| `tb_request_log` | traceId / method / path / status / code / level / actor / durationMs | 全链路请求日志（含脱敏摘要） |
| `tb_error_log` | traceId / level / code / message / stack / source | 错误异常日志 |

所有新表沿用统一系统列（`_pk` / `biz_id` / `tenant_id` / `data` / 软删除 / 审计时间），索引由 `entityDdl()` 自动生成；高频过滤列（code / traceId / jobId / recordId / assignee / action）已加入自动索引集合。

---

## 4. 数据迁移与历史数据无丢失

- **迁移路径**：旧库是"统一骨架 + data JSON"结构。`.tmp-migrate-seed.mjs` 读取完整库，把每个 `data` JSON 按 `ENTITY_FIELDS` 展开为强类型列，同时保留原始 `data`，并从业务字段派生 4 张关联表的真实关系行，生成新 `seed-data.sql`（914 行）。
- **去重说明**：旧库存在重复播种导致的重复 `biz_id`（如 `tb_user` 101 行但仅 51 个不同 `biz_id`）。新结构 `biz_id UNIQUE` + `INSERT OR REPLACE` 自动去重，最终落库 51 个用户、18 个部门。
- **无丢失保证**：`SEED_VERSION` 变更走"DROP → 重建 → 事务内回灌 → 写版本号"，任何中途失败版本戳都不会写入，下次启动重做；版本一致时完全不触碰既有行。
- **写操作持久化**：新增/编辑/删除经 `DataStore` 落到 SQLite，强类型列与 `data` JSON 在同一条 SQL 内原子更新；软删除不物理抹除。已在 dev/prod 双模式与旧库升级路径验证。
- **配置 / 元数据统一入库**：报表数据集、图表组件、监控快照、配置面板与默认值、详情分组、字段标签、内置权限码共 8 组数据统一存于 `tb_app_data`（`biz_id` = key，`data` = JSON），由 `server/db/app-data.json` 作为真源、`server/patch-seed-app-data.mjs` 生成 seed INSERT。`utils/db/**` 不再内嵌任何记录型数据字面量，全部经 `readAppData<T>(key)` 读取；部门 / 角色 / 上传人 / 内置权限码等选项从对应实体表派生。

---

## 5. 可扩展性与约定

1. **加强类型字段**：在 `ENTITY_FIELDS[table]` 登记 `{ name, kind }`，重新生成 `schema.ts` → `schema.sql` → `SEED_SQL`，并把 `SEED_VERSION` +1。旧库启动自动重建。
2. **加表**：在 `ENTITY_TABLES` 登记表名，`entityDdl()` 自动生成表、系统列、强类型列、索引；在对应 `utils/db/` 文件用 `defineCollection` 声明仓储。
3. **加关系**：在 `LINK_TABLES` 登记 `{ table, left, right, leftRef, rightRef }`（`*Ref` 为目标实体表，无实体表传 `null`），外键与索引自动生成。
4. **查询能力**：当前筛选/分页在仓储层用 JS 过滤 + `paginateList()`（不下推 SQL）。强类型列已就绪，后续可把高频条件平滑下推到 SQL `WHERE`，调用方无需改动。
5. **软删除铁律**：业务删除一律 `deleted=1`，物理 `DROP TABLE` 只允许出现在 `db-init.ts` 基于版本的重建流程中。

---

## 6. 业务底座模块（2026-11-27 新增）

在强类型表结构之上补齐六大基础能力，共新增 **39 个 RESTful 接口**，路由总数 130 → **169**；全部通过 `defineRoute` 声明式注册，路由清单由 `generate-routes.mjs` 自动生成。

### 6.1 RBAC 权限管理
- 三级关联：用户 → 角色 → 权限点（`tb_user_role` / `tb_role_permission`），权限点落 `tb_permission`，53 条内置权限点由 `BUILTIN_PERMISSIONS` 灌入种子。
- 接口级：`defineRoute({ permission })` 声明权限码，模块求值即注册到 `permission-registry.ts`，全局 `rbacMiddleware` 按 method + path 反查拦截（未声明的接口保持放行，存量 130 个 handler 零回归）；路径参数（`/system/user/:id/roles`）正则匹配，静态优先。
- 数据级：`data-scope.ts::filterByDataScope()` 支持 all / custom / dept / self 四档，按 owner 与部门集合过滤。
- 接口：`/system/permission` CRUD + tree、`/system/user/:id/roles` 查询与分配、`/system/role/:id/permissions` 查询与分配。

### 6.2 多级审批流程
- 流程模板 `tb_approval_template.nodes` 描述自定义节点（审批人来源 fixed / leader / role / initiator、模式 serial / parallel、时限）；并行节点共用 step 实现会签汇聚（一票否决、全部通过才流转）。
- 审批任务 `tb_approval_task` 按审批人隔离待办/已办；`withdrawApproval()` 支持发起人撤回（当前轮 pending 节点置 skipped，单据转 withdrawn）；保留原有 round 轮次、驳回重提、超时自动审批。
- 接口：`/approval/template` CRUD + options、`/approval/todo`、`/approval/done`、`/approval/mine/withdraw`。

### 6.3 文件管理
- 存储抽象 `utils/storage/`：`StorageBackend` 接口 + 本地磁盘 / 内存两种实现，`STORAGE_DRIVER=local|memory` 切换；本地落盘做路径穿越防护与原子写；对象存储只需实现同一接口即可接入。
- 真实 multipart 解析（`defineRoute` 的 `context.files`），支持二进制上传、下载（base64 + 文件名/类型/大小）、分片上传 init/part/complete（会话落 `tb_upload_session`，分片按序合并）。
- 访问控制 `canAccessFile()`：owner 或管理员放行；接口另有 `FILE_*` 权限码兜底。
- 接口：`/system/file/upload-binary`、`/system/file/:id/download`、`/system/file/chunk/*`、`/system/file/storage`。

### 6.4 定时任务调度
- 自研轻量 cron 解析（5 段，支持 `*`、`,`、`-`、`*/n`，零新依赖）；任务定义 `tb_job` + 执行日志 `tb_job_run`。
- 调度器每秒 tick，进程内 `runningIds` + `overlap`（skip/queue/allow）防重复执行，`AbortController` 超时控制，异常不中断主循环；内置 heartbeat / cleanup / refresh 三个 handler。
- 启动挂载：`job-bootstrap.ts::startJobScheduler()`，生产 `index.ts` 与 dev `vite.config.ts` 各调用一次（幂等）。
- 接口：`/job` CRUD、启停、手动执行、执行日志（按任务/全局）、监控 metrics、handler 列表。

### 6.5 Swagger 交互式文档
- `utils/openapi-generator.ts` 扫描 `server/api/**/*.ts`，从 `defineRoute` 提取 method/path/permission、从 JSDoc 提取描述/标签/示例，生成 OpenAPI 3.1 规范：**169 个 operation / 128 个唯一 path**（一个 path 下可挂多个 method）。
- 错误码来自 `contracts/codes.ts::CODE_CATALOG`，每个 operation 输出 200/400/401/403/404/429/500 响应；版本号取 `package.json`。
- `/docs` 为自包含交互式页面（按 tag 分组、参数/响应/错误码表、在线调试），**不依赖外网 CDN**；`/openapi` 输出规范原文。

### 6.6 统一日志
- `runtime.ts` 在每个请求结束产生结构化事件（traceId、方法、路径、状态码、业务码、耗时、账号、脱敏请求/响应摘要），异常时额外产出错误事件。
- `logging-setup.ts::installLogHooks()` 注入钩子：请求日志按采样策略写 `tb_request_log`，错误日志无条件写 `tb_error_log`（保留堆栈）；脱敏复用 `masking.ts`，日志写失败不影响主链路。
- 接口：`/system/request-log` + stats、`/system/error-log` + stats、`/system/log/search` 跨表统一检索。审计日志（`tb_security_audit` / `auditMiddleware`）保持独立，不与请求日志混用。

### 6.7 验证基线
- 六大模块新增单测 63 条（rbac 10 / approval 8 / file-storage 9 / scheduler 13 / openapi 7 / logging 14 / db-strong-typing 2 中新增部分），web 全量 **180/181**（唯一存量失败 `request.spec.ts:103`）。
- 服务端类型检查 0 错误；Hono build 成功（1.4mb）；DDL 50/50；种子重放含 53 条内置权限点。
- prod 冒烟：模块接口 18/18、写操作闭环（权限点/任务增改删 + 手动执行）、RBAC 越权 403、全量 GET 66/66。
- dev 冒烟：页面/health/docs 200，权限点/任务/请求日志/待办接口均 200。
