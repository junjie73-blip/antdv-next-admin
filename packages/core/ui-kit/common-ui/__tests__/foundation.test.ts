import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

import AlertRuleEditor from '../src/components/foundation/AlertRuleEditor.vue';
import ConfirmActionDialog from '../src/components/foundation/ConfirmActionDialog.vue';
import PasswordStrengthMeter from '../src/components/foundation/PasswordStrengthMeter.vue';
import RecycleBinPanel from '../src/components/foundation/RecycleBinPanel.vue';
import TenantSwitcher from '../src/components/foundation/TenantSwitcher.vue';

const findByTestId = (wrapper: ReturnType<typeof mount>, id: string) =>
  wrapper.find(`[data-foundation="${id}"]`);

describe('PasswordStrengthMeter', () => {
  it('空密码显示未设置且进度为 0', () => {
    const wrapper = mount(PasswordStrengthMeter);
    expect(findByTestId(wrapper, 'password-strength-label').text()).toBe('未设置');
    expect(findByTestId(wrapper, 'password-strength-bar').attributes('style')).toContain('width: 0%');
    expect(wrapper.find('[role="progressbar"]').attributes('aria-valuenow')).toBe('0');
    expect(findByTestId(wrapper, 'password-strength-issues').exists()).toBe(false);
  });

  it('根据密码复杂度给出弱/中/强三档', () => {
    const weak = mount(PasswordStrengthMeter, { props: { password: 'a' } });
    expect(findByTestId(weak, 'password-strength-label').text()).toBe('弱');
    const medium = mount(PasswordStrengthMeter, { props: { password: 'abcdefgh' } });
    expect(findByTestId(medium, 'password-strength-label').text()).toBe('中');
    const strong = mount(PasswordStrengthMeter, {
      props: { password: 'Abcdefgh1!@#' },
    });
    expect(findByTestId(strong, 'password-strength-label').text()).toBe('强');
    expect(findByTestId(strong, 'password-strength-bar').classes()).toContain('bg-emerald-500');
  });

  it('外部 score 优先并展示问题明细与策略提示', async () => {
    const wrapper = mount(PasswordStrengthMeter, {
      props: {
        password: 'a',
        score: 10,
        issues: [{ code: 'length', message: '太短' }],
        policy: {
          forbidCommon: true,
          forbidSequential: true,
          historySize: 3,
          maxAgeDays: 90,
          maxLength: 64,
          minLength: 8,
          requireDigit: true,
          requireLower: false,
          requireSymbol: false,
          requireUpper: false,
        },
      },
    });
    expect(wrapper.find('[role="progressbar"]').attributes('aria-valuenow')).toBe('10');
    expect(findByTestId(wrapper, 'password-strength-issues').text()).toContain('太短');
    await wrapper.setProps({ issues: [] });
    expect(wrapper.text()).toContain('至少 8 位');
  });
});

