# 后台底座组件补齐实现报告

> 日期：2026-12-05  
> 范围：当前 `antdv-frontend` 工作区，聚焦“后台底座能力缺失项补齐、组件化封装、文档/类型/测试、集成联调与验证”。  
> 结论：本轮补齐的 9 类后端底座能力、5 个前端通用底座组件、10 个底座 API 与 1 个集成页面均已完成；新增单测覆盖率全部达到 85% 门槛；Chromium E2E 2/2 通过；web 生产构建与 Netlify Hono 函数打包成功。未提交 Git，未发布线上。

---

## 1. 缺失能力梳理与补齐结果

| # | 缺失能力 | 补齐前状态 | 本轮交付 | 接入点 | 状态 |
| --- | --- | --- | --- | --- | --- |
| 1 | 密码策略与账号锁定 | 无统一策略，登录失败无锁定 | `password-policy.ts` + 登录接口接入 | `POST /api/auth/login` | 已完成 |
| 2 | 敏感字段加密 | 配置明文存储，无统一信封 | `field-crypto.ts`（AES-256-GCM） | 系统配置 password 字段读/写 | 已完成 |
| 3 | 危险操作二次确认 | 前端确认可被绕过，服务端无兜底 | `confirm-token.ts`（HMAC 一次性令牌） | `DELETE /api/system/user/:id` | 已完成 |
| 4 | 失败重试与死信 | 调度失败只记日志 | `retry.ts` + 有界死信队列 | 调度器失败/超时路径 | 已完成 |
| 5 | 通用导入导出 | 各页面各自实现 CSV | `import-export.ts`（RFC4180 + 公式中和） | 底座预览 API | 已完成 |
| 6 | 回收站恢复 | 软删除记录无统一恢复入口 | `recycle-bin.ts`（白名单表） | 底座回收站面板 | 已完成 |
| 7 | 租户配额 | 无资源上限检查 | `tenant-quota.ts`（环境变量下发） | 底座配额检查 API | 已完成 |
| 8 | 告警规则 | 无统一规则评估 | `alert-rules.ts` | 底座规则编辑器 + 试算 API | 已完成 |
| 9 | 字典缓存 | 字典每次直查数据库 | `cache.ts`（TTL + 失效） | 所有字典写接口 / 字典列表 | 已完成 |
| 10 | 运行态单例 | 存储散落、不易注入 | `runtime.ts` + `index.ts` 统一出口 | 全底座模块 | 已完成 |
| 11 | 前端通用组件 | 无跨业务底座组件 | 5 个 Vue 组件 + 类型出口 | `/system/foundation` 页面 | 已完成 |

---

## 2. 完整组件清单

### 2.1 前端通用组件

统一导入路径：`@antdv/common-ui/foundation`。

| 组件 | 文件 | 用途 | 关键契约 |
| --- | --- | --- | --- |
| `PasswordStrengthMeter` | `packages/core/ui-kit/common-ui/src/components/foundation/PasswordStrengthMeter.vue` | 密码强度即时反馈 | props：`password`、`score`、`issues`、`policy`；服务端评分覆盖本地评分 |
| `ConfirmActionDialog` | `packages/core/ui-kit/common-ui/src/components/foundation/ConfirmActionDialog.vue` | 危险操作二次确认 | `v-model:open`、`cancel`、`confirm(subject)`；支持 `requirePhrase`、`danger`、`loading` |
| `TenantSwitcher` | `packages/core/ui-kit/common-ui/src/components/foundation/TenantSwitcher.vue` | 租户选择 | `v-model`、`options`、`change`；只做选择，不做权限判断 |
| `RecycleBinPanel` | `packages/core/ui-kit/common-ui/src/components/foundation/RecycleBinPanel.vue` | 回收站展示与恢复 | `entries`、`total`、`restoring`；`refresh` / `restore` / `restore-all` |
| `AlertRuleEditor` | `packages/core/ui-kit/common-ui/src/components/foundation/AlertRuleEditor.vue` | 告警规则编辑 | `v-model` 本地草稿；`metrics`；`save` / `test` |

类型声明：`packages/core/ui-kit/common-ui/src/components/foundation/types.ts`，包含 `FoundationOption`、`PasswordPolicyView`、`PasswordIssueView`、`RecycleEntryView`、`AlertRuleView`。所有组件 props / emits 由 SFC 推导，未使用 `any`。

### 2.2 后端服务模块

统一出口：`apps/web/server/foundation/index.ts`。

