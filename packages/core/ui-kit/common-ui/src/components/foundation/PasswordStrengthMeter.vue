<script setup lang="ts">
import type { PasswordIssueView, PasswordPolicyView } from './types';

import { computed } from 'vue';

interface Props {
  issues?: PasswordIssueView[];
  password?: string;
  policy?: PasswordPolicyView;
  score?: number;
}

const props = withDefaults(defineProps<Props>(), {
  issues: () => [],
  password: '',
  policy: undefined,
  score: undefined,
});

/** 与服务端 password-policy.ts 同规则的轻量本地评分，仅用于即时反馈；提交仍以服务端为准 */
function localScore(password: string): number {
  if (!password) return 0;
  const categories = [/[a-z]/, /[A-Z]/, /\d/, /[^\p{L}\p{N}]/u].filter((pattern) =>
    pattern.test(password),
  ).length;
  return Math.max(0, Math.min(100, password.length * 6 + categories * 8));
}

const value = computed(() => props.score ?? localScore(props.password));
const level = computed(() => {
  if (value.value >= 80) return { label: '强', tone: 'strong', width: '100%' };
  if (value.value >= 55) return { label: '中', tone: 'medium', width: '70%' };
  if (value.value > 0) return { label: '弱', tone: 'weak', width: '35%' };
  return { label: '未设置', tone: 'empty', width: '0%' };
});

const barClass = computed(() => {
  if (level.value.tone === 'strong') return 'bg-emerald-500 dark:bg-emerald-400';
  if (level.value.tone === 'medium') return 'bg-amber-500 dark:bg-amber-400';
  return 'bg-destructive';
});
</script>

<template>
  <div class="w-full space-y-2" data-foundation="password-strength">
    <div class="flex items-center justify-between text-xs">
      <span class="text-muted-foreground">密码强度</span>
      <span
        class="font-medium tabular-nums"
        :class="barClass"
        data-foundation="password-strength-label"
      >{{ level.label }}</span>
    </div>
    <div
      class="bg-muted h-1.5 w-full overflow-hidden rounded-full"
      role="progressbar"
      :aria-valuenow="value"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="`密码强度：${level.label}`"
    >
      <div
        class="h-full rounded-full transition-[width] duration-200 ease-out"
        :class="barClass"
        :style="{ width: level.width }"
        data-foundation="password-strength-bar"
      />
    </div>
    <ul
      v-if="issues.length > 0"
      class="text-destructive space-y-1 text-xs"
      data-foundation="password-strength-issues"
    >
      <li v-for="issue in issues" :key="issue.code">{{ issue.message }}</li>
    </ul>
    <p v-else-if="policy" class="text-muted-foreground text-xs">
      至少 {{ policy.minLength }} 位，长度不超过 {{ policy.maxLength }} 位
    </p>
  </div>
</template>
