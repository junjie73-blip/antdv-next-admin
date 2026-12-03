<script setup lang="ts">
/**
 * Copilot 工作台：从「独立聊天框」升级为上下文感知的全局助手。
 *
 * - 全局入口：可拖拽的悬浮按钮 + Cmd/Ctrl+K 命令面板（按钮与面板整体移动，位置持久化）
 * - 上下文：只读快照来自 route.meta.aiContext 与页面注册的表格句柄
 * - 交互：Generative UI（缩略表）+ 工具进度折叠 + HITL 确认卡片
 */
import type { AiContextSnapshot } from '@antdv/ai-tools';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  useEventListener,
  useLocalStorage,
  useWindowSize,
} from '@vueuse/core';
import { usePrompt } from 'vue-llm';
import { useRoute, useRouter } from 'vue-router';

import {
  Button,
  ChatMessage,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Textarea,
} from '@antdv/shadcn-ui';
import { Icon } from '@iconify/vue';
import { uploadFile } from '~/api/system';
import { FilePreviewDialog } from '@antdv/common-ui/file-preview';
import { metaOf, promptsOf, snapshotOf } from '~/composables/ai';
import { useCopilotActions } from '~/composables/ai/use-copilot-actions';

import ConfirmActionCard from './components/ConfirmActionCard.vue';
import ToolProgress from './components/ToolProgress.vue';
import { createCopilotProvider } from './provider';
import { useCopilotChat } from './use-copilot-chat';

defineOptions({ name: 'AiAssistant' });

const route = useRoute();
const router = useRouter();
const open = ref(false);
const commandOpen = ref(false);
const draft = ref('');

/* ============================================================
 * 全局拖拽定位
 * ============================================================
 * 悬浮按钮与工作台面板共用同一份「锚点」坐标（按钮左上角在视口中的位置）：
 * - 没拖过时坐标为哨兵值，模板继续走原来 `right-4 bottom-4` 的 CSS 定位；
 * - 拖过之后改为 inline `left/top`，面板也由锚点推导，跟着一起走；
 * - 用 `useLocalStorage` 持久化位置，`useWindowSize` 在窗口缩放后重新夹到可视区，
 *   避免缩小浏览器后按钮被挤到屏幕外再也点不回来。
 */
interface AssistantPosition {
  x: number;
  y: number;
}

const TRIGGER_SIZE = 44; // size-11 = 2.75rem
const VIEWPORT_GAP = 8;
const PANEL_MAX_WIDTH = 392;
const PANEL_MAX_HEIGHT = 620;
const DRAG_THRESHOLD = 4;
const NO_POSITION: AssistantPosition = { x: -1, y: -1 };

const savedPosition = useLocalStorage<AssistantPosition>(
  'antdv:ai-assistant:position',
  { ...NO_POSITION },
  { mergeDefaults: true },
);
const { height: viewportHeight, width: viewportWidth } = useWindowSize();
const position = ref<AssistantPosition>({ ...savedPosition.value });
const isCustomPosition = computed(
  () => position.value.x >= 0 && position.value.y >= 0,
);

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function clampPosition(next: AssistantPosition): AssistantPosition {
  return {
    x: clamp(
      next.x,
      VIEWPORT_GAP,
      viewportWidth.value - TRIGGER_SIZE - VIEWPORT_GAP,
    ),
    y: clamp(
      next.y,
      VIEWPORT_GAP,
      viewportHeight.value - TRIGGER_SIZE - VIEWPORT_GAP,
    ),
  };
}

/** 默认锚点：右下角，与原 CSS 的 `right-4 bottom-4` 视觉一致 */
function defaultPosition(): AssistantPosition {
  return clampPosition({
    x: viewportWidth.value - TRIGGER_SIZE - 16,
    y: viewportHeight.value - TRIGGER_SIZE - 16,
  });
}

function anchor(): AssistantPosition {
  return isCustomPosition.value
    ? clampPosition(position.value)
    : defaultPosition();
}

const triggerStyle = computed(() =>
  isCustomPosition.value
    ? {
        bottom: 'auto',
        left: `${clampPosition(position.value).x}px`,
        right: 'auto',
        top: `${clampPosition(position.value).y}px`,
      }
    : {},
);

