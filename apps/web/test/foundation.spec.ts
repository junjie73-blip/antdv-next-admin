import { describe, expect, it, vi } from 'vitest';

import * as foundation from '../server/foundation';
import {
  confirmSecret,
  getTenantQuotaConfig,
  setTenantQuotaConfig,
} from '../server/foundation/runtime';
import {
  DEFAULT_PASSWORD_POLICY,
  attemptKey,
  createMemoryAttemptStore,
  evaluatePassword,
  inspectLockState,
  isPasswordExpired,
  registerFailure,
  registerSuccess,
} from '../server/foundation/password-policy';
import {
  decryptField,
  decryptFields,
  encryptField,
  encryptFields,
  fieldCryptoStatus,
} from '../server/foundation/field-crypto';
import {
  consumeConfirmToken,
  createMemoryConfirmStore,
  issueConfirmToken,
  verifyConfirmToken,
} from '../server/foundation/confirm-token';
import {
  backoffDelay,
  createDeadLetterQueue,
  errorMessage,
  retryWithBackoff,
} from '../server/foundation/retry';
import {
  buildTemplate,
  importRows,
  neutralizeCell,
  parseCsv,
  stringifyCsv,
} from '../server/foundation/import-export';
import {
  isRecycleTable,
  listRecycleBin,
  restoreRecycleEntries,
} from '../server/foundation/recycle-bin';
import {
  checkTenantQuota,
  consumeTenantQuota,
  parseTenantQuotaConfig,
} from '../server/foundation/tenant-quota';
import {
  DEFAULT_ALERT_RULES,
  evaluateAlertRules,
  sustainedHit,
} from '../server/foundation/alert-rules';
import {
  configureDictCache,
  dictCacheVersion,
  getCachedDictTypes,
  invalidateDictCache,
  queryCachedDictTypes,
} from '../server/foundation/cache';

const T0 = Date.parse('2026-12-05T00:00:00.000Z');
const cryptoEnv = { FIELD_CRYPTO_KEY: 'foundation-test-secret-key-0123456789' };

describe('密码策略与账号锁定', () => {
  it('校验长度、数字、常见口令与连续字符', () => {
    const short = evaluatePassword('a1', DEFAULT_PASSWORD_POLICY);
    expect(short.valid).toBe(false);
    expect(short.issues.map((issue) => issue.code)).toContain('length');

    const common = evaluatePassword('admin123', DEFAULT_PASSWORD_POLICY);
    expect(common.issues.map((issue) => issue.code)).toContain('common');

    const sequential = evaluatePassword('abc12345', {
      ...DEFAULT_PASSWORD_POLICY,
      forbidCommon: false,
    });
    expect(sequential.issues.map((issue) => issue.code)).toContain('sequential');

    const strong = evaluatePassword('Antdv@2026', {
      ...DEFAULT_PASSWORD_POLICY,
      requireUpper: true,
      requireSymbol: true,
    });
    expect(strong.valid).toBe(true);
    expect(strong.score).toBeGreaterThan(70);
  });

  it('支持大小写/符号必填与历史密码校验', () => {
    const result = evaluatePassword(
      'antdv2026',
      {
        ...DEFAULT_PASSWORD_POLICY,
        requireLower: true,
        requireUpper: true,
        requireSymbol: true,
      },
      ['antdv2026'],
    );
    const codes = result.issues.map((issue) => issue.code);
    expect(codes).toEqual(expect.arrayContaining(['upper', 'symbol', 'reused']));
    expect(result.score).toBeGreaterThanOrEqual(0);
  });

  it('非字符串输入按空密码处理', () => {
    expect(evaluatePassword(undefined).issues[0]?.code).toBe('length');
  });

  it('密码过期判断覆盖缺失时间、关闭策略与正常时间', () => {
    expect(isPasswordExpired(undefined, T0)).toBe(true);
    expect(isPasswordExpired('invalid', T0)).toBe(true);
    expect(isPasswordExpired('2026-12-01T00:00:00.000Z', T0, { ...DEFAULT_PASSWORD_POLICY, maxAgeDays: 0 })).toBe(false);
    expect(isPasswordExpired('2026-01-01T00:00:00.000Z', T0)).toBe(true);
    expect(isPasswordExpired('2026-12-04T00:00:00.000Z', T0)).toBe(false);
  });

  it('失败达阈值后锁定，成功清空状态', () => {
    const store = createMemoryAttemptStore();
    const key = attemptKey('Admin', '127.0.0.1');
    expect(key).toBe('admin@127.0.0.1');
    let state = inspectLockState(key, store, T0);
    expect(state.locked).toBe(false);

    for (let index = 0; index < 4; index += 1) {
      state = registerFailure(key, store, T0 + index * 1000);
    }
    expect(state.attempts).toBe(4);
    expect(state.remaining).toBe(1);
    state = registerFailure(key, store, T0 + 4000);
    expect(state.locked).toBe(true);
    expect(state.attempts).toBe(5);

    state = registerSuccess(key, store, T0 + 5000);
    expect(state.attempts).toBe(0);
    expect(store.get(key)).toBeUndefined();
  });

  it('锁定到期与滑动窗口过期后重置计数', () => {
    const store = createMemoryAttemptStore();
    const key = 'user@ip';
    const options = { lockMs: 5000, maxAttempts: 2, windowMs: 10_000 };
    registerFailure(key, store, T0, options);
    registerFailure(key, store, T0 + 1000, options);
    expect(inspectLockState(key, store, T0 + 2000, options).locked).toBe(true);
    expect(inspectLockState(key, store, T0 + 7000, options).locked).toBe(false);
    expect(inspectLockState(key, store, T0 + 20_000, options).attempts).toBe(0);
  });
});

