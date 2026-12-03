import type { ComputedRef } from 'vue';
/** useChat 的薄封装：隔离 provider 与工具配置，便于单测替换 */
import type { ChatTool, LLMProvider } from 'vue-llm';

import { useChat } from 'vue-llm';

export interface UseCopilotChatOptions {
  provider: LLMProvider;
  system: ComputedRef<string>;
  /** 传 computed 时由 vue-llm 逐轮求值，权限变化后下一轮自动生效 */
  tools: ChatTool[] | ComputedRef<ChatTool[]>;
}

export function useCopilotChat(options: UseCopilotChatOptions) {
  return useChat({
    id: 'antdv-copilot',
    provider: options.provider,
    model: 'copilot-local',
    system: options.system,
    tools: options.tools,
    maxToolRoundtrips: 3,
    onError: (error: Error) => {
      window.dispatchEvent(
        new CustomEvent('copilot:error', {
          detail: { message: error.message },
        }),
      );
    },
  });
}
