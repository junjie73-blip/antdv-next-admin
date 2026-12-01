import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import AiAssistant from '../index.vue';

const { chatApi } = vi.hoisted(() => ({ chatApi: vi.fn() }));

vi.mock('~/api/ai-chat', () => ({ chatWithAi: chatApi }));

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/approval/mine',
        name: 'ApprovalMine',
        component: { template: '<div />' },
        meta: {
          aiContext: {
            entity: 'approval',
            title: '我的审批',
            prompts: [
              '这个页面能做什么？',
              '总结当前页面数据',
              '帮我检查异常数据',
            ],
          },
        },
      },
    ],
  });
}

describe('copilot 工作台', () => {
  /** 位置会写进 localStorage，避免用例之间互相带着上一次的拖拽坐标 */
  beforeEach(() => {
    localStorage.clear();
  });

  it('悬浮按钮打开窄侧栏，并展示上下文 Chip 与按路由生成的快捷 Prompt', async () => {
    const router = makeRouter();
    await router.push('/approval/mine');
    await router.isReady();

    const wrapper = mount(AiAssistant, {
      attachTo: document.body,
      global: { plugins: [router] },
    });

    const trigger = wrapper.get('[data-ai-assistant-trigger]');
    expect(trigger.attributes('aria-label')).toBe('打开 AI 助手');
    expect(trigger.classes()).toEqual(
      expect.arrayContaining(['fixed', 'bottom-4', 'right-4']),
    );
    expect(wrapper.find('[data-copilot-panel]').exists()).toBe(false);

    await trigger.trigger('click');
    expect(wrapper.find('[data-copilot-panel]').exists()).toBe(true);
    expect(wrapper.text()).toContain('@我的审批');
    expect(wrapper.text()).toContain('读取当前页面数据');
    expect(wrapper.text()).toContain('AI 可能出错，请核实关键信息');
    expect(wrapper.text()).toContain('这个页面能做什么？');
    expect(wrapper.text()).toContain('总结当前页面数据');
    expect(wrapper.text()).toContain('帮我检查异常数据');

    await trigger.trigger('click');
    expect(wrapper.find('[data-copilot-panel]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('点击快捷 Prompt 会把问题送进对话，并带回模型回复', async () => {
    chatApi.mockResolvedValue({
      blocked: false,
      content: '审批单共 3 条，等待你处理。',
    });
    const router = makeRouter();
    await router.push('/approval/mine');
    await router.isReady();

    const wrapper = mount(AiAssistant, {
      attachTo: document.body,
      global: { plugins: [router] },
    });
    await wrapper.get('[data-ai-assistant-trigger]').trigger('click');

    const promptButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('总结当前页面数据'));
    expect(promptButton).toBeDefined();
    await promptButton?.trigger('click');

    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(chatApi).toHaveBeenCalled();
    expect(wrapper.text()).toContain('审批单共 3 条');

    wrapper.unmount();
  });

  /** jsdom 没有 PointerEvent，用普通 Event 挂上坐标字段即可驱动窗口级监听 */
  function pointerEvent(type: string, clientX: number, clientY: number) {
    const event = new Event(type, { bubbles: true });
    Object.assign(event, { button: 0, clientX, clientY });
    return event;
  }

  /** VTU 的 trigger 在 jsdom 下无法覆写 MouseEvent 的 clientX，直接派发原生事件 */
  function pointerDown(element: Element, clientX: number, clientY: number) {
    element.dispatchEvent(pointerEvent('pointerdown', clientX, clientY));
  }

  function dragBy(
    element: Element,
    from: [number, number],
    to: [number, number],
  ) {
    pointerDown(element, from[0], from[1]);
    window.dispatchEvent(pointerEvent('pointermove', to[0], to[1]));
    window.dispatchEvent(pointerEvent('pointerup', to[0], to[1]));
  }

  it('拖拽悬浮按钮可移动到任意位置，拖拽结束时不会误触发开合', async () => {
    const router = makeRouter();
    await router.push('/approval/mine');
    await router.isReady();

    const wrapper = mount(AiAssistant, {
      attachTo: document.body,
      global: { plugins: [router] },
    });
    const trigger = wrapper.get('[data-ai-assistant-trigger]');
    expect(trigger.attributes('data-ai-assistant-dragged')).toBe('false');

    // 默认锚点约在 (964, 708)，拖到左上方；窗口级 pointermove 接管后续轨迹
    dragBy(trigger.element, [964, 708], [400, 300]);
    await nextTick();

    expect(trigger.attributes('data-ai-assistant-dragged')).toBe('true');
    expect(trigger.attributes('style')).toContain('left: 400px');
    expect(trigger.attributes('style')).toContain('top: 300px');
    expect(localStorage.getItem('antdv:ai-assistant:position')).toContain(
      '"x":400',
    );

    // 拖拽尾巴的 click 必须被吞掉，面板保持关闭
    await trigger.trigger('click');
    expect(wrapper.find('[data-copilot-panel]').exists()).toBe(false);

    // 下一次正常点击照旧打开，面板跟随锚点并且可以一键复位
    await trigger.trigger('click');
    const panel = wrapper.get('[data-copilot-panel]');
    expect(panel.attributes('style')).toContain('left:');
    expect(panel.attributes('style')).toContain('top:');
    expect(wrapper.get('[data-ai-assistant-drag-handle]').exists()).toBe(true);

    await wrapper.get('[data-ai-assistant-reset]').trigger('click');
    expect(trigger.attributes('data-ai-assistant-dragged')).toBe('false');
    expect(trigger.attributes('style') ?? '').not.toContain('left:');

    wrapper.unmount();
  });

  it('拖拽不会越过视口边界，小幅位移仍算点击', async () => {
    const router = makeRouter();
    await router.push('/approval/mine');
    await router.isReady();

    const wrapper = mount(AiAssistant, {
      attachTo: document.body,
      global: { plugins: [router] },
    });
    const trigger = wrapper.get('[data-ai-assistant-trigger]');

    dragBy(trigger.element, [964, 708], [964 + 2, 708 + 1]);
    await nextTick();
    expect(trigger.attributes('data-ai-assistant-dragged')).toBe('false');
    await trigger.trigger('click');
    expect(wrapper.find('[data-copilot-panel]').exists()).toBe(true);

    // 再往右下角猛拖，坐标必须被夹在可视区内
    dragBy(trigger.element, [964, 708], [99_999, 99_999]);
    await nextTick();
    const style = trigger.attributes('style') ?? '';
    expect(style).toContain('left: 972px');
    expect(style).toContain('top: 716px');

    wrapper.unmount();
  });
});
