/**
 * 密码策略与账号锁定（底座能力）
 *
 * 设计边界：
 * - 纯策略 + 可注入状态存储，不依赖 Hono / SQLite，服务端与单测共用同一套规则；
 * - 账号锁定按「用户名 + IP」维度统计，成功登录立即清零，避免误伤换机重试；
 * - 所有时间由调用方注入，测试无需 sleep / fake timers；
 * - 密码只做强度评估，不落库、不进日志，返回的问题码供前端精确提示。
 */

export interface PasswordPolicy {
  forbidCommon: boolean;
  forbidSequential: boolean;
  historySize: number;
  maxAgeDays: number;
  maxLength: number;
  minLength: number;
  requireDigit: boolean;
  requireLower: boolean;
  requireSymbol: boolean;
  requireUpper: boolean;
}

export interface PasswordIssue {
  code:
    | 'common'
    | 'expired'
    | 'length'
    | 'reused'
    | 'sequential'
    | 'upper'
    | 'lower'
    | 'digit'
    | 'symbol';
  message: string;
}

export interface PasswordEvaluation {
  issues: PasswordIssue[];
  score: number;
  valid: boolean;
}

export interface LockState {
  locked: boolean;
  lockUntil: number;
  remaining: number;
  attempts: number;
}

export interface LoginAttemptStore {
  clear(key: string): void;
  get(key: string): LoginAttemptRecord | undefined;
  set(key: string, record: LoginAttemptRecord): void;
}

export interface LoginAttemptRecord {
  attempts: number;
  firstAt: number;
  lockedUntil: number;
}

export interface LockoutOptions {
  lockMs: number;
  maxAttempts: number;
  windowMs: number;
}

export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = {
  forbidCommon: true,
  forbidSequential: true,
  historySize: 3,
  maxAgeDays: 90,
  maxLength: 64,
  minLength: 6,
  requireDigit: true,
  requireLower: false,
  requireSymbol: false,
  requireUpper: false,
};

export const DEFAULT_LOCKOUT: LockoutOptions = {
  lockMs: 15 * 60 * 1000,
  maxAttempts: 5,
  windowMs: 10 * 60 * 1000,
};

/** 常见弱密码：只用于拦截最明显的口令，不假装是泄露库查询 */
const COMMON_PASSWORDS = new Set([
  '123456',
  '12345678',
  '111111',
  '000000',
  'password',
  'admin',
  'admin123',
  'qwerty',
]);

function hasSequential(text: string): boolean {
  if (text.length < 3) return false;
  for (let index = 0; index < text.length - 2; index += 1) {
    const a = text.charCodeAt(index);
    const b = text.charCodeAt(index + 1);
    const c = text.charCodeAt(index + 2);
    if (b === a + 1 && c === b + 1) return true;
    if (b === a - 1 && c === b - 1) return true;
  }
  return false;
}

/** 评估口令强度；历史口令通过 `history` 传入，只有明文哈希后的值也不参与比较 */
export function evaluatePassword(
  password: unknown,
  policy: PasswordPolicy = DEFAULT_PASSWORD_POLICY,
  history: readonly string[] = [],
): PasswordEvaluation {
  const value = typeof password === 'string' ? password : '';
  const issues: PasswordIssue[] = [];

  if (value.length < policy.minLength || value.length > policy.maxLength) {
    issues.push({
      code: 'length',
      message: `密码长度需在 ${policy.minLength}-${policy.maxLength} 位之间`,
    });
  }
  if (policy.requireUpper && !/[A-Z]/.test(value)) {
    issues.push({ code: 'upper', message: '密码需包含大写字母' });
  }
  if (policy.requireLower && !/[a-z]/.test(value)) {
    issues.push({ code: 'lower', message: '密码需包含小写字母' });
  }
  if (policy.requireDigit && !/\d/.test(value)) {
    issues.push({ code: 'digit', message: '密码需包含数字' });
  }
  if (policy.requireSymbol && !/[^\p{L}\p{N}]/u.test(value)) {
    issues.push({ code: 'symbol', message: '密码需包含特殊字符' });
  }
  if (policy.forbidCommon && COMMON_PASSWORDS.has(value.toLowerCase())) {
    issues.push({ code: 'common', message: '密码过于常见，请更换' });
  }
  if (policy.forbidSequential && hasSequential(value)) {
    issues.push({ code: 'sequential', message: '密码不能包含连续字符' });
  }
  if (history.includes(value)) {
    issues.push({ code: 'reused', message: '密码不能与近期使用的相同' });
  }

  const categories = [/[a-z]/, /[A-Z]/, /\d/, /[^\p{L}\p{N}]/u].filter(
    (pattern) => pattern.test(value),
  ).length;
  const rawScore = Math.min(
    100,
    value.length * 6 + categories * 8 - issues.length * 12,
  );
  return {
    issues,
    score: Math.max(0, rawScore),
    valid: issues.length === 0,
  };
}