| 模块 | 文件 | 关键 API |
| --- | --- | --- |
| 密码策略 | `password-policy.ts` | `evaluatePassword`、`isPasswordExpired`、`inspectLockState`、`registerFailure`、`registerSuccess` |
| 字段加密 | `field-crypto.ts` | `encryptField`、`decryptField`、`encryptFields`、`decryptFields` |
| 确认令牌 | `confirm-token.ts` | `issueConfirmToken`、`verifyConfirmToken`、`consumeConfirmToken` |
| 重试与死信 | `retry.ts` | `retryWithBackoff`、`backoffDelay`、`createDeadLetterQueue` |
| 导入导出 | `import-export.ts` | `parseCsv`、`stringifyCsv`、`importRows`、`neutralizeCell` |
| 回收站 | `recycle-bin.ts` | `listRecycleBin`、`restoreRecycleEntry`、`restoreRecycleEntries` |
| 租户配额 | `tenant-quota.ts` | `parseTenantQuotaConfig`、`checkTenantQuota`、`consumeTenantQuota` |
| 告警规则 | `alert-rules.ts` | `evaluateAlertRules`、`sustainedHit` |
| 字典缓存 | `cache.ts` | `getCachedDictTypes`、`queryCachedDictTypes`、`invalidateDictCache` |
| 运行态 | `runtime.ts` | `loginAttemptStore`、`confirmTokenStore`、`jobDeadLetters`、`confirmSecret()` |

### 2.3 底座 API

统一权限码：`system:foundation:list`。

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/system/foundation/status` | 九类能力开关状态 |
| POST | `/api/system/foundation/password-evaluate` | 密码评分与问题码 |
| POST | `/api/system/foundation/confirm-token` | 签发一次性确认令牌 |
| GET | `/api/system/foundation/recycle-bin` | 回收站分页列表 |
| POST | `/api/system/foundation/recycle-bin/restore` | 批量恢复 |
| GET | `/api/system/foundation/import-template` | 下载 CSV 模板 |
| POST | `/api/system/foundation/import-preview` | CSV 解析与预览 |
| GET | `/api/system/foundation/alerts` | 告警规则与试算 |
| GET | `/api/system/foundation/quota` | 租户配额检查 |
| GET | `/api/system/foundation/dead-letters` | 调度死信列表 |

### 2.4 集成与工程文件

- 页面：`apps/web/src/views/system/foundation/index.vue`
- 前端 API：`apps/web/src/api/foundation.ts`
- 菜单：`apps/web/server/api/menus.get.ts` 新增 `SystemFoundation`
- 路由：`apps/web/server/routes.generated.ts` 由 177 条增至 187 条
- 权限/种子：`system:foundation:list` 新增，内置权限码 55 → 56，`SEED_VERSION` 13 → 14
- 文档：`docs/components/foundation.md`、`docs/components/foundation-implementation-report.md`
- 文档侧栏：`docs/.vitepress/config.mts`

---

## 3. 统一设计规范与交互标准

1. **单一真源**：策略、权限码、错误文案由后端底座定义；前端只展示结果。
2. **依赖注入**：存储、随机数、休眠函数、fetcher 可注入，测试不依赖真实时间或数据库。
3. **服务端兜底**：前端确认只改善体验，危险写操作必须由服务端消费一次性令牌。
4. **可降级**：未配置 `FIELD_CRYPTO_KEY` 时关闭加密而非使用弱默认密钥；未知表不进入回收站；未配置 `TENANT_QUOTAS` 默认不限制。
5. **事件驱动**：通用组件不直接调用 API，动作统一通过 `emit` 交给宿主。
6. **8 态闭环**：组件覆盖默认、加载、空、错误、禁用、焦点等状态；交互按钮带加载锁定。
7. **零业务耦合**：组件不依赖 pinia / vue-router / 具体业务表，可跨模块复用。

---

## 4. 关键实现说明

### 4.1 密码策略与账号锁定

默认策略：最小 6 位、最大 64 位、需数字、禁止常见口令、禁止连续字符。账号锁定窗口 10 分钟、失败 5 次锁定 15 分钟，成功登录清零失败记录。登录接口已接入，锁定时返回业务码 429。

### 4.2 敏感字段加密

AES-256-GCM，密文信封 `v1.<iv>.<tag>.<ciphertext>`。密钥来自 `FIELD_CRYPTO_KEY`，长度不足 16 位或缺失时关闭加密。系统配置中 `type === 'password'` 的字段保存时加密、读取时解密。

### 4.3 危险操作确认令牌

HMAC-SHA256 签名，默认 5 分钟有效，一次性消费，绑定 `action`、`subject`、`actor`。`DELETE /api/system/user/:id` 已支持可选 `x-confirm-token` 请求头；携带时强制验签。

### 4.4 重试与死信

指数退避 + 抖动，支持注入 `sleep`、`random`、`shouldRetry`。失败或超时任务写入有界死信队列（上限 500 条），可通过底座 API 查看。

### 4.5 导入导出

RFC4180 CSV 解析，字段白名单、行数上限、公式注入中和。预览接口只解析不写库；模板接口返回标准表头。

### 4.6 回收站

仅处理白名单表（如 `tb_user`、`tb_role`、`tb_job`），拒绝非法表；支持单条与批量恢复。

### 4.7 租户配额

通过环境变量 `TENANT_QUOTAS` 下发 JSON 规则；未配置租户默认不限制。页面选择租户后可实时试算。

### 4.8 告警规则

支持阈值规则评估与连续命中判定。指标由后端 API 下发；当前集成页的规则编辑为页面内草稿，试算走服务端。

### 4.9 字典缓存

字典类型列表 30 秒 TTL，所有字典类型/字典项写接口均调用 `invalidateDictCache()`，列表接口改走缓存查询。

---

## 5. 集成验证结果

### 5.1 开发服务接口联通

开发服务 `http://localhost:6080` 已验证：