describe('敏感字段加密', () => {
  it('未配置或短密钥时关闭加密并原样返回', () => {
    expect(fieldCryptoStatus({}).enabled).toBe(false);
    expect(fieldCryptoStatus({ FIELD_CRYPTO_KEY: 'short' }).enabled).toBe(false);
    expect(encryptField('plain', {})).toBe('plain');
    expect(decryptField('plain', {})).toBe('plain');
  });

  it('AES-GCM 加解密往返，且相同明文密文不同', () => {
    const first = encryptField('13800000000', cryptoEnv);
    const second = encryptField('13800000000', cryptoEnv);
    expect(first).toMatch(/^v1\./);
    expect(first).not.toBe(second);
    expect(decryptField(first, cryptoEnv)).toBe('13800000000');
  });

  it('密文损坏、版本错误或密钥错误时返回 null', () => {
    const encrypted = encryptField('secret', cryptoEnv);
    expect(decryptField('v1.bad.bad.bad', cryptoEnv)).toBeNull();
    expect(decryptField('v2.aaa.bbb.ccc', cryptoEnv)).toBeNull();
    expect(decryptField(encrypted, { FIELD_CRYPTO_KEY: 'another-secret-key-123456' })).toBeNull();
    expect(decryptField(null, cryptoEnv)).toBeNull();
  });

  it('批量字段加解密只处理字符串字段', () => {
    const source = { id: 1, phone: '13800000000', token: null };
    const encrypted = encryptFields(source, ['phone', 'token', 'missing'], cryptoEnv);
    expect(typeof encrypted.phone).toBe('string');
    expect(encrypted.id).toBe(1);
    expect(encrypted.token).toBeNull();
    const decrypted = decryptFields({ ...encrypted, id: 1 }, ['phone'], cryptoEnv);
    expect(decrypted.phone).toBe('13800000000');
  });
});

