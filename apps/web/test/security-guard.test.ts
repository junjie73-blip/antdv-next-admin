import { describe, expect, it } from 'vitest';

import {
  clientIpOf,
  createGuardConfig,
  evaluateGuard,
  ipMatches,
  pathMatches,
  RateLimiter,
} from '../server/utils/security/guard';

describe('pathMatches 前缀匹配', () => {
  it('精确与子路径命中，兄弟前缀不误伤', () => {
    expect(pathMatches('/api/user', ['/api/user'])).toBe(true);
    expect(pathMatches('/api/user/list', ['/api/user'])).toBe(true);
    expect(pathMatches('/api/userx/list', ['/api/user'])).toBe(false);
  });

  it('根路径只匹配 /，不吞掉全部请求', () => {
    expect(pathMatches('/', ['/'])).toBe(true);
    expect(pathMatches('/api/user', ['/'])).toBe(false);
  });

  it('容忍尾部斜杠', () => {
    expect(pathMatches('/api/user/list', ['/api/user/'])).toBe(true);
  });
});

describe('ipMatches 黑名单匹配', () => {
  it('精确 IP 与前缀', () => {
    expect(ipMatches('10.0.0.8', ['10.0.0.8'])).toBe(true);
    expect(ipMatches('192.168.1.7', ['192.168.'])).toBe(true);
    expect(ipMatches('8.8.8.8', ['10.0.0.8'])).toBe(false);
  });

  it('CIDR 段内命中、段外不命中', () => {
    expect(ipMatches('10.0.3.4', ['10.0.0.0/16'])).toBe(true);
    expect(ipMatches('10.1.3.4', ['10.0.0.0/16'])).toBe(false);
    expect(ipMatches('192.168.0.1', ['0.0.0.0/0'])).toBe(true);
  });

  it('缺 IP 与非法 CIDR 不误判', () => {
    expect(ipMatches(undefined, ['10.0.0.8'])).toBe(false);
    expect(ipMatches('10.0.0.8', ['10.0.0.0/33'])).toBe(false);
  });
});

describe('clientIpOf 来源提取', () => {
  it('反代链取第一个，并兼容多种标准头', () => {
    expect(clientIpOf({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8' })).toBe('1.2.3.4');
    expect(clientIpOf({ 'x-real-ip': '9.9.9.9' })).toBe('9.9.9.9');
    expect(clientIpOf({}, '127.0.0.1')).toBe('127.0.0.1');
  });
});

describe('RateLimiter 固定窗口', () => {
  it('窗口内超阈值拒绝，到点重置', () => {
    const limiter = new RateLimiter();
    const now = 1_000_000;
    expect(limiter.consume('ip:1', 2, 1000, now).allowed).toBe(true);
    expect(limiter.consume('ip:1', 2, 1000, now + 1).allowed).toBe(true);
    const third = limiter.consume('ip:1', 2, 1000, now + 2);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
    expect(limiter.consume('ip:1', 2, 1000, now + 1001).allowed).toBe(true);
  });

  it('不同 key 独立计数', () => {
    const limiter = new RateLimiter();
    expect(limiter.consume('ip:a', 1, 60_000).allowed).toBe(true);
    expect(limiter.consume('ip:b', 1, 60_000).allowed).toBe(true);
    expect(limiter.consume('ip:a', 1, 60_000).allowed).toBe(false);
  });
});

describe('evaluateGuard 综合判定', () => {
  const baseConfig = createGuardConfig({
    SECURITY_RATE_LIMIT_MAX: '2',
    SECURITY_RATE_LIMIT_WINDOW_MS: '1000',
  });

  it('白名单关闭时业务路径放行', () => {
    const limiter = new RateLimiter();
    const result = evaluateGuard({ path: '/api/user/list' }, baseConfig, limiter);
    expect(result.allowed).toBe(true);
  });

  it('白名单开启后拦截未登记路径', () => {
    const config = createGuardConfig({
      SECURITY_ALLOWLIST_ENABLED: '1',
      SECURITY_ALLOWLIST_PATHS: '/api/auth/login,/api/menus',
    });
    const limiter = new RateLimiter();
    expect(evaluateGuard({ path: '/api/user/list' }, config, limiter).stage).toBe('allowlist');
    expect(evaluateGuard({ path: '/api/menus' }, config, limiter).allowed).toBe(true);
  });

  it('黑名单 IP / 路径 / UA 命中返回 403', () => {
    const config = createGuardConfig({
      SECURITY_DENYLIST_IPS: '10.0.0.0/8',
      SECURITY_DENYLIST_PATHS: '/api/system/config',
      SECURITY_DENYLIST_USER_AGENTS: 'evilbot',
    });
    const limiter = new RateLimiter();
    expect(evaluateGuard({ path: '/api/user/list', ip: '10.1.2.3' }, config, limiter).stage).toBe('denylist');
    expect(evaluateGuard({ path: '/api/system/config/save' }, config, limiter).code).toBe(403);
    expect(evaluateGuard({ path: '/api/user/list', userAgent: 'EvilBot/1.0' }, config, limiter).stage).toBe('denylist');
  });

  it('限流返回 429 并带 ratelimit 头与 retry-after', () => {
    const limiter = new RateLimiter();
    const now = 5_000_000;
    evaluateGuard({ path: '/api/user/list', ip: '1.1.1.1' }, baseConfig, limiter, now);
    evaluateGuard({ path: '/api/user/list', ip: '1.1.1.1' }, baseConfig, limiter, now);
    const blocked = evaluateGuard({ path: '/api/user/list', ip: '1.1.1.1' }, baseConfig, limiter, now);
    expect(blocked.code).toBe(429);
    expect(blocked.headers?.['ratelimit-limit']).toBe('2');
    expect(blocked.headers?.['retry-after']).toBeDefined();
  });

  it('静态资源与文档端点豁免限流', () => {
    const limiter = new RateLimiter();
    for (let i = 0; i < 10; i += 1) {
      expect(evaluateGuard({ path: '/assets/index.js', ip: '2.2.2.2' }, baseConfig, limiter).allowed).toBe(true);
      expect(evaluateGuard({ path: '/openapi', ip: '2.2.2.2' }, baseConfig, limiter).allowed).toBe(true);
    }
  });

  it('默认配置：限流开启、阈值宽松、白名单关', () => {
    const config = createGuardConfig({});
    expect(config.allowlist.enabled).toBe(false);
    expect(config.rateLimit.enabled).toBe(true);
    expect(config.rateLimit.max).toBe(600);
    expect(config.denylist.ips).toEqual([]);
  });
});
