# 后台底座组件

底座组件是**跨业务复用、无业务状态**的能力封装：后端提供纯函数/可注入存储的服务层，前端提供只接收 props、通过事件回传动作的展示组件。它们不依赖 pinia、vue-router 或具体业务表，宿主负责把业务语义接上。

## 设计约定

1. **单一真源**：策略、状态码、错误文案由后端底座模块定义；前端组件只呈现结果。
2. **依赖注入**：存储、随机数、休眠函数、fetcher 均可注入，单测无需真实时间/数据库。
3. **服务端兜底**：前端权限与确认只是体验，服务端必须二次校验。
4. **可降级**：加密密钥未配置时关闭加密而不是使用弱默认值；缓存失效不影响读；未知表不进入回收站。
5. **事件驱动**：组件不直接写接口；所有动作通过 `emit` 交给宿主决定如何调用 API。

## 安装与导入

```ts
import {
  AlertRuleEditor,
  ConfirmActionDialog,
  PasswordStrengthMeter,
  RecycleBinPanel,
  TenantSwitcher,
} from '@antdv/common-ui/foundation';
import type {
  AlertRuleView,
  FoundationOption,
  PasswordIssueView,
  PasswordPolicyView,
  RecycleEntryView,
} from '@antdv/common-ui/foundation';
```

## PasswordStrengthMeter

即时反馈密码强度。本地评分只用于交互提示，最终以 `POST /system/foundation/password-evaluate` 的服务端结果为准。

| Prop | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `password` | `string` | `''` | 当前密码，不会上报或落库 |
| `score` | `number` | - | 服务端评分；传入后覆盖本地评分 |
| `issues` | `PasswordIssueView[]` | `[]` | 服务端返回的问题列表 |
| `policy` | `PasswordPolicyView` | - | 展示长度提示 |

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { PasswordStrengthMeter } from '@antdv/common-ui/foundation';
import { evaluateFoundationPassword } from '~/api/foundation';

const password = ref('');
const evaluation = ref(null);
async function check() {
  evaluation.value = await evaluateFoundationPassword(password.value);
}
</script>

<template>
  <input v-model="password" type="password" />
  <Button @click="check">评估</Button>
  <PasswordStrengthMeter
    :password="password"
    :score="evaluation?.score"
    :issues="evaluation?.issues ?? []"
  />
</template>
```

## ConfirmActionDialog

危险操作二次确认。支持取消、Esc、遮罩点击、加载态与「输入对象名」强确认。组件只发 `confirm` 事件；真正执行前必须服务端消费一次性令牌。

| Prop | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `open` | `boolean` | 必填 | 使用 `v-model:open` |
| `title` / `description` | `string` | 内置文案 | 标题与说明 |
| `confirmText` / `cancelText` | `string` | 确认 / 取消 | 按钮文案 |
| `danger` | `boolean` | `false` | 使用 destructive 样式 |
| `loading` | `boolean` | `false` | 执行中禁用确认 |
| `subject` | `string` | `''` | 要确认的对象标识 |
| `requirePhrase` | `boolean` | `false` | 要求输入与 subject 完全一致 |

事件：`update:open`、`cancel`、`confirm(subject)`。

```vue
<ConfirmActionDialog
  v-model:open="open"
  title="删除用户"
  confirm-text="删除用户"
  danger
  require-phrase
  subject="42"
  @confirm="removeUser"
/>
```

服务端接入：先 `POST /system/foundation/confirm-token` 获取 token，再把 token 放入危险请求的 `x-confirm-token` 请求头。当前 `DELETE /system/user/:id` 已支持可选验签；携带 token 时强制校验 action、subject、actor 与一次性消费状态。

## TenantSwitcher

租户切换器。只负责展示与事件，不做权限判断；宿主切换后必须重新拉取数据并让服务端按 `x-tenant-id` 隔离。

```vue
<TenantSwitcher
  v-model="tenant"
  :options="[
    { label: '默认租户', value: 'default' },
    { label: '企业租户', value: 'acme' },
  ]"
  @change="reload"