describe('ConfirmActionDialog', () => {
  const baseProps = {
    open: true,
    title: '删除用户',
    description: '删除后不可恢复',
    subject: '42',
    confirmText: '删除用户',
  };

  it('关闭时不渲染，标题与说明正确', async () => {
    const wrapper = mount(ConfirmActionDialog, {
      props: { ...baseProps, open: false },
      global: { stubs: { Teleport: true } },
    });
    expect(findByTestId(wrapper, 'confirm-dialog').exists()).toBe(false);
    await wrapper.setProps({ open: true });
    expect(findByTestId(wrapper, 'confirm-dialog').attributes('aria-label')).toBe('删除用户');
    expect(wrapper.text()).toContain('删除后不可恢复');
    wrapper.unmount();
  });

  it('确认与取消各自发出事件并关闭', async () => {
    const wrapper = mount(ConfirmActionDialog, {
      props: baseProps,
      global: { stubs: { Teleport: true } },
    });
    await findByTestId(wrapper, 'confirm-accept').trigger('click');
    expect(wrapper.emitted('confirm')?.[0]).toEqual(['42']);
    expect(wrapper.emitted('update:open')?.[0]).toEqual([false]);

    await wrapper.setProps({ open: true });
    const buttons = wrapper.findAll('button');
    await buttons[0]?.trigger('click');
    expect(wrapper.emitted('cancel')).toHaveLength(1);
    wrapper.unmount();
  });

  it('requirePhrase 必须输入一致短语，loading 时禁用', async () => {
    const wrapper = mount(ConfirmActionDialog, {
      props: { ...baseProps, requirePhrase: true },
      global: { stubs: { Teleport: true } },
    });
    const accept = findByTestId(wrapper, 'confirm-accept');
    expect(accept.attributes('disabled')).toBeDefined();
    await findByTestId(wrapper, 'confirm-phrase').setValue('41');
    expect(findByTestId(wrapper, 'confirm-accept').attributes('disabled')).toBeDefined();
    await findByTestId(wrapper, 'confirm-phrase').setValue('42');
    expect(findByTestId(wrapper, 'confirm-accept').attributes('disabled')).toBeUndefined();
    await wrapper.setProps({ loading: true });
    expect(findByTestId(wrapper, 'confirm-accept').attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('处理中');
    wrapper.unmount();
  });

  it('点击遮罩与 Esc 都能取消', async () => {
    const wrapper = mount(ConfirmActionDialog, {
      props: baseProps,
      global: { stubs: { Teleport: true } },
    });
    await findByTestId(wrapper, 'confirm-dialog').trigger('click');
    expect(wrapper.emitted('cancel')).toHaveLength(1);
    await wrapper.setProps({ open: true });
    await findByTestId(wrapper, 'confirm-dialog').trigger('keydown.esc');
    expect(wrapper.emitted('cancel')).toHaveLength(2);
    wrapper.unmount();
  });

  it('danger 样式使用 destructive 按钮', () => {
    const wrapper = mount(ConfirmActionDialog, {
      props: { ...baseProps, danger: true },
      global: { stubs: { Teleport: true } },
    });
    expect(findByTestId(wrapper, 'confirm-accept').classes().join(' ')).toContain('destructive');
    wrapper.unmount();
  });
});

describe('TenantSwitcher', () => {
  const options = [
    { label: '默认租户', value: 'default' },
    { label: '企业租户', value: 'acme' },
    { label: '停用租户', value: 'disabled', disabled: true },
  ];

  it('渲染选项并按选择发出事件', async () => {
    const wrapper = mount(TenantSwitcher, {
      props: { modelValue: 'default', options },
    });
    expect(findByTestId(wrapper, 'tenant-select').findAll('option')).toHaveLength(3);
    await findByTestId(wrapper, 'tenant-select').setValue('acme');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['acme']);
    expect(wrapper.emitted('change')?.[0]).toEqual(['acme']);
  });

  it('loading 与 disabled 都禁用下拉，loading 文案与当前名可见', async () => {
    const wrapper = mount(TenantSwitcher, {
      props: { modelValue: 'acme', options, loading: true },
    });
    expect(findByTestId(wrapper, 'tenant-select').attributes('disabled')).toBeDefined();
    expect(findByTestId(wrapper, 'tenant-loading').text()).toBe('切换中…');
    await wrapper.setProps({ loading: false, disabled: true });
    expect(findByTestId(wrapper, 'tenant-select').attributes('disabled')).toBeDefined();
    expect(findByTestId(wrapper, 'tenant-current').text()).toBe('企业租户');
    await wrapper.setProps({ modelValue: 'missing' });
    expect(findByTestId(wrapper, 'tenant-current').text()).toBe('missing');
  });
});

