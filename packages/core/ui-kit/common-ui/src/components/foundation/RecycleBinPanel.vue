<script setup lang="ts">
import type { RecycleEntryView } from './types';

import { Button } from '@antdv/shadcn-ui';

interface Props {
  entries: RecycleEntryView[];
  total?: number;
  loading?: boolean;
  restoring?: boolean;
  emptyText?: string;
}

const props = withDefaults(defineProps<Props>(), {
  total: 0,
  loading: false,
  restoring: false,
  emptyText: '回收站是空的',
});

const emit = defineEmits<{
  restore: [entry: RecycleEntryView];
  restoreAll: [];
  refresh: [];
}>();
</script>

<template>
  <section class="space-y-3" data-foundation="recycle-bin">
    <header class="flex items-center justify-between gap-3">
      <p class="text-muted-foreground text-xs">
        已删除 {{ total }} 条记录（仅展示白名单表）
      </p>
      <div class="flex gap-2">
        <Button
          variant="ghost"
          size="sm"
          :disabled="loading"
          data-foundation="recycle-refresh"
          @click="emit('refresh')"
        >
          刷新
        </Button>
        <Button
          variant="outline"
          size="sm"
          :disabled="loading || restoring || entries.length === 0"
          data-foundation="recycle-restore-all"
          @click="emit('restoreAll')"
        >
          全部恢复
        </Button>
      </div>
    </header>

    <div
      v-if="loading"
      class="text-muted-foreground border-border rounded-md border px-4 py-10 text-center text-sm"
      data-foundation="recycle-loading"
    >
      加载中…
    </div>
    <div
      v-else-if="entries.length === 0"
      class="text-muted-foreground border-border rounded-md border border-dashed px-4 py-10 text-center text-sm"
      data-foundation="recycle-empty"
    >
      {{ emptyText }}
    </div>
    <ul v-else class="border-border divide-border divide-y rounded-md border">
      <li
        v-for="entry in entries"
        :key="`${entry.table}-${entry.id}`"
        class="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
      >
        <div class="min-w-0">
          <p class="text-foreground truncate font-medium">{{ entry.label }}</p>
          <p class="text-muted-foreground text-xs">
            {{ entry.table }} · {{ entry.deletedAt || '未知时间' }}
          </p>
        </div>
        <Button
          variant="link"
          size="sm"
          :disabled="restoring"
          :data-foundation="`recycle-restore-${entry.id}`"
          @click="emit('restore', entry)"
        >
          恢复
        </Button>
      </li>
    </ul>
  </section>
</template>
