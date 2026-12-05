<script setup lang="ts">
import type {
  AlertRuleView,
  FoundationOption,
  RecycleEntryView,
} from '@antdv/common-ui/foundation';
import type { AlertRule, FoundationStatus, PasswordEvaluation } from '~/api/foundation';

import { onMounted, ref } from 'vue';

import {
  AlertRuleEditor,
  ConfirmActionDialog,
  PasswordStrengthMeter,
  RecycleBinPanel,
  TenantSwitcher,
} from '@antdv/common-ui/foundation';
import { Card, PageHeader } from '@antdv/common-ui';
import { Button } from '@antdv/shadcn-ui';
import { message } from '@antdv/popup-ui';
import {
  evaluateFoundationPassword,
  getFoundationAlerts,
  getFoundationDeadLetters,
  getFoundationQuota,
  getFoundationRecycleBin,
  getFoundationStatus,
  issueFoundationConfirmToken,
  restoreFoundationEntries,
} from '~/api/foundation';

defineOptions({ name: 'SystemFoundation' });

const status = ref<FoundationStatus | null>(null);
const password = ref('');
const passwordEvaluation = ref<PasswordEvaluation | null>(null);
const tenant = ref('default');
const tenants = ref<FoundationOption[]>([
  { label: '默认租户', value: 'default' },
  { label: '企业租户', value: 'acme' },
]);
const recycleEntries = ref<RecycleEntryView[]>([]);
const recycleTotal = ref(0);
const restoring = ref(false);
const rules = ref<AlertRuleView[]>([]);
const deadLetters = ref<Array<Record<string, unknown>>>([]);
const confirmOpen = ref(false);
const confirmSubject = ref('42');
const confirmToken = ref('');

async function loadAll() {
  try {
    const [nextStatus, nextRecycle, nextAlerts, nextDead] = await Promise.all([
      getFoundationStatus(),
      getFoundationRecycleBin({ pageNum: 1, pageSize: 10 }),
      getFoundationAlerts(),
      getFoundationDeadLetters(),
    ]);
    status.value = nextStatus;
    recycleEntries.value = nextRecycle.list;
    recycleTotal.value = nextRecycle.total;
    rules.value = nextAlerts.rules as AlertRuleView[];
    deadLetters.value = nextDead.list;
  } catch (error) {
    message.error(error instanceof Error ? error.message : '底座能力加载失败');
  }
}

async function evaluatePassword() {
  if (!password.value) {
    message.warning('请先输入密码');
    return;
  }
  try {
    passwordEvaluation.value = await evaluateFoundationPassword(password.value);
  } catch (error) {
    message.error(error instanceof Error ? error.message : '评估失败');
  }
}

async function restore(entry: RecycleEntryView) {
  await doRestore([entry]);
}

async function restoreAll() {
  await doRestore(recycleEntries.value);
}

async function doRestore(items: RecycleEntryView[]) {
  restoring.value = true;
  try {
    const result = await restoreFoundationEntries(items);
    message.success(`恢复 ${result.restored} 条，失败 ${result.failed} 条`);
    await loadAll();
  } catch (error) {
    message.error(error instanceof Error ? error.message : '恢复失败');
  } finally {
    restoring.value = false;
  }
}

async function checkQuota() {
  try {
    const result = await getFoundationQuota({ tenantId: tenant.value });
    message.info(`${result.tenantId}：${result.allowed ? '配额充足' : '超出配额'}`);
  } catch (error) {
    message.error(error instanceof Error ? error.message : '配额检查失败');
  }
}

async function issueToken() {
  try {
    const result = await issueFoundationConfirmToken('user.remove', confirmSubject.value);
    confirmToken.value = result.token;
    confirmOpen.value = true;
  } catch (error) {
    message.error(error instanceof Error ? error.message : '签发确认令牌失败');
  }
}

function saveRules(value: AlertRuleView[]) {
  rules.value = value;
  message.success('当前为演示配置，规则草稿已保存在页面内');
}