/>
```

## RecycleBinPanel

回收站面板。数据来自 `GET /system/foundation/recycle-bin`，只展示白名单表的软删除记录；`restore` / `restoreAll` 通过 `POST /system/foundation/recycle-bin/restore` 执行。

```vue
<RecycleBinPanel
  :entries="entries"
  :total="total"
  :restoring="restoring"
  @refresh="load"
  @restore="restore"
  @restore-all="restoreAll"
/>
```

## AlertRuleEditor

告警规则编辑器。支持修改指标、比较符、阈值、启停与删除，通过 `v-model` 维护本地草稿；保存/试运行由宿主调用后端接口。

```vue
<AlertRuleEditor
  v-model="rules"
  :metrics="['errorRate', 'slowSqlCount']"
  @save="saveRules"
  @test="previewRules"
/>
```

## 后端底座 API

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/system/foundation/status` | 九类底座能力开关状态 |
| POST | `/system/foundation/password-evaluate` | 密码评分与问题码 |
| POST | `/system/foundation/confirm-token` | 签发一次性确认令牌 |
| GET | `/system/foundation/recycle-bin` | 回收站分页列表 |
| POST | `/system/foundation/recycle-bin/restore` | 批量恢复 |
| GET | `/system/foundation/import-template` | 下载 CSV 模板 |
| POST | `/system/foundation/import-preview` | CSV 解析、映射与校验预览 |
| GET | `/system/foundation/alerts` | 告警规则与试算 |
| GET | `/system/foundation/quota` | 租户配额检查 |
| GET | `/system/foundation/dead-letters` | 调度失败死信 |

统一权限码：`system:foundation:list`。

## 服务端模块

```ts
import { evaluatePassword } from 'server/foundation/password-policy';
import { encryptFields, decryptFields } from 'server/foundation/field-crypto';
import { issueConfirmToken, consumeConfirmToken } from 'server/foundation/confirm-token';
import { retryWithBackoff, createDeadLetterQueue } from 'server/foundation/retry';
import { importRows, stringifyCsv } from 'server/foundation/import-export';
import { listRecycleBin, restoreRecycleEntries } from 'server/foundation/recycle-bin';
import { checkTenantQuota } from 'server/foundation/tenant-quota';
import { evaluateAlertRules } from 'server/foundation/alert-rules';
import { queryCachedDictTypes, invalidateDictCache } from 'server/foundation/cache';
```

- `password-policy`：默认最小 6 位、需数字、禁止常见口令与连续序列；账号 10 分钟内失败 5 次锁定 15 分钟，成功即清零。登录接口已接入。
- `field-crypto`：AES-256-GCM，`FIELD_CRYPTO_KEY` 至少 16 位；系统配置的 password 字段保存时加密、读取时解密。
- `confirm-token`：HMAC-SHA256 签名，5 分钟有效、一次性消费；令牌绑定操作、对象与操作者。
- `retry`：指数退避 + 抖动 + 可注入 sleep；失败任务写入有界死信队列。
- `import-export`：RFC4180 CSV、公式注入中和、字段白名单、行数上限；导入预览只解析不写库。
- `recycle-bin`：白名单表软删除记录查询与恢复，非法表不返回数据。
- `tenant-quota`：环境变量 `TENANT_QUOTAS` 下发 JSON 规则，默认不限制。
- `cache`：字典 30 秒 TTL，所有字典写接口调用 `invalidateDictCache()`。
- `alert-rules`：阈值规则评估与连续命中判定，前端规则由后端下发。

## 类型声明

完整类型见 `packages/core/ui-kit/common-ui/src/components/foundation/types.ts` 与 `apps/web/src/api/foundation.ts`。所有组件的 props / emits 都由 Vue SFC 的 `defineProps` / `defineEmits` 推导，不允许 `any`。

## 验收清单

- 组件测试覆盖默认态、加载态、空态、错误态、禁用态、边界输入与所有事件。
- 服务端纯函数测试覆盖正常路径、损坏数据、过期、越权表、超限与环境变量缺失。
- 任何新增底座组件必须同时提供：类型导出、单元测试、文档示例、接入页面或 API。