describe('RecycleBinPanel', () => {
  const entries = [
    {
      deletedAt: '2026-12-05T00:00:00.000Z',
      id: 1,
      label: '用户A',
      table: 'tb_user',
    },
  ];

  it('空态与加载态互斥', async () => {
    const wrapper = mount(RecycleBinPanel, { props: { entries: [], emptyText: '没有记录' } });
    expect(findByTestId(wrapper, 'recycle-empty').text()).toBe('没有记录');
    await wrapper.setProps({ loading: true });
    expect(findByTestId(wrapper, 'recycle-loading').exists()).toBe(true);
    expect(findByTestId(wrapper, 'recycle-empty').exists()).toBe(false);
  });

  it('列表事件与按钮禁用状态', async () => {
    const wrapper = mount(RecycleBinPanel, { props: { entries, total: 1 } });
    await findByTestId(wrapper, 'recycle-restore-1').trigger('click');
    expect(wrapper.emitted('restore')?.[0]).toEqual([entries[0]]);
    await findByTestId(wrapper, 'recycle-restore-all').trigger('click');
    expect(wrapper.emitted('restoreAll')).toHaveLength(1);
    await findByTestId(wrapper, 'recycle-refresh').trigger('click');
    expect(wrapper.emitted('refresh')).toHaveLength(1);
    await wrapper.setProps({ restoring: true });
    expect(findByTestId(wrapper, 'recycle-restore-1').attributes('disabled')).toBeDefined();
    expect(findByTestId(wrapper, 'recycle-restore-all').attributes('disabled')).toBeDefined();
    await wrapper.setProps({ restoring: false, loading: true });
    expect(findByTestId(wrapper, 'recycle-refresh').attributes('disabled')).toBeDefined();
  });
});

describe('AlertRuleEditor', () => {
  const rules = [
    {
      description: '错误率过高',
      durationMs: 120_000,
      enabled: true,
      id: 'error-rate',
      metric: 'errorRate',
      name: '错误率',
      operator: '>' as const,
      severity: 'warning' as const,
      threshold: 5,
    },
  ];

  it('空态展示提示', () => {
    const wrapper = mount(AlertRuleEditor, { props: { modelValue: [] } });
    expect(findByTestId(wrapper, 'alert-rule-empty').exists()).toBe(true);
  });

  it('编辑规则各字段并发出更新', async () => {
    const wrapper = mount(AlertRuleEditor, {
      props: { modelValue: rules, metrics: ['errorRate', 'slowSqlCount'] },
    });
    expect(findByTestId(wrapper, 'alert-rule-row').exists()).toBe(true);
    await findByTestId(wrapper, 'alert-name-0').setValue('新名称');
    expect((wrapper.emitted('update:modelValue')?.[0]?.[0] as typeof rules)[0]?.name).toBe('新名称');
    await findByTestId(wrapper, 'alert-metric-0').setValue('slowSqlCount');
    await findByTestId(wrapper, 'alert-operator-0').setValue('<=');
    await findByTestId(wrapper, 'alert-threshold-0').setValue('9');
    await findByTestId(wrapper, 'alert-enabled-0').setValue(false);
    const updated = wrapper.emitted('update:modelValue')?.at(-1)?.[0] as typeof rules;
    expect(updated[0]).toMatchObject({
      metric: 'slowSqlCount',
      operator: '<=',
      threshold: 9,
      enabled: false,
    });
  });

  it('移除、试运行与保存事件', async () => {
    const wrapper = mount(AlertRuleEditor, { props: { modelValue: rules } });
    await findByTestId(wrapper, 'alert-save').trigger('click');
    expect(wrapper.emitted('save')?.[0]?.[0]).toEqual(rules);
    const testButton = wrapper.findAll('button').find((item) => item.text() === '试运行');
    await testButton?.trigger('click');
    expect(wrapper.emitted('test')).toHaveLength(1);
    const remove = wrapper.findAll('button').find((item) => item.text() === '移除');
    await remove?.trigger('click');
    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toEqual([]);
    await wrapper.setProps({ saving: true });
    expect(findByTestId(wrapper, 'alert-save').attributes('disabled')).toBeDefined();
  });

  it('保留自定义指标与未知运算符选项', () => {
    const custom = [{ ...rules[0]!, metric: 'customMetric', operator: '==' as const }];
    const wrapper = mount(AlertRuleEditor, { props: { modelValue: custom, metrics: [] } });
    expect(findByTestId(wrapper, 'alert-metric-0').findAll('option')).toHaveLength(1);
    expect(findByTestId(wrapper, 'alert-operator-0').findAll('option')).toHaveLength(5);
    expect(vi.isMockFunction(wrapper.emitted)).toBe(false);
  });
});
