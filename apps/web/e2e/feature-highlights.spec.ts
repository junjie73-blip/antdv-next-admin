import type { APIRequestContext } from '@playwright/test';

import { expect, test } from '@playwright/test';

import { ACCOUNT, go, signIn } from './utils/app';

async function adminRequest(context: APIRequestContext) {
  const response = await context.post('/api/auth/login', {
    data: { password: ACCOUNT.password, username: ACCOUNT.username },
  });
  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as {
    data?: { token?: string; user?: { token?: string } };
  };
  const token = body.data?.user?.token ?? body.data?.token;
  expect(token, '登录必须返回 token').toBeTruthy();
  return {
    Authorization: `Bearer ${token}`,
  };
}

test('审批流程编排器：模板可打开编辑器并模拟回放', async ({ page, request }) => {
  const headers = await adminRequest(request);
  const code = `E2E-FLOW-${Date.now()}`;
  const created = await request.post('/api/approval/template', {
    data: {
      code,
      description: '端到端用例创建的编排模板',
      edges: [
        { source: 'n1', target: 'n2' },
        { source: 'n2', target: 'n3' },
      ],
      mode: 'sequential',
      name: 'E2E 编排模板',
      nodes: [
        {
          approverRule: 'initiator',
          assignee: 'admin',
          dueHours: 24,
          id: 'n1',
          mode: 'sequential',
          name: '发起人确认',
          position: { x: 40, y: 80 },
          required: true,
          type: 'approval',
        },
        {
          approverRule: 'leader',
          assignee: 'admin',
          dueHours: 24,
          id: 'n2',
          mode: 'sequential',
          name: '直属上级审批',
          position: { x: 320, y: 80 },
          required: true,
          type: 'approval',
        },
        {
          approverRule: 'fixed',
          assignee: 'admin',
          dueHours: 24,
          id: 'n3',
          mode: 'sequential',
          name: '归档',
          position: { x: 600, y: 80 },
          required: false,
          type: 'archive',
        },
      ],
      status: 'enabled',
    },
    headers,
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  try {
    await signIn(page);
    await go(page, '/approval/template');

    const list = page.getByTestId('approval-template-page');
    await expect(list).toBeVisible();
    await expect(list.getByText(code)).toBeVisible();

    const row = page.locator('tr', { hasText: code });
    await row.getByTestId('approval-template-edit').click();

    const editor = page.getByTestId('approval-editor');
    await expect(editor).toBeVisible();
    await expect(editor.getByTestId('approval-node')).toHaveCount(3);

    await editor.getByTestId('approval-simulate').click();
    await expect(editor.getByTestId('approval-simulation')).toContainText(
      '直属上级审批',
      { timeout: 15_000 },
    );
  } finally {
    const id = ((await created.json()) as { data?: { id?: number } }).data?.id;
    if (id) await request.delete(`/api/approval/template/${id}`, { headers });
  }
});

test('AI Copilot：自然语言查询审批数据', async ({ page }) => {
  await signIn(page);
  // 工具白名单来自 route.meta.aiContext；必须在声明 query_approvals 的页面验证
  await go(page, '/approval/mine');

  await page.locator('[data-ai-assistant-trigger]').click();
  await expect(page.locator('[data-copilot-panel]')).toBeVisible();

  await page.getByTestId('copilot-input').fill('有哪些待我审批的单据');
  await page.getByTestId('copilot-send').click();

  await expect(page.getByTestId('copilot-business-result')).toBeVisible({
    timeout: 20_000,
  });
});

test('AI Copilot：危险操作必须人工确认，取消不执行写操作', async ({ page }) => {
  await signIn(page);
  await go(page, '/approval/mine');

  await page.locator('[data-ai-assistant-trigger]').click();
  await page.getByTestId('copilot-input').fill('通过审批单 #999999');
  await page.getByTestId('copilot-send').click();

  await expect(page.getByTestId('copilot-confirm')).toBeVisible({
    timeout: 20_000,
  });
  await page.getByTestId('copilot-cancel').click();
  await expect(page.getByText(/已取消/).first()).toBeVisible();
});