describe('危险操作二次确认', () => {
  const input = {
    action: 'user.remove',
    actor: 'admin',
    nonce: 'nonce-1',
    subject: '42',
  };

  it('签发、验签与一次性消费', () => {
    const store = createMemoryConfirmStore();
    const issued = issueConfirmToken(input, 'confirm-secret', T0, store);
    expect(issued.token).toContain('.');
    expect(verifyConfirmToken(issued.token, 'confirm-secret', T0 + 1000)?.subject).toBe('42');
    expect(consumeConfirmToken(issued.token, 'confirm-secret', T0 + 1000, store)?.action).toBe('user.remove');
    expect(consumeConfirmToken(issued.token, 'confirm-secret', T0 + 1000, store)).toBeNull();
  });

  it('篡改、过期、缺段和非 JSON 令牌全部拒绝', () => {
    const store = createMemoryConfirmStore();
    const issued = issueConfirmToken(input, 'confirm-secret', T0, store);
    expect(verifyConfirmToken(`${issued.token}x`, 'confirm-secret', T0)).toBeNull();
    expect(verifyConfirmToken(issued.token, 'confirm-secret', T0 + 400_000)).toBeNull();
    expect(verifyConfirmToken('bad', 'confirm-secret', T0)).toBeNull();
    expect(verifyConfirmToken('e30.bad', 'confirm-secret', T0)).toBeNull();
    expect(verifyConfirmToken(issued.token, '', T0)).toBeNull();
    expect(consumeConfirmToken(issued.token, 'confirm-secret', T0 + 400_000, store)).toBeNull();
  });

  it('密钥为空时拒绝签发', () => {
    expect(() => issueConfirmToken(input, '', T0, createMemoryConfirmStore())).toThrow();
  });
});

describe('重试与死信队列', () => {
  it('退避时间受上限与抖动约束', () => {
    vi.spyOn(Math, 'random').mockReturnValue(1);
    expect(backoffDelay(1, 100, 250)).toBe(100);
    expect(backoffDelay(10, 100, 250)).toBe(250);
    expect(backoffDelay(0, 100, 500, () => 0)).toBe(50);
    vi.restoreAllMocks();
  });

  it('成功时返回尝试次数，不触发重试回调', async () => {
    const onRetry = vi.fn();
    const result = await retryWithBackoff(() => 42, {
      attempts: 3,
      onRetry,
      sleep: async () => {},
    });
    expect(result).toEqual({ attempts: 1, ok: true, value: 42 });
    expect(onRetry).not.toHaveBeenCalled();
  });

  it('失败后按策略重试并耗尽', async () => {
    const onRetry = vi.fn();
    const sleep = vi.fn(async () => {});
    const task = vi.fn(() => {
      throw new Error('boom');
    });
    const result = await retryWithBackoff(task, {
      attempts: 3,
      baseDelayMs: 10,
      onRetry,
      random: () => 0,
      sleep,
    });
    expect(result.ok).toBe(false);
    expect(result.attempts).toBe(3);
    expect(onRetry).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(errorMessage(result.error)).toBe('boom');
    expect(errorMessage('raw')).toBe('raw');
    expect(errorMessage(null)).toBe('');
  });

  it('shouldRetry 为 false 时立即停止', async () => {
    const result = await retryWithBackoff(
      () => {
        throw new Error('no retry');
      },
      { attempts: 5, shouldRetry: () => false, sleep: async () => {} },
    );
    expect(result.attempts).toBe(1);
  });

  it('死信队列有界且可清理', () => {
    const queue = createDeadLetterQueue({ limit: 2 });
    queue.push({ error: 'a', key: '1', payload: null, retries: 0 });
    queue.push({ error: 'b', key: '2', payload: null, retries: 1 });
    queue.push({ error: 'c', key: '3', payload: null, retries: 2, failedAt: T0 });
    expect(queue.list().map((item) => item.key)).toEqual(['2', '3']);
    expect(queue.list()[1]?.failedAt).toBe(T0);
    expect(queue.size()).toBe(2);
    queue.clear();
    expect(queue.size()).toBe(0);
  });
});