/** 判断口令是否超过配置的有效期；无更新时间时视为需要更换 */
export function isPasswordExpired(
  updatedAt: unknown,
  now: number,
  policy: PasswordPolicy = DEFAULT_PASSWORD_POLICY,
): boolean {
  const parsed = typeof updatedAt === 'string' ? Date.parse(updatedAt) : NaN;
  if (!Number.isFinite(parsed)) return true;
  if (policy.maxAgeDays <= 0) return false;
  return now - parsed > policy.maxAgeDays * 24 * 60 * 60 * 1000;
}

/** 以 Map 实现的默认尝试记录存储；生产可换成 DB / Redis 实现 */
export function createMemoryAttemptStore(): LoginAttemptStore {
  const records = new Map<string, LoginAttemptRecord>();
  return {
    clear(key) {
      records.delete(key);
    },
    get(key) {
      return records.get(key);
    },
    set(key, record) {
      records.set(key, record);
    },
  };
}

export function attemptKey(username: unknown, ip: unknown = ''): string {
  return `${String(username ?? '').trim().toLowerCase()}@${String(ip ?? '').trim()}`;
}

/** 查询当前锁定状态，不修改存储；过期记录视为未锁定 */
export function inspectLockState(
  key: string,
  store: LoginAttemptStore,
  now: number,
  options: LockoutOptions = DEFAULT_LOCKOUT,
): LockState {
  const record = store.get(key);
  if (!record) return { attempts: 0, locked: false, lockUntil: 0, remaining: 0 };
  if (record.lockedUntil > now) {
    return {
      attempts: record.attempts,
      locked: true,
      lockUntil: record.lockedUntil,
      remaining: Math.ceil((record.lockedUntil - now) / 1000),
    };
  }
  // 窗口滑动结束后清空，下一次失败从 1 开始重新计数
  if (now - record.firstAt > options.windowMs) {
    store.clear(key);
    return { attempts: 0, locked: false, lockUntil: 0, remaining: 0 };
  }
  return {
    attempts: record.attempts,
    locked: false,
    lockUntil: 0,
    remaining: Math.max(0, options.maxAttempts - record.attempts),
  };
}

/** 记录一次失败；达到阈值时切换到锁定态 */
export function registerFailure(
  key: string,
  store: LoginAttemptStore,
  now: number,
  options: LockoutOptions = DEFAULT_LOCKOUT,
): LockState {
  const previous = store.get(key);
  const current = inspectLockState(key, store, now, options);
  const attempts = current.attempts + 1;
  const locked = attempts >= options.maxAttempts;
  const firstAt =
    previous && now - previous.firstAt <= options.windowMs
      ? previous.firstAt
      : now;
  store.set(key, {
    attempts,
    firstAt,
    lockedUntil: locked ? now + options.lockMs : 0,
  });
  return inspectLockState(key, store, now, options);
}

/** 成功登录：清空尝试记录，避免历史失败长期影响同一账号 */
export function registerSuccess(
  key: string,
  store: LoginAttemptStore,
  now: number,
): LockState {
  store.clear(key);
  return inspectLockState(key, store, now);
}
