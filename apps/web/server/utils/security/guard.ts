/**
 * 通用安全中间件核心逻辑（纯函数 / 无框架依赖，便于独立单测）
 *
 * 提供三类生产级网关能力：
 * 1. 接口白名单（allowlist）—— 开关开启后仅放行登记的路径前缀与豁免路径；
 * 2. 黑名单（denylist）—— IP / 路径 / User-Agent 命中即拒绝；
 * 3. 速率限制（rate limit）—— 固定窗口计数，按 IP 或全局维度，超限返回 429。
 *
 * 所有判定结果统一为 GuardResult，由 middleware/security-guard.ts 翻译成中文信封与响应头。
 * 本模块不依赖具体 HTTP 框架，也不读 SQLite，因此可在 vitest 中直接调用。
 */

/** 默认豁免：静态产物、文档端点与 WebSocket 握手，避免把页面资源算进接口治理 */
export const GUARD_EXEMPT_PATHS = [
  '/',
  '/favicon.ico',
  '/manifest.webmanifest',
  '/sw.js',
  '/sw.js.map',
  '/workbox-',
  '/pwa-icons',
  '/assets',
  '/npm',
  '/openapi',
  '/docs',
  '/_ws',
] as const;

export interface AllowlistConfig {
  enabled: boolean;
  /** 路径前缀列表；前缀匹配（path === p 或 path.startsWith(p + '/')） */
  paths: string[];
}

export interface DenylistConfig {
  /** 精确 IP、CIDR（如 10.0.0.0/8）或前缀（如 192.168.） */
  ips: string[];
  /** 路径前缀列表 */
  paths: string[];
  /** User-Agent 子串（大小写不敏感） */
  userAgents: string[];
}

export interface RateLimitConfig {
  enabled: boolean;
  /** 窗口内最大请求数 */
  max: number;
  /** 窗口长度（毫秒） */
  windowMs: number;
  /** 计数维度：按来源 IP 还是全局 */
  scope: 'ip' | 'global';
  /** 不受限流约束的路径前缀 */
  exemptPaths: string[];
}

export interface GuardConfig {
  allowlist: AllowlistConfig;
  denylist: DenylistConfig;
  rateLimit: RateLimitConfig;
}

export type GuardStage = 'allowlist' | 'denylist' | 'ratelimit';

export interface GuardResult {
  allowed: boolean;
  /** 拒绝时的业务码（与 HTTP 状态同值，网关层拦截） */
  code?: number;
  reason?: string;
  stage?: GuardStage;
  /** 需要下发的响应头（限流头在放行与拒绝时都要给） */
  headers?: Record<string, string>;
}

export interface GuardInput {
  path: string;
  ip?: string;
  userAgent?: string;
  method?: string;
}

function splitEnv(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * 从环境变量构造配置。默认策略偏向"可用但不裸奔"：
 * - 白名单默认关（不预先枚举全部业务路径，避免升级即 403）；
 * - 黑名单默认空；
 * - 限流默认开、阈值宽松（600 次/分钟/IP），静态资源与文档端点豁免。
 */
export function createGuardConfig(
  env: Record<string, string | undefined> = process.env,
): GuardConfig {
  const allowPaths = splitEnv(env.SECURITY_ALLOWLIST_PATHS);
  return {
    allowlist: {
      enabled: env.SECURITY_ALLOWLIST_ENABLED === '1' && allowPaths.length > 0,
      paths: allowPaths,
    },
    denylist: {
      ips: splitEnv(env.SECURITY_DENYLIST_IPS),
      paths: splitEnv(env.SECURITY_DENYLIST_PATHS),
      userAgents: splitEnv(env.SECURITY_DENYLIST_USER_AGENTS),
    },
    rateLimit: {
      enabled: env.SECURITY_RATE_LIMIT_ENABLED !== '0',
      max: positiveInt(env.SECURITY_RATE_LIMIT_MAX, 600),
      windowMs: positiveInt(env.SECURITY_RATE_LIMIT_WINDOW_MS, 60_000),
      scope: env.SECURITY_RATE_LIMIT_SCOPE === 'global' ? 'global' : 'ip',
      exemptPaths: [
        ...GUARD_EXEMPT_PATHS,
        ...splitEnv(env.SECURITY_RATE_LIMIT_EXEMPT_PATHS),
      ],
    },
  };
}

/** 路径是否命中前缀列表：支持精确相等与 `前缀/` 两种形式，防止 `/api` 误吞 `/apix` */
export function pathMatches(path: string, patterns: readonly string[]): boolean {
  return patterns.some((pattern) => {
    const base = pattern.replace(/\/+$/, '') || '/';
    if (base === '/') return path === '/';
    return path === base || path.startsWith(`${base}/`);
  });
}

/** IPv4 十进制转整数 */
function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((part) => Number(part));
  if (nums.some((num) => !Number.isInteger(num) || num < 0 || num > 255)) {
    return null;
  }
  const [a = 0, b = 0, c = 0, d = 0] = nums;
  return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
}