function readTemplate() {
  void getFoundationStatus();
  message.info('模板接口已就绪：GET /system/foundation/import-template');
}

onMounted(loadAll);
</script>

<template>
  <div class="space-y-4" data-page-view>
    <PageHeader
      title="底座能力"
      description="统一复用密码策略、危险操作确认、租户配额、回收站、告警规则与导入导出能力。"
    />

    <Card title="能力总览">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <div
          v-for="item in status?.capabilities ?? []"
          :key="item.code"
          class="border-border flex items-center justify-between rounded-md border px-3 py-2 text-sm"
        >
          <span class="text-foreground">{{ item.name }}</span>
          <span
            class="text-xs font-medium"
            :class="item.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'"
          >
            {{ item.enabled ? '已启用' : '未启用' }}
          </span>
        </div>
      </div>
    </Card>

    <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card title="密码策略" class="shadow-sm">
        <div class="space-y-4">
          <input
            v-model="password"
            type="password"
            class="border-input bg-background h-9 w-full rounded-md border px-3 text-sm outline-none"
            placeholder="输入密码查看强度（不会保存明文）"
            data-foundation-page="password-input"
          />
          <div class="flex justify-end">
            <Button size="sm" data-foundation-page="password-evaluate" @click="evaluatePassword">
              评估
            </Button>
          </div>
          <PasswordStrengthMeter
            :password="password"
            :score="passwordEvaluation?.score"
            :issues="passwordEvaluation?.issues ?? []"
          />
        </div>
      </Card>

      <Card title="租户与配额" class="shadow-sm">
        <div class="space-y-4">
          <TenantSwitcher v-model="tenant" :options="tenants" />
          <Button size="sm" variant="outline" @click="checkQuota">检查配额</Button>
          <p class="text-muted-foreground text-xs">
            配额由环境变量 TENANT_QUOTAS 下发；未配置的租户默认不限制。
          </p>
        </div>
      </Card>

      <Card title="危险操作二次确认" class="shadow-sm">
        <div class="space-y-3">
          <input
            v-model="confirmSubject"
            class="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
            aria-label="确认对象"
          />
          <Button size="sm" variant="destructive" @click="issueToken">签发确认令牌</Button>
          <p v-if="confirmToken" class="text-muted-foreground truncate text-xs" data-foundation-page="confirm-token">
            {{ confirmToken }}
          </p>
        </div>
      </Card>

      <Card title="通用导入导出" class="shadow-sm">
        <div class="space-y-3 text-sm">
          <p class="text-muted-foreground">
            后端提供 CSV 解析、字段映射、公式注入中和与模板生成；前端可复用 ImportExport 组件。
          </p>
          <Button size="sm" variant="outline" @click="readTemplate">查看模板接口</Button>
        </div>
      </Card>
    </div>

    <Card title="回收站" class="shadow-sm">
      <RecycleBinPanel
        :entries="recycleEntries"
        :total="recycleTotal"
        :restoring="restoring"
        @refresh="loadAll"
        @restore="restore"
        @restore-all="restoreAll"
      />
    </Card>

    <Card title="告警规则" class="shadow-sm">
      <AlertRuleEditor
        v-model="rules"
        :metrics="['errorRate', 'slowSqlCount']"
        @save="saveRules"
      />
    </Card>

    <Card title="调度死信" class="shadow-sm">
      <p v-if="deadLetters.length === 0" class="text-muted-foreground text-sm">暂无失败任务。</p>
      <ul v-else class="divide-border divide-y text-sm">
        <li v-for="(item, index) in deadLetters" :key="index" class="py-2">
          <span class="text-foreground font-medium">{{ item.key }}</span>
          <span class="text-muted-foreground ml-2 text-xs">{{ item.error }}</span>
        </li>
      </ul>
    </Card>

    <ConfirmActionDialog
      v-model:open="confirmOpen"
      title="删除用户"
      description="此令牌用于演示危险操作的一次性确认。"
      confirm-text="确认删除"
      danger
      require-phrase
      :subject="confirmSubject"
    />
  </div>
</template>
