/**
 * 敏感字段加密（底座能力）
 *
 * - AES-256-GCM，密钥由 `FIELD_CRYPTO_KEY` 提供；未配置密钥时关闭加密而非使用弱默认密钥；
 * - 密文封装固定格式 `v1.<iv>.<tag>.<ciphertext>`，便于轮换与识别；
 * - 纯 Node crypto 实现，不依赖 Hono；解密失败返回 null，不抛异常污染业务链路；
 * - 与 `utils/security/masking.ts` 分工：加密解决静态存储，脱敏解决展示/日志。
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ENVELOPE_PREFIX = 'v1.';

export interface FieldCryptoStatus {
  enabled: boolean;
  reason: string;
}

function deriveKey(material: string): Buffer {
  // 环境变量应是高熵随机串；SHA-256 将其收敛为 AES-256 需要的 32 字节。
  // 随机 IV 保证相同明文每次密文不同，GCM tag 负责完整性校验。
  return createHash('sha256').update(material).digest();
}

function secretFromEnv(env: Record<string, string | undefined>): string {
  return (env.FIELD_CRYPTO_KEY ?? '').trim();
}

export function fieldCryptoStatus(
  env: Record<string, string | undefined> = process.env,
): FieldCryptoStatus {
  const secret = secretFromEnv(env);
  if (!secret) {
    return { enabled: false, reason: '未配置 FIELD_CRYPTO_KEY，静态加密已关闭' };
  }
  if (secret.length < 16) {
    return { enabled: false, reason: 'FIELD_CRYPTO_KEY 长度不足 16 位' };
  }
  return { enabled: true, reason: '' };
}

/** 加密字符串字段；未启用或入参非字符串时原样返回，交由调用方决定是否落库 */
export function encryptField(
  value: unknown,
  env: Record<string, string | undefined> = process.env,
): string {
  if (typeof value !== 'string' || value.length === 0) {
    return typeof value === 'string' ? value : String(value ?? '');
  }
  if (!fieldCryptoStatus(env).enabled) return value;

  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(secretFromEnv(env)), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final(),
  ]);
  return [
    ENVELOPE_PREFIX.slice(0, -1),
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}

export function decryptField(
  value: unknown,
  env: Record<string, string | undefined> = process.env,
): null | string {
  if (typeof value !== 'string' || !value.startsWith('v')) {
    return typeof value === 'string' ? value : null;
  }
  // 任何 `v<N>.` 形式都视为密文信封；未知版本必须显式失败，不能当明文误用
  if (/^v\d+\./.test(value) && !value.startsWith(ENVELOPE_PREFIX)) return null;
  if (!value.startsWith(ENVELOPE_PREFIX)) return value;
  if (!fieldCryptoStatus(env).enabled) return null;

  const parts = value.split('.');
  if (parts.length !== 4) return null;
  try {
    const iv = Buffer.from(parts[1] ?? '', 'base64url');
    const tag = Buffer.from(parts[2] ?? '', 'base64url');
    const payload = Buffer.from(parts[3] ?? '', 'base64url');
    if (iv.length !== 12 || tag.length !== 16 || payload.length === 0) return null;
    const decipher = createDecipheriv(
      'aes-256-gcm',
      deriveKey(secretFromEnv(env)),
      iv,
    );
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(payload),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
}

/** 批量加密对象里的指定字段；键不存在或值不是字符串时保持原样 */
export function encryptFields<T extends object>(
  record: T,
  fields: readonly string[],
  env: Record<string, string | undefined> = process.env,
): T {
  const output = { ...record } as Record<string, unknown>;
  for (const field of fields) {
    if (field in output && typeof output[field] === 'string') {
      output[field] = encryptField(output[field], env);
    }
  }
  return output as T;
}

export function decryptFields<T extends object>(
  record: T,
  fields: readonly string[],
  env: Record<string, string | undefined> = process.env,
): T {
  const output = { ...record } as Record<string, unknown>;
  for (const field of fields) {
    if (field in output && typeof output[field] === 'string') {
      output[field] = decryptField(output[field], env) ?? '';
    }
  }
  return output as T;
}