/** IP 是否命中规则：精确 / CIDR / 前缀字符串 */
export function ipMatches(ip: string | undefined, patterns: readonly string[]): boolean {
  if (!ip) return false;
  const candidate = ip.trim();
  return patterns.some((raw) => {
    const rule = raw.trim();
    if (!rule) return false;
    // CIDR：仅支持 IPv4，掩码非法时保守地不匹配（不让错误配置误伤）
    if (rule.includes('/')) {
      const [base = '', bitsRaw = ''] = rule.split('/');
      const baseInt = ipv4ToInt(base);
      const bits = Number(bitsRaw);
      const ipInt = ipv4ToInt(candidate);
      if (baseInt === null || ipInt === null || !Number.isInteger(bits) || bits < 0 || bits > 32) {
        return false;
      }
      const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
      return (baseInt & mask) === (ipInt & mask);
    }
    if (rule.endsWith('.')) return candidate.startsWith(rule);
    return candidate === rule;
  });
}

export interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * 固定窗口限流器：每个 key 维护 (count, resetAt)，窗口到期立即重置。
 * 惰性清理过期桶，避免长期运行内存无界增长。
 */
export class RateLimiter {
  private readonly buckets = new Map<string, RateBucket>();
  private lastSweepAt = 0;

  constructor(private readonly sweepIntervalMs = 60_000) {}

  /**
   * 消费一次配额，返回当前桶状态。
   * @returns allowed=false 表示超限；remaining 为剩余可用次数（下限 0）
   */
  consume(
    key: string,
    max: number,
    windowMs: number,
    now = Date.now(),
  ): { allowed: boolean; count: number; remaining: number; resetAt: number; limit: number } {
    this.sweep(now, windowMs);
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    const allowed = bucket.count <= max;
    return {
      allowed,
      count: bucket.count,
      remaining: Math.max(0, max - bucket.count),
      resetAt: bucket.resetAt,
      limit: max,
    };
  }

  /** 清空状态，供测试隔离使用 */
  reset(): void {
    this.buckets.clear();
    this.lastSweepAt = 0;
  }

  private sweep(now: number, windowMs: number): void {
    if (now - this.lastSweepAt < Math.max(this.sweepIntervalMs, windowMs)) return;
    this.lastSweepAt = now;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}

/** 限流响应头口径 */
export function rateLimitHeaders(
  result: { limit: number; remaining: number; resetAt: number },
  now = Date.now(),
): Record<string, string> {
  const resetSeconds = Math.max(0, Math.ceil((result.resetAt - now) / 1000));
  return {
    'ratelimit-limit': String(result.limit),
    'ratelimit-remaining': String(result.remaining),
    'ratelimit-reset': String(resetSeconds),
  };
}

/** 从请求头提取客户端 IP：兼容反代附加的标准头 */
export function clientIpOf(
  headers: Record<string, string | undefined>,
  socketIp?: string,
): string | undefined {
  const forwarded = headers['x-forwarded-for']?.split(',')[0]?.trim();
  return (
    forwarded ||
    headers['x-real-ip'] ||
    headers['x-client-ip'] ||
    socketIp
  );
}

/**
 * 按 白名单 → 黑名单 → 限流 顺序评估一次请求。
 * 豁免路径完全跳过白名单与限流，但仍经过黑名单（可封禁静态资源来源 IP）。
 */
export function evaluateGuard(
  input: GuardInput,
  config: GuardConfig,
  limiter: RateLimiter,
  now = Date.now(),
): GuardResult {
  const exempt = pathMatches(input.path, GUARD_EXEMPT_PATHS);

  if (!exempt && config.allowlist.enabled) {
    if (!pathMatches(input.path, config.allowlist.paths)) {
      return {
        allowed: false,
        code: 403,
        reason: '接口不在白名单内',
        stage: 'allowlist',
      };
    }
  }

  if (
    ipMatches(input.ip, config.denylist.ips) ||
    pathMatches(input.path, config.denylist.paths) ||
    (input.userAgent &&
      config.denylist.userAgents.some((ua) =>
        input.userAgent!.toLowerCase().includes(ua.toLowerCase()),
      ))
  ) {
    return {
      allowed: false,
      code: 403,
      reason: '请求已被黑名单拦截',
      stage: 'denylist',
    };
  }

  const rate = config.rateLimit;
  const rateExempt = pathMatches(input.path, rate.exemptPaths);
  if (!rate.enabled || rateExempt) return { allowed: true };

  const key = rate.scope === 'global' ? 'global' : `ip:${input.ip ?? 'unknown'}`;
  const consumed = limiter.consume(key, rate.max, rate.windowMs, now);
  const headers = rateLimitHeaders(consumed, now);
  if (!consumed.allowed) {
    return {
      allowed: false,
      code: 429,
      reason: '请求过于频繁，请稍后再试',
      stage: 'ratelimit',
      headers: { ...headers, 'retry-after': headers['ratelimit-reset'] ?? '60' },
    };
  }
  return { allowed: true, headers };
}