/**
 * 面板跟随锚点：优先浮在按钮上方、右边缘对齐；上方放不下就翻到下方。
 * 宽高沿用原来的 `min(392px, 100vw-2rem)` / `min(620px, 100vh-7rem)` 约束，
 * 只是把「贴右下角」换成「贴锚点」，拖拽到任何角落都不会溢出视口。
 */
const panelStyle = computed(() => {
  if (!isCustomPosition.value) return {};
  const point = anchor();
  const width = Math.min(
    PANEL_MAX_WIDTH,
    Math.max(240, viewportWidth.value - VIEWPORT_GAP * 2),
  );
  const height = Math.min(
    PANEL_MAX_HEIGHT,
    Math.max(240, viewportHeight.value - 112),
  );
  const left = clamp(
    point.x + TRIGGER_SIZE - width,
    VIEWPORT_GAP,
    viewportWidth.value - width - VIEWPORT_GAP,
  );
  const above = point.y - height - 12;
  const below = point.y + TRIGGER_SIZE + 12;
  const top = clamp(
    above >= VIEWPORT_GAP ? above : below,
    VIEWPORT_GAP,
    viewportHeight.value - height - VIEWPORT_GAP,
  );
  return {
    bottom: 'auto',
    height: `${height}px`,
    left: `${left}px`,
    right: 'auto',
    top: `${top}px`,
    width: `${width}px`,
  };
});

interface DragState {
  moved: boolean;
  origin: AssistantPosition;
  pointerX: number;
  pointerY: number;
}

const dragState = ref<DragState | null>(null);
const justDragged = ref(false);

function startDrag(event: PointerEvent): void {
  if (typeof event.button === 'number' && event.button > 0) return;
  dragState.value = {
    moved: false,
    origin: anchor(),
    pointerX: event.clientX ?? 0,
    pointerY: event.clientY ?? 0,
  };
}

