# 更新日志 / Changelog

本文件是**仓库级总账**：按版本顺序记录每一次可感知的变更，面向「想知道这个仓库演进到哪一步」的读者。

项目内的日志分三层，各司其职：

| 位置 | 定位 | 维护方式 |
| --- | --- | --- |
| 本文件 `CHANGELOG.md` | 仓库级总账，跨包、跨版本的完整时间线 | 手工维护，与版本对齐 |
| `packages/*/CHANGELOG.md`、`apps/*/CHANGELOG.md` | 各包发版成品，含 changeset 原文 | `pnpm version`（changesets）自动生成，**不要手改** |
| `docs/{zh/,}guide/other/changelog.md` | 文档站的发版摘要与待发布清单 | 手工维护，只写「现在到哪了」 |

提交信息遵循 Angular 规范，版本号遵循 SemVer；`[Unreleased]` 段落里的条目尚未走 `pnpm version`，因此没有版本号。

---

## [Unreleased]（0.2.0 之后，2026-11-14 ~ 2026-11-29）

> 当前工作区：35 个 `@antdv/*` 包版本为 `0.2.0`，新增的 `@antdv/ai-tools` 为 `0.1.0`（尚未参与锁步）。`.changeset/` 无待发布登记，以下 10 个提交尚未发版。

### 🚀 Features