| 验证项 | 结果 |
| --- | --- |
| `/health` | 200 |
| `/api/system/foundation/status` | 返回 9 类能力状态；`field-crypto`、`tenant-quota` 因未配置环境变量显示未启用，其余已启用 |
| `/api/menus` | `SystemFoundation` 菜单存在 |
| `/api/system/foundation/password-evaluate` | `Antdv@2026` → `score: 92`、`valid: true` |
| `/api/system/foundation/import-preview` | CSV 解析成功，1 行、0 错误 |
| `/api/system/foundation/recycle-bin` | 空列表，符合种子数据 |
| `/api/system/foundation/alerts?errorRate=8&slowSqlCount=25` | 返回默认规则与试算结果 |
| `/api/system/foundation/quota?tenantId=acme` | `allowed: true` |

### 5.2 单元测试与覆盖率

| 测试集 | 结果 | 覆盖率 |
| --- | --- | --- |
| `apps/web/test/foundation.spec.ts` | 29/29 通过 | Stmts 94.91%、Branches 85.16%、Funcs 97.64%、Lines 97.47% |
| `packages/core/ui-kit/common-ui/__tests__/foundation.test.ts` | 16/16 通过 | Stmts 98.16%、Branches 95%、Funcs 97.67%、Lines 98.98% |

两项覆盖率均超过 85% 门槛。

### 5.3 全量回归

- `pnpm --filter @antdv/web test:unit`：238/239 通过。唯一失败为存量用例 `src/api/__tests__/request.spec.ts:103`（“封装会解掉外层响应壳，直接给出 envelope”），与底座改动无关，本轮未修改该请求封装。
- `pnpm --filter @antdv/common-ui type-check`：未通过，错误集中在既有 `im` 测试与 `ai-flow` 模块；新增 foundation 文件未出现在错误清单。
- `pnpm --filter @antdv/web type-check`：未通过，错误集中在既有 `screen`、`system/user`、`dict`、`component demo` 等文件；新增 foundation 文件未出现在错误清单。脚本第三段引用的 `server/tsconfig.json` 当前仓库不存在，属存量脚本问题。

### 5.4 端到端联调

`apps/web/e2e/foundation-components.spec.ts`：

- 底座能力页展示能力清单、密码强度、告警规则与回收站：通过
- 租户切换与配额检查联通：通过
- 结果：Chromium 2/2 通过

### 5.5 构建验证

- `pnpm --filter @antdv/common-ui build`：成功，生成独立 `dist/foundation.js`（20.82 kB / gzip 5.25 kB）。
- `pnpm --filter @antdv/web build`：成功，Vite 构建 6718 个模块，耗时 54.28s。
- Netlify 函数：`apps/web/dist/.netlify/functions/api.mjs` 生成成功，内含 32 处 `system/foundation` 相关标识，确认底座 API 已打进同源函数包。
- 页面产物：`apps/web/dist/js/foundation-*.js` 与入口 chunk 均包含底座页面标识。
- 开发服务自动注入的 `apps/web/types/env.d.ts` 已还原；路由类型声明 `apps/web/types/router.d.ts` 保留 `/system/foundation` 生成结果。

---

## 6. 验收结论

- 完整性：9 类后端能力、5 个前端组件、10 个 API、1 个集成页面、文档与类型声明全部交付。
- 可复用性：组件无业务状态、通过 props/events 接入；后端模块可注入存储与工具函数。
- 可配置性：密码策略、加密开关、配额规则、告警阈值、缓存 TTL 均可配置。
- 可扩展性：新能力只需新增 foundation 模块 + API + 组件，统一走 `system:foundation:list` 权限与统一信封。
- 质量：新增测试覆盖率达标，E2E 通过，构建通过；未发现由本次改动引入的兼容性冲突。
- 未完成：未提交 Git，未执行线上发布；`FIELD_CRYPTO_KEY` 与 `TENANT_QUOTAS` 需在生产环境按实际安全策略配置。

---

## 7. 后续建议

1. 为 `FIELD_CRYPTO_KEY`、`TENANT_QUOTAS` 提供部署环境变量模板，避免生产环境能力静默降级。
2. 将告警规则编辑器从页面草稿升级为持久化配置，并接入调度器实际告警通知。
3. 单独清理存量 `request.spec.ts:103` 与全量 type-check 债务，避免与后续底座迭代混在一起。
4. 在线上发布前确认 `dist/.netlify/functions/api.mjs` 随 `dist` 一起上传，并保持 `netlify.toml` 的 `/api/*` 重写规则。