function onDragMove(event: PointerEvent): void {
  const state = dragState.value;
  if (!state) return;
  const dx = (event.clientX ?? 0) - state.pointerX;
  const dy = (event.clientY ?? 0) - state.pointerY;
  // 小于阈值只算点击：避免手抖把「打开面板」吃掉
  if (!state.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
  state.moved = true;
  position.value = clampPosition({
    x: state.origin.x + dx,
    y: state.origin.y + dy,
  });
}

function endDrag(): void {
  const state = dragState.value;
  dragState.value = null;
  if (!state?.moved) return;
  // pointerup 之后浏览器还会派发一次 click，这里把它标成「拖拽尾巴」吞掉；
  // 定时器兜底是为了面板标题栏拖拽（那里没有 click 处理器）也能复位标记。
  justDragged.value = true;
  window.setTimeout(() => {
    justDragged.value = false;
  }, 0);
}

useEventListener(window, 'pointermove', onDragMove);
useEventListener(window, 'pointerup', endDrag);
useEventListener(window, 'pointercancel', endDrag);

function toggleOpen(): void {
  if (justDragged.value) {
    justDragged.value = false;
    return;
  }
  open.value = !open.value;
}

/** 双保险：拖到奇怪的位置后，面板标题栏上可以随时一键复位 */
function resetPosition(): void {
  position.value = { ...NO_POSITION };
}

watch(position, (value) => {
  savedPosition.value = { ...value };
});

watch([viewportWidth, viewportHeight], () => {
  if (!isCustomPosition.value) return;
  const next = clampPosition(position.value);
  if (next.x !== position.value.x || next.y !== position.value.y)
    position.value = next;
});

/** 附件：本地 File 直接给通用预览组件用，同时登记到文件库便于审计 */
interface Attachment {
  file: File;
  name: string;
  size: string;
  uploading: boolean;
}
const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_SIZE = 20 * 1024 * 1024;
const attachments = ref<Attachment[]>([]);
const previewTarget = ref<File | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

function readableSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function fileTypeOf(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (['bmp', 'gif', 'jpeg', 'jpg', 'png', 'svg', 'webp'].includes(ext))
    return 'image';
  if (['mov', 'mp4', 'ogg', 'webm'].includes(ext)) return 'video';
  if (['flac', 'm4a', 'mp3', 'wav'].includes(ext)) return 'audio';
  if (['7z', 'gz', 'rar', 'tar', 'zip'].includes(ext)) return 'archive';
  if (
    [
      'csv',
      'doc',
      'docx',
      'md',
      'pdf',
      'ppt',
      'pptx',
      'txt',
      'xls',
      'xlsx',
    ].includes(ext)
  )
    return 'document';
  return 'other';
}

async function onFilesPicked(event: Event) {
  const input = event.target as HTMLInputElement;
  const picked = [...(input.files ?? [])];
  input.value = ''; // 同一文件可以重复选
  if (picked.length === 0) return;
  const room = MAX_ATTACHMENTS - attachments.value.length;
  if (room <= 0) {
    window.alert(`最多附加 ${MAX_ATTACHMENTS} 个文件`);
    return;
  }
  for (const file of picked.slice(0, room)) {
    if (file.size > MAX_ATTACHMENT_SIZE) {
      window.alert(`${file.name} 超过 20MB，未添加`);
      continue;
    }
    const item: Attachment = {
      file,
      name: file.name,
      size: readableSize(file.size),
      uploading: true,
    };
    attachments.value.push(item);
    try {
      await uploadFile({
        extension: file.name.split('.').pop()?.toLowerCase() ?? '',
        mimeType: file.type || 'application/octet-stream',
        name: file.name,
        path: '/copilot',
        size: file.size,
        type: fileTypeOf(file.name),
      });
      item.uploading = false;
    } catch {
      item.uploading = false;
      // 上传登记失败不阻塞本地预览与对话，附件仍可随消息发送
    }
  }
  if (picked.length > room)
    window.alert(`最多附加 ${MAX_ATTACHMENTS} 个文件，多余的已忽略`);
}

function removeAttachment(name: string) {
  attachments.value = attachments.value.filter((item) => item.name !== name);
}

const snapshot = ref<AiContextSnapshot>(snapshotOf(route));
watch(
  () => [route.name, route.path, route.query],
  () => {
    snapshot.value = snapshotOf(route);
  },
  { deep: true },
);

const meta = computed(() => metaOf(route));
const prompts = computed(() => promptsOf(route));

/** 响应式 System Prompt：切换路由 / 选中行即更新，不重建会话 */
const system = usePrompt(
  '你是 {{title}} 页面的 Copilot。当前实体：{{entity}}。页面状态：{{state}}。选中行：{{selection}}。不要编造未声明的字段或接口。',
  () => ({
    title: String(snapshot.value.title),
    entity: String(snapshot.value.entity ?? 'page'),
    state: JSON.stringify(snapshot.value.filters ?? {}),
    selection: JSON.stringify(snapshot.value.selectedRows ?? []),
  }),
);

const copilot = useCopilotActions({
  context: () => snapshot.value,
  navigate: async (intent) => {
    await router.push({ name: intent.routeName as never, query: intent.query });
    return {
      ok: true,
      message: `已跳转到${intent.routeName}`,
      traceId: `nav_${Date.now()}`,
    };
  },
});

const chat = useCopilotChat({
  provider: createCopilotProvider(),
  system,
  tools: copilot.chatTools,
});

/** HITL：卡片只回传决策，真正的写操作由动作层按 traceId 幂等执行 */
copilot.setResultResolver((toolCallId, result) =>
  chat.addToolResult({ toolCallId, result }),
);

function onToolResult(payload: { toolCallId: string; result: unknown }) {
  void copilot.onToolResult(payload);
}

const generativeComponents = {
  confirm_action: ConfirmActionCard,
  submit_approval_action: ConfirmActionCard,
  query_approvals: ToolProgress,
  query_system_stats: ToolProgress,
  search_table: ToolProgress,
  generate_form: ToolProgress,
  fill_form_fields: ToolProgress,
  navigate_to: ToolProgress,
};

function send(text?: string) {
  const base = (text ?? draft.value).trim();
  const names = attachments.value.map((item) => item.name);
  if (!base && names.length === 0) return;
  const content =
    names.length > 0
      ? `${base || '请分析这些文件'}\n[附件：${names.join('、')}]`
      : base;
  draft.value = '';
  attachments.value = [];
  void chat.sendMessage(content);
}

function onKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    commandOpen.value = true;
  }
  if (event.key === 'Escape') {
    open.value = false;
    commandOpen.value = false;
  }
}