- **后端全量迁移至 Hono v4 + 原生 SQLite**（[76a53ccc](https://github.com/junjie73-blip/antdv-next-admin/commits/76a53ccc)，2026-11-29）
  - 移除 Nitro 与 `apps/backend-mock`，服务端在 `apps/web/server` 以 Hono 重建
  - 169 个 handler 统一 `defineRoute` 声明，自动扫描生成显式路由清单（静态路径优先）
  - `schema.sql` / `seed-data.sql` 成为唯一数据真源（`SEED_VERSION=11`），强类型列 + `biz_id` 外键 + `tenant_id` + 软删除 / 审计字段
  - 全量 RESTful 化（`GET/POST /X`、`GET/PUT/DELETE /X/:id`），前端 API 同步
  - 13 个中间件 + 接口级 RBAC + 数据级权限过滤；补齐 RBAC、多级审批、文件存储、任务调度、OpenAPI/Swagger、统一日志六大模块
  - `server/` 扁平化：`api` / `contracts` / `db` / `middleware` / `utils` 同级
  - 前端适配 TanStack 生态：`BasicForm` / `BasicTable` 对接 `@tanstack/vue-form`、`vue-table` v9；`request` 集成 `vue-query` / `vue-store`，新增 `useRequestQuery` / `useRequestMutation` / `unwrapEnvelope`
  - 修复 `BasicTable` 数组单元格递归更新、固定列 hover 半透明穿透
- **新增安全中心模块与 AI 工具包子包**（[ea477c6a](https://github.com/junjie73-blip/antdv-next-admin/commits/ea477c6a)，2026-11-25），替换原工作流相关功能；新增 `packages/ai-tools`
- **新增项目管理相关 Mock API 与 UI 组件导出**（[d6c52d23](https://github.com/junjie73-blip/antdv-next-admin/commits/d6c52d23)，2026-11-24）
- **重构后端 Mock 为 web 内置独立模块并新增大量接口**（[504c6549](https://github.com/junjie73-blip/antdv-next-admin/commits/504c6549)，2026-11-25）：认证、AI、审批、安全、系统管理等接口，新增契约层与中间件
- **重构后端存储为单一 SQLite 实现并移除内存存储**（[fb63200d](https://github.com/junjie73-blip/antdv-next-admin/commits/fb63200d)，2026-11-19）：ID 生成改为库内 `max+1`、新增生产环境保护中间件、记录详情改抽屉、新增登录时段问候
- **后端 Mock 改为 SQLite 持久化并移除前端 Mock 数据**（[74842f6b](https://github.com/junjie73-blip/antdv-next-admin/commits/74842f6b)，2026-11-18）：真实 CRUD 与分页、移除 `@faker-js/faker`、新增确定性随机数工具

### 🐛 Bug Fixes

- **修复 `vite preview` 被 Nitro 插件拦截导致无法启动**（[ee45bf0f](https://github.com/junjie73-blip/antdv-next-admin/commits/ee45bf0f)，2026-11-26）
- **处理接口返回 `null` 时的异常，并添加 Vercel API 代理**（[51e9a4f2](https://github.com/junjie73-blip/antdv-next-admin/commits/51e9a4f2)，2026-11-25）

### ♻️ Code Refactoring

- **重构审批逻辑，新增驳回重提**（[24b264f5](https://github.com/junjie73-blip/antdv-next-admin/commits/24b264f5)，2026-11-25）：发起人可对被驳回单据重新提交；审批列表补充处理权限字段；菜单树移除错误态过滤；修复表格操作栏与表头样式

### 🧹 Chores

- **启用生产环境的 Mock 数据**（[c8bbe3d4](https://github.com/junjie73-blip/antdv-next-admin/commits/c8bbe3d4)，2026-11-25）

---

## 0.2.0 (2026-11-14)

35 个成员包在同一轮 `changeset version` 中锁步抬到 `0.2.0`；本轮消费的 changeset 为 `common-ui-selection-hover-tokens`、`design-source-block-restore`、`type-check-gate-chain`。

### 🚀 Features

- **新增 AI 聊天组件与多个 UI 组件、类型定义**（[bf4c9c09](https://github.com/junjie73-blip/antdv-next-admin/commits/bf4c9c09)）：`apps/backend-mock` 新增 AI 对话、企业 AI 资源、工作流实例等接口；补齐验证码日志、客户端日志、系统配置、记录详情、监控快照等接口
- **`common-ui` 选中态与 hover 态改吃主题 token**，不再写死调色板（[d77ddc4d](https://github.com/junjie73-blip/antdv-next-admin/commits/d77ddc4d)）

### 🐛 Bug Fixes

- **找回被重构提交整段删掉的 `@source` 名单**（[ed874ea3](https://github.com/junjie73-blip/antdv-next-admin/commits/ed874ea3)）：漏登记的 10 个包不再出现「组件渲染出来但工具类一条不生成」；同步修正两处不稳定 e2e 用例
- **打通被 turbo 依赖图掩盖的四个包的类型检查**（[433d9225](https://github.com/junjie73-blip/antdv-next-admin/commits/433d9225)）

### 🧹 Chores

- 更新类型定义文件（[574bedbd](https://github.com/junjie73-blip/antdv-next-admin/commits/574bedbd)）
- 格式化代码缩进并修复变量名冲突（[60c03e8d](https://github.com/junjie73-blip/antdv-next-admin/commits/60c03e8d)）

---

## 0.1.0 (2026-10-23)

第一次完整跑通 `changeset version`：消费 38 条 changeset（18 条含 `minor`、20 条纯 `patch`），34 个成员各生成一份 `CHANGELOG.md`，锁步落到 `0.1.0`。本轮是 monorepo 改造的收口。

### 🚀 Features

- **`BasicForm` 逻辑拆为独立 hooks 与 helpers**，对外接口保持不变（[c1e90202](https://github.com/junjie73-blip/antdv-next-admin/commits/c1e90202)）
- **新增 `PageHeader` 与 `PageToolbar` 通用页面组件**（[e1f5571d](https://github.com/junjie73-blip/antdv-next-admin/commits/e1f5571d)）
- **认证页重构为整屏左右分栏并新增品牌徽章**（[2f1a2332](https://github.com/junjie73-blip/antdv-next-admin/commits/2f1a2332)）
- 统一圆角单位为 `rem` 并适配移动端布局（[071dad02](https://github.com/junjie73-blip/antdv-next-admin/commits/071dad02)）
- 新增中英双语 VitePress 文档站，独立走 GitHub Actions 部署 Pages（[f740d138](https://github.com/junjie73-blip/antdv-next-admin/commits/f740d138)）
- 重构多语言支持，实现菜单与界面文案国际化（[8e9e0662](https://github.com/junjie73-blip/antdv-next-admin/commits/8e9e0662)）
- 新增大量通用 UI 组件并重构组件导出路径（[756a1c91](https://github.com/junjie73-blip/antdv-next-admin/commits/756a1c91)）
- 引入 shadcn-vue 组件及相关工具库（[5f1b2680](https://github.com/junjie73-blip/antdv-next-admin/commits/5f1b2680)）
- 使用文件约定式路由（[9645b85d](https://github.com/junjie73-blip/antdv-next-admin/commits/9645b85d)）

### ♻️ Code Refactoring

- 移除 `antdv-next` 依赖，迁移至 shadcn-vue 等新 UI 栈（[39841167](https://github.com/junjie73-blip/antdv-next-admin/commits/39841167)）
- 全局圆角基准从 `8px` 调整为 `16px`，统一组件尺寸逻辑（[54d880b0](https://github.com/junjie73-blip/antdv-next-admin/commits/54d880b0)）
- 重构权限与组件导出，业务组件移入 `ui-kit`（[340f6925](https://github.com/junjie73-blip/antdv-next-admin/commits/340f6925)）
- 重构项目结构并统一导入路径（[f64fc3ac](https://github.com/junjie73-blip/antdv-next-admin/commits/f64fc3ac)）
- 统一主色令牌并移除 antd 兼容层依赖（[51944462](https://github.com/junjie73-blip/antdv-next-admin/commits/51944462)）
- **HTTP 层独立成 `@antdv/request` 子包**（[a5813f08](https://github.com/junjie73-blip/antdv-next-admin/commits/a5813f08)）
- 新增 `enums` 与 `utils` 子包，缓存键词汇统一（[7caa5671](https://github.com/junjie73-blip/antdv-next-admin/commits/7caa5671)）
- `shared` 拆成 `cache` / `color` / `constants` / `utils` 四个目录与 store 出口（[f18494c7](https://github.com/junjie73-blip/antdv-next-admin/commits/f18494c7)）
- `design` 拆成 `token` 与 `css` 两个二级目录（[3357346d](https://github.com/junjie73-blip/antdv-next-admin/commits/3357346d)）
- `loading-ui`、`scrollbar-ui` 并入 `common-ui`（[381d1130](https://github.com/junjie73-blip/antdv-next-admin/commits/381d1130)）
- 可复用子包收拢进 `packages/core` 分层树（[9d3fd8fc](https://github.com/junjie73-blip/antdv-next-admin/commits/9d3fd8fc)）
- 优化代码结构与导入顺序，规范组件导出格式（[d8fa7612](https://github.com/junjie73-blip/antdv-next-admin/commits/d8fa7612)）
- composable 迁移到独立包（[abfe7307](https://github.com/junjie73-blip/antdv-next-admin/commits/abfe7307)）

### 🐛 Bug Fixes

- 修掉抽屉被误关与蒙层双次关闭，`Divider` 角色对齐 antd（[bfc09ee2](https://github.com/junjie73-blip/antdv-next-admin/commits/bfc09ee2)）
- 修复打包问题（[6c9b2b58](https://github.com/junjie73-blip/antdv-next-admin/commits/6c9b2b58)）
- 修复菜单折叠问题（[9e3c4231](https://github.com/junjie73-blip/antdv-next-admin/commits/9e3c4231)）

### 📝 Documentation

- 发版台账与链路描述同步到 0.1.0 的实际状态（[62fde892](https://github.com/junjie73-blip/antdv-next-admin/commits/62fde892)）
- 更新文档中的包路径引用（[714aa8f9](https://github.com/junjie73-blip/antdv-next-admin/commits/714aa8f9)）

### ⚙️ CI / Build

- 修改 pnpm 版本（[0b69aff0](https://github.com/junjie73-blip/antdv-next-admin/commits/0b69aff0)）

---

## 0.0.3 (2026-09-25)

- 打 tag `v0.0.3`（→ `de5f7b14`），提交说明 `chore(release): 0.0.3`
- 该版本之后到 `0.1.0` 之间没有 tag：那段是 monorepo 改造期，未走完整的 `version` + `tag` 流程
- 同期存在一个误操作产生的 `vnull` tag（→ `3d54de9b`，2026-09-25，提交说明「📦 准备提交」），不参与任何构建或发布逻辑

---

## 0.0.1 / 0.0.0 (2026-06-05)

仓库早期用 [standard-version](https://github.com/conventional-changelog/standard-version) 生成的历史。以下内容自原文件保留，已去除原文件中重复出现两次的 `0.0.0` 段落。

### 📝 Documentation

- ✏️ 部署文档（[a697d6c](https://github.com/junjie73-blip/antdv-next-admin/commits/a697d6c2cafd630ed25d0412fd4053220dd42f66)）
- ✏️ 更换仓库地址（[d4cad87](https://github.com/junjie73-blip/antdv-next-admin/commits/d4cad87988a164e448812b0d3557ec06b14b90a3)）
- ✏️ 完善文档（[549822a](https://github.com/junjie73-blip/antdv-next-admin/commits/549822a863e8a55d6ca68594cad5245156a88fe7)）

### 🐛 Bug Fixes

- 🐛 更换运行脚本（[7c4e38b](https://github.com/junjie73-blip/antdv-next-admin/commits/7c4e38babbaa66ccd93b80e9144efa8aafddb073)）
- 🐛 修改包管理器（[6f6058e](https://github.com/junjie73-blip/antdv-next-admin/commits/6f6058e233c1eacde2c0ff825410107800c0e9f9)）
- 🐛 GitHub action 版本（[91bbfbb](https://github.com/junjie73-blip/antdv-next-admin/commits/91bbfbb3e207d3335024db25bd192b09375cf9b0)）

### 🚀 Features

- ✨ 完善系统管理模块与 PWA 支持（[ed37862](https://github.com/junjie73-blip/antdv-next-admin/commits/ed378621808403512f8ff2eb54730fd95c6c335b)）
- 🎸 初始化项目基础架构和核心功能模块（[4ee3def](https://github.com/junjie73-blip/antdv-next-admin/commits/4ee3def1edfff36e9048a600c2d3fd99a0f5b5b5)）
- 🎸 完成基本内容和文档编写（[d01d91c](https://github.com/junjie73-blip/antdv-next-admin/commits/d01d91ca3ee973deb01619c391a7fcb6dcadbd43)）

### 💅 Styles

- 🎨 修复 scroll drawer 组件代码格式问题（[a9a8761](https://github.com/junjie73-blip/antdv-next-admin/commits/a9a8761f1cf6c7153d08d5647ec0e15869c7a996)）

### ♻️ Code Refactoring

- 💡 更换部署脚本（[2663651](https://github.com/junjie73-blip/antdv-next-admin/commits/26636518f0b8459526edbf59d181009d7a9ac96d)）
- 💡 修改 action 脚本（[f7eae74](https://github.com/junjie73-blip/antdv-next-admin/commits/f7eae748d9304f9bb8f93c020c2032a2342d0bdc)）
- 💡 deploy update（[fd7b6c7](https://github.com/junjie73-blip/antdv-next-admin/commits/fd7b6c73906ba3896f7fda3749e1d3856ef6ab28)）
- 💡 deploy update（[9a176c7](https://github.com/junjie73-blip/antdv-next-admin/commits/9a176c7d1487171b5ca9965a2ad0383611b48295)）
- 重构请求层，替换 axios 为 alova，优化项目结构（[1eafeec](https://github.com/junjie73-blip/antdv-next-admin/commits/1eafeecd055c1b3cd198adc9613c1567ed0972d6)）

---

## 版本与 tag 现状（2026-12-01 核对）

| 项 | 状态 |
| --- | --- |
| 各包版本 | 35 个包 `0.2.0`；`@antdv/ai-tools` 为 `0.1.0`（新增包，尚未参与 `fixed` 锁步） |
| 根 `package.json` | `0.1.0`（非 workspace 成员，changesets 不维护，需手工对齐） |
| 本地 tag | 仅 `v0.0.3`、`vnull`；`0.1.0` 与 `0.2.0` **均未打 tag** |
| `.changeset/` | 仅剩 `config.json`，无待发布登记 |
| 待发布 | 上述 `[Unreleased]` 段落的 10 个提交；发版前需先 `pnpm changeset` 补登记 |

发版流程见 `docs/zh/guide/other/changelog.md`。