describe('通用导入导出', () => {
  it('解析引号、转义、CRLF 与空行', () => {
    const rows = parseCsv('a,b\r\n"x,1","he said ""hi"""\r\n\r\n');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x,1', 'he said "hi"'],
    ]);
    expect(parseCsv(null)).toEqual([]);
  });

  it('CSV 序列化带 BOM 并转义公式注入', () => {
    const csv = stringifyCsv([['=SUM(A1)', 'hello,world'], ['plain', 'line\nbreak']], ['a', 'b']);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=");
    expect(csv).toContain('"hello,world"');
    expect(neutralizeCell('@cmd')).toBe("'@cmd");
    expect(neutralizeCell(null)).toBe('');
  });

  it('生成模板并校验导入行', () => {
    const columns = [
      { key: 'name', label: '姓名', required: true },
      {
        key: 'age',
        label: '年龄',
        validate: (value: string) => (/^\d+$/.test(value) ? null : '年龄必须是数字'),
        transform: (value: string) => Number(value),
      },
    ];
    expect(buildTemplate(columns)).toContain('姓名,年龄');
    const result = importRows('姓名,年龄\n张三,20\n,18\n李四,abc', { columns, maxRows: 10 });
    expect(result.successCount).toBe(1);
    expect(result.rows[0]).toEqual({ name: '张三', age: 20 });
    expect(result.failCount).toBe(2);
    expect(result.errors.map((error) => error.message)).toContain('年龄必须是数字');
  });

  it('空输入、缺列与行数上限都给出错误', () => {
    const columns = [{ key: 'name', label: '姓名', required: true }];
    expect(importRows('', { columns }).total).toBe(0);
    const missing = importRows('其他\n值', { columns });
    expect(missing.errors[0]?.message).toContain('缺少必填列');
    const limited = importRows('姓名\n张三\n李四', { columns, maxRows: 1 });
    expect(limited.errors.some((error) => error.message.includes('最多导入'))).toBe(true);
  });
});