function runCommand(text: string) {
  commandOpen.value = false;
  open.value = true;
  send(text);
}

const suggestions = computed(() => prompts.value);

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  chat.stop();
});
</script>

<template>
  <Button
    type="button"
    variant="default"
    size="icon"
    data-ai-assistant-trigger
    :data-ai-assistant-dragged="isCustomPosition ? 'true' : 'false'"
    title="AI 助手（⌘K，可拖拽移动）"
    aria-label="打开 AI 助手"
    :style="triggerStyle"
    class="fixed right-4 bottom-4 z-30 size-11 touch-none cursor-move select-none rounded-full bg-primary text-primary-foreground shadow-lg transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:right-5 sm:bottom-5"
    @pointerdown="startDrag"
    @click="toggleOpen"
  >
    <Icon :icon="open ? 'carbon:close' : 'carbon:chat'" class="text-xl" />
  </Button>

  <!-- 窄侧栏：不铺满屏幕；深色模式用低对比背景与细边框柔化 -->
  <Transition
    enter-active-class="transition-[transform,opacity] duration-200 ease-out"
    leave-active-class="transition-[transform,opacity] duration-150 ease-in"
    enter-from-class="translate-x-3 opacity-0"
    leave-to-class="translate-x-3 opacity-0"
  >
    <section
      v-if="open"
      data-copilot-panel
      :style="panelStyle"
      class="fixed right-4 bottom-20 z-30 flex h-[min(620px,calc(100vh-7rem))] w-[min(392px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border/70 bg-background/95 shadow-2xl backdrop-blur-xl sm:right-5"
      aria-label="Copilot 工作台"
    >
      <header
        data-ai-assistant-drag-handle
        class="flex touch-none cursor-move select-none items-center gap-2 border-b border-border/70 px-3 py-2.5"
        title="按住拖动可移动 AI 助手"
        @pointerdown="startDrag"
      >
        <span
          class="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary"
        >
          <Icon icon="carbon:magic-wand" class="size-4" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-sm font-semibold leading-tight text-foreground">
            Copilot 工作台
          </p>
          <p class="truncate text-[10px] text-muted-foreground">
            {{ meta.title }} · {{ meta.entity }}
          </p>
        </div>
        <Button
          v-if="isCustomPosition"
          variant="ghost"
          size="sm"
          data-ai-assistant-reset
          class="h-7 px-2 text-xs"
          title="恢复默认位置"
          aria-label="恢复默认位置"
          @click="resetPosition"
        >
          <Icon icon="carbon:restart" class="size-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          class="h-7 px-2 text-xs"
          @click="commandOpen = true"
        >
          <Icon icon="carbon:terminal" class="size-3.5" />
          ⌘K
        </Button>
      </header>

      <!-- 上下文 Chip：明确告诉用户 AI 读取了左侧状态 -->
      <div
        class="flex flex-wrap items-center gap-1.5 border-b border-border/60 bg-muted/30 px-3 py-2"
      >
        <span
          class="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-[10px] text-primary"
        >
          <Icon icon="carbon:radio" class="size-3" />
          @{{ meta.title }}
        </span>
        <span
          class="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground"
        >
          <Icon icon="carbon:document" class="size-3" />
          读取当前页面数据
        </span>
        <span
          v-if="snapshot.selectedRows?.length"
          class="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground"
        >
          <Icon icon="carbon:checkmark-outline" class="size-3" />
          已选 {{ snapshot.selectedRows.length }} 行
        </span>
      </div>

      <div class="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <div v-if="!chat.messages.value.length" class="space-y-3 pt-2">
          <div class="rounded-xl border border-border/70 bg-muted/40 px-3 py-3">
            <p class="text-sm font-medium text-foreground">
              我可以读取当前页面状态并代为操作
            </p>
            <p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              先选一条快捷指令，或直接描述你要做的事。AI
              可能出错，请核实关键信息。
            </p>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <Button
              v-for="prompt in suggestions"
              :key="prompt"
              variant="outline"
              size="sm"
              class="h-auto max-w-full whitespace-normal px-2.5 py-1.5 text-left text-[11px] leading-snug"
              @click="send(prompt)"
            >
              {{ prompt }}
            </Button>
          </div>
        </div>

        <ChatMessage
          v-for="message in chat.messages.value.filter(
            (m: { role: string }) => m.role !== 'system',
          )"
          :key="message.id"
          :message="message"
          :components="generativeComponents"
          @tool-result="onToolResult"
        />
      </div>

      <!-- 输入区紧贴内容区，缩短视觉断层 -->
      <div class="border-t border-border/60 bg-background/80 p-2.5">
        <div v-if="attachments.length" class="mb-2 flex flex-wrap gap-1.5">
          <span
            v-for="item in attachments"
            :key="item.name"
            class="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-1 text-[10px] text-muted-foreground"
          >
            <button
              type="button"
              class="max-w-36 truncate hover:underline"
              :title="item.name"
              @click="previewTarget = item.file"
            >
              {{ item.uploading ? '上传中… ' : '' }}{{ item.name }}（{{
                item.size
              }}）
            </button>
            <button
              type="button"
              class="text-muted-foreground hover:text-destructive"
              :aria-label="`移除 ${item.name}`"
              @click="removeAttachment(item.name)"
            >
              <Icon icon="carbon:close" class="size-3" />
            </button>
          </span>
        </div>
        <div
          class="relative rounded-xl border border-border bg-background shadow-sm focus-within:border-ring"
        >
          <input
            ref="fileInput"
            type="file"
            multiple
            class="hidden"
            accept=".md,.markdown,.csv,.xlsx,.docx,.pptx,.pdf,.png,.jpg,.jpeg,.gif,.webp,.svg,.mp4,.webm,.mp3,.wav"
            @change="onFilesPicked"
          />
          <button
            type="button"
            class="absolute bottom-1.5 left-1.5 z-10 flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="附加文件（可预览 Markdown / CSV / Excel / Word / PPT / 图片 / 音视频）"
            aria-label="附加文件"
            @click="fileInput?.click()"
          >
            <Icon icon="carbon:attachment" class="size-4" />
          </button>
          <Textarea
            v-model="draft"
            data-testid="copilot-input"
            rows="2"
            placeholder="描述你的意图，如：总结当前页面数据"
            class="max-h-24 min-h-14 resize-none border-0 bg-transparent py-2.5 pr-3 pl-10 text-xs leading-relaxed shadow-none focus-visible:ring-0"
            @keydown.enter.exact.prevent="send()"
          />
          <Button
            size="sm"
            data-testid="copilot-send"
            class="absolute right-2 bottom-2 size-7 rounded-lg px-0"
            :disabled="!draft.trim() || chat.isLoading.value"
            aria-label="发送"
            @click="send()"
          >
            <Icon icon="carbon:arrow-up" class="size-4" />
          </Button>
        </div>
        <p class="mt-1.5 text-center text-[10px] text-muted-foreground">
          AI 可能出错，请核实关键信息
        </p>
      </div>
    </section>
  </Transition>

  <FilePreviewDialog
    :open="Boolean(previewTarget)"
    :source="previewTarget"
    @update:open="previewTarget = null"
  />

  <CommandDialog
    v-model:open="commandOpen"
    title="Copilot 指令"
    description="输入自然语言或选择页面"
  >
    <CommandInput placeholder="输入指令，如：总结当前页面、帮我预填表单…" />
    <CommandList>
      <CommandEmpty>没有匹配的指令</CommandEmpty>
      <CommandGroup heading="快捷指令">
        <CommandItem
          v-for="prompt in [
            '这个页面能做什么？',
            '总结当前页面数据',
            '帮我检查异常数据',
          ]"
          :key="prompt"
          :value="prompt"
          @select="runCommand(prompt)"
        >
          <Icon icon="carbon:magic-wand" class="mr-2 size-4 text-primary" />
          {{ prompt }}
        </CommandItem>
      </CommandGroup>
    </CommandList>
  </CommandDialog>
</template>
