<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';

import { Button } from '@antdv/shadcn-ui';

interface Props {
  open: boolean;
  title?: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  loading?: boolean;
  /** 高危操作要求输入确认短语，必须与 subject 完全一致 */
  subject?: string;
  requirePhrase?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  title: '确认操作',
  description: '此操作不可撤销，请确认后继续。',
  confirmText: '确认',
  cancelText: '取消',
  danger: false,
  loading: false,
  subject: '',
  requirePhrase: false,
});

const emit = defineEmits<{
  'update:open': [value: boolean];
  cancel: [];
  confirm: [subject: string];
}>();

const phrase = ref('');
const inputRef = ref<HTMLInputElement | null>(null);

const phraseReady = computed(
  () => !props.requirePhrase || phrase.value.trim() === props.subject.trim(),
);
const canConfirm = computed(
  () => props.open && !props.loading && phraseReady.value,
);

watch(
  () => props.open,
  async (open) => {
    phrase.value = '';
    if (open) {
      await nextTick();
      inputRef.value?.focus();
    }
  },
);

function close() {
  emit('update:open', false);
  emit('cancel');
}

function accept() {
  if (!canConfirm.value) return;
  emit('confirm', props.subject);
  emit('update:open', false);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="bg-black/50 fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      data-foundation="confirm-dialog"
      @click.self="close"
      @keydown.esc="close"
    >
      <div
        class="bg-background border-border w-full max-w-md rounded-lg border p-5 shadow-xl"
      >
        <h2 class="text-foreground text-base font-semibold">{{ title }}</h2>
        <p class="text-muted-foreground mt-2 text-sm leading-6">{{ description }}</p>

        <div v-if="requirePhrase" class="mt-4 space-y-1.5">
          <label class="text-muted-foreground text-xs" for="confirm-phrase">
            请输入 <code class="text-foreground">{{ subject }}</code> 以确认
          </label>
          <input
            id="confirm-phrase"
            ref="inputRef"
            v-model="phrase"
            class="border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring h-9 w-full rounded-md border px-3 py-1 text-sm outline-none focus-visible:ring-2"
            :placeholder="subject"
            autocomplete="off"
            data-foundation="confirm-phrase"
          />
        </div>

        <div class="mt-5 flex justify-end gap-2">
          <Button variant="outline" :disabled="loading" @click="close">
            {{ cancelText }}
          </Button>
          <Button
            :variant="danger ? 'destructive' : 'default'"
            :disabled="!canConfirm"
            data-foundation="confirm-accept"
            @click="accept"
          >
            {{ loading ? '处理中…' : confirmText }}
          </Button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
