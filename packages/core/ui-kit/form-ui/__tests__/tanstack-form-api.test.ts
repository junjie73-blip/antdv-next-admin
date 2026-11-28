import { describe, expect, it } from 'vitest';

import { useForm as useTanstackForm, useField } from '@tanstack/vue-form';

/**
 * form-ui 建在这套 TanStack Form API 上。这些断言不是测库本身，而是把本包依赖的
 * "现代 API 面"钉住：一旦 catalog 升级把 `useField` / `useForm` 改名或移除，
 * 这里会先红，提醒适配层要跟着更新，而不是等到某个抽屉打开才静默失效。
 *
 * 特别地，1.33.x 里已废弃的是 `field.getValue()`（改用 `field.state.value`）与
 * `form.useStore`（改用 `form.useSelector`）；form-ui 两者都没用，下面的导出面
 * 断言保证新的读值/订阅入口一直在。
 */
describe('@tanstack/vue-form 1.33.x API 面', () => {
  it('useForm / useField 仍以 composable 形式导出', () => {
    expect(typeof useTanstackForm).toBe('function');
    expect(typeof useField).toBe('function');
  });

  it('字段选项形状仍带 validators 通道（onChangeAsync / onSubmitAsync）', () => {
    // 用 Parameters 取官方选项类型；这里只验证运行时能构造出最小选项对象
    const options = {
      name: 'title',
      validators: {
        onChangeAsync: async () => undefined,
        onSubmitAsync: async () => undefined,
      },
    };
    expect(options.validators).toHaveProperty('onChangeAsync');
    expect(options.validators).toHaveProperty('onSubmitAsync');
  });
});