describe('回收站、租户配额与告警规则', () => {
  const store = {
    list: () => ({
      list: [
        { id: 1, deleted: 1, deleted_at: '2026-12-04T00:00:00.000Z', name: '管理员' },
        { id: 2, deleted: 1, deleted_at: '2026-12-03T00:00:00.000Z', title: '公告' },
        { id: 3, deleted: 0, deleted_at: null, name: '正常' },
      ],
      total: 3,
    }),
    restore: (table: string, id: unknown) => table === 'tb_user' && id === 1,
  };

  it('白名单校验与分页列表', () => {
    expect(isRecycleTable('tb_user')).toBe(true);
    expect(isRecycleTable('tb_secret')).toBe(false);
    const page = listRecycleBin(
      { keyword: '管理', pageNum: 1, pageSize: 10, table: 'tb_user' },
      store as never,
    );
    expect(page.total).toBe(1);
    expect(page.list[0]?.label).toBe('管理员');
    expect(listRecycleBin({ table: 'tb_secret' }, store as never).total).toBe(0);
    expect(listRecycleBin({ pageNum: 2, pageSize: 1 }, store as never).list).toHaveLength(1);
  });

  it('批量恢复统计成功与失败', () => {
    const result = restoreRecycleEntries(
      [
        { table: 'tb_user', id: 1 },
        { table: 'tb_user', id: 2 },
        { table: 'tb_secret', id: 1 },
      ],
      store as never,
    );
    expect(result).toEqual({ failed: 2, restored: 1 });
  });

  it('配额配置解析容错，检查与扣减按租户隔离', () => {
    expect(parseTenantQuotaConfig(undefined).enabled).toBe(false);
    expect(parseTenantQuotaConfig('{bad').enabled).toBe(false);
    const config = parseTenantQuotaConfig(
      JSON.stringify({
        enabled: true,
        rules: {
          acme: [{ resource: 'users', limit: 2 }],
          invalid: [{ resource: 'users', limit: 'bad' }],
        },
      }),
    );
    expect(config.rules.invalid).toEqual([]);
    const usage: Record<string, number> = { users: 1 };
    expect(checkTenantQuota('acme', usage, config).allowed).toBe(true);
    expect(consumeTenantQuota('acme', usage, config, 'users')).toBe(true);
    expect(consumeTenantQuota('acme', usage, config, 'users')).toBe(false);
    expect(consumeTenantQuota('other', {}, config, 'users')).toBe(true);
    expect(consumeTenantQuota('acme', { users: 0 }, config, 'other', 1)).toBe(true);
  });

  it('告警规则支持比较符、禁用与持续命中', () => {
    const rules = [
      ...DEFAULT_ALERT_RULES,
      {
        description: '低于阈值',
        durationMs: 120_000,
        enabled: true,
        id: 'low',
        metric: 'healthyRate',
        name: '健康率',
        operator: '<' as const,
        severity: 'warning' as const,
        threshold: 90,
      },
      {
        description: '等于阈值',
        durationMs: 0,
        enabled: false,
        id: 'disabled',
        metric: 'errorRate',
        name: '禁用',
        operator: '==' as const,
        severity: 'info' as const,
        threshold: 6,
      },
    ];
    const snapshot = { errorRate: 6, healthyRate: 80, slowSqlCount: 21 };
    const result = evaluateAlertRules(rules, snapshot);
    expect(result.total).toBe(3);
    expect(result.hits.map((hit) => hit.rule.id)).toContain('low');
    expect(evaluateAlertRules(rules, { errorRate: undefined }).total).toBe(0);
    expect(
      sustainedHit(rules[2]!, [
        { healthyRate: 80 },
        { healthyRate: 80 },
      ]),
    ).toBe(true);
    expect(sustainedHit(rules[2]!, [{ healthyRate: 95 }])).toBe(false);
    expect(sustainedHit(rules[3]!, [{ errorRate: 6 }, { errorRate: 6 }])).toBe(false);
  });

  it('字典缓存按 TTL 与版本号失效', () => {
    configureDictCache({ ttlMs: 1000 });
    const version = dictCacheVersion();
    const first = getCachedDictTypes(T0);
    expect(first.length).toBeGreaterThan(0);
    expect(getCachedDictTypes(T0 + 500)).toEqual(first);
    expect(queryCachedDictTypes(first[0]?.typeCode, T0 + 500).length).toBe(1);
    expect(queryCachedDictTypes('__not_exists__', T0 + 500)).toEqual([]);
    expect(getCachedDictTypes(T0 + 2000).length).toBeGreaterThan(0);
    invalidateDictCache();
    expect(dictCacheVersion()).toBe(version + 1);
  });
});

describe('底座运行态与统一出口', () => {
  it('统一出口导出全部能力模块', () => {
    expect(foundation.evaluatePassword).toBeTypeOf('function');
    expect(foundation.encryptField).toBeTypeOf('function');
    expect(foundation.issueConfirmToken).toBeTypeOf('function');
    expect(foundation.retryWithBackoff).toBeTypeOf('function');
    expect(foundation.parseCsv).toBeTypeOf('function');
    expect(foundation.listRecycleBin).toBeTypeOf('function');
    expect(foundation.checkTenantQuota).toBeTypeOf('function');
    expect(foundation.evaluateAlertRules).toBeTypeOf('function');
    expect(foundation.queryCachedDictTypes).toBeTypeOf('function');
  });

  it('运行态租户配额可替换，确认密钥有稳定兜底', () => {
    const original = getTenantQuotaConfig();
    const config = parseTenantQuotaConfig(
      JSON.stringify({ enabled: true, rules: { acme: [{ resource: 'users', limit: 1 }] } }),
    );
    setTenantQuotaConfig(config);
    expect(getTenantQuotaConfig()).toBe(config);
    setTenantQuotaConfig(original);
    expect(confirmSecret().length).toBeGreaterThan(0);
    expect(vi.isMockFunction(getTenantQuotaConfig)).toBe(false);
  });
});
