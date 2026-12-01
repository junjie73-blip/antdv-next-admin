import { defineCollection, defineKVMap, readAppData } from './sqlite';

/**
 * 系统管理补集演示数据：服务监控快照 / 客户端日志 / 验证码日志 / 系统配置 / 详情分组。
 *
 * 内置数据由 SQL 种子在启动时灌入，日志可被筛选函数稳定分页。
 */

export type Tone = 'error' | 'info' | 'success' | 'warning';

export interface MonitorMetric {
  detail: string;
  key: string;
  label: string;
  tone: Tone;
  unit: string;
  value: number;
}

export interface MonitorProcess {
  cpu: number;
  id: string;
  memory: number;
  name: string;
  threads: number;
  uptime: string;
  version: string;
}

export interface MonitorSnapshot {
  database: {
    activeConnections: number;
    name: string;
    qps: number;
    replicas: number;
    slowQueries: number;
  };
  healthScore: number;
  hostname: string;
  processes: MonitorProcess[];
  rabbitmq: {
    consumers: number;
    name: string;
    ready: number;
    unacked: number;
    vhost: string;
  };
  redis: {
    hitRate: number;
    keys: number;
    memory: string;
    name: string;
    ops: number;
  };
  region: string;
  resources: MonitorMetric[];
  updatedAt: string;
}

/** 监控快照：来自 seed 的 monitor_snapshot */
export function getMonitorSnapshot(): MonitorSnapshot {
  return readAppData<MonitorSnapshot>('monitor_snapshot');
}

export function healthOf(score: number): { label: string; tone: Tone } {
  if (score >= 90) return { label: '运行正常', tone: 'success' };
  if (score >= 70) return { label: '需要关注', tone: 'warning' };
  return { label: '存在风险', tone: 'error' };
}

/* --------------------------------- 日志 --------------------------------- */

export interface ClientLogRecord {
  id: number;
  level: 'debug' | 'error' | 'info' | 'warn';
  message: string;
  page: string;
  source: string;
  time: string;
  traceId: string;
  username: string;
}

export const CLIENT_LOG_DB: ClientLogRecord[] =
  defineCollection<ClientLogRecord>({
    table: 'tb_client_log',
  });

export interface CaptchaLogRecord {
  code: string;
  id: number;
  ip: string;
  location: string;
  receiver: string;
  result: 'failed' | 'passed';
  scene: string;
  time: string;
  type: 'email' | 'image' | 'sms';
}

export const CAPTCHA_LOG_DB: CaptchaLogRecord[] =
  defineCollection<CaptchaLogRecord>({
    table: 'tb_captcha_log',
  });

/** 通用日志筛选：关键字 + 枚举 + 时间倒序，客户端日志与验证码日志共用口径 */
export function selectLogs<T extends { id: number; time: string }>(
  items: T[],
  filters: Record<string, unknown>,
  match: (item: T, filters: Record<string, unknown>) => boolean,
): T[] {
  return items
    .filter((item) => match(item, filters))
    .toSorted((a, b) => b.time.localeCompare(a.time) || b.id - a.id);
}

/* ------------------------------- 系统配置 ------------------------------- */

export type ConfigFieldType =
  | 'number'
  | 'password'
  | 'select'
  | 'switch'
  | 'text';
export type ConfigValue = boolean | number | string;

export interface ConfigField {
  key: string;
  label: string;
  options?: string[];
  placeholder?: string;
  type: ConfigFieldType;
}

export interface ConfigPanel {
  description: string;
  fields: ConfigField[];
  icon: string;
  key: string;
  title: string;
}

/** 7 个配置面板，对齐参考实现的「系统配置」左侧菜单 */
/** 配置面板定义：来自 seed 的 config_panels */
export function getConfigPanels(): ConfigPanel[] {
  return readAppData<ConfigPanel[]>('config_panels');
}

/** 配置默认值：来自 seed 的 config_defaults */
export function getConfigDefaults(): Record<string, Record<string, ConfigValue>> {
  return readAppData<Record<string, Record<string, ConfigValue>>>('config_defaults');
}

/**
 * 系统配置当前值（SQLite 迁移 P2 · config）。
 * 每个面板在 `tb_config` 存一行，save/reset handler 的
 * `CONFIG_VALUES[panel] = next` 写法由 defineKVMap 代理落库，handler 零改动；
 * memory 模式下退化为普通对象副本，行为与改造前一致。
 */
export const CONFIG_VALUES: Record<
  string,
  Record<string, ConfigValue>
> = defineKVMap('tb_config', getConfigDefaults);

/* ------------------------------- 记录详情 ------------------------------- */

export interface RecordField {
  key: string;
  label: string;
}

export interface RecordSection {
  fields: RecordField[];
  title: string;
}

export interface RecordModuleMeta {
  icon: string;
  sections: RecordSection[];
  title: string;
}

/** 详情分组定义：列表页「详情」跳到通用详情页时按模块取分组 */
/** 详情分组定义：来自 seed 的 record_modules */
export function getRecordModules(): Record<string, RecordModuleMeta> {
  return readAppData<Record<string, RecordModuleMeta>>('record_modules');
}

export function formatRecordValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  if (Array.isArray(value)) return value.length > 0 ? value.join('、') : '-';
  if (typeof value === 'boolean') return value ? '是' : '否';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * 通用详情页「完整记录」分组的字段中文名映射。
 *
 * 各业务表的字段名不完全统一，与其在详情页里逐个模块写 if，
 * 不如在源头给一张字典；没收录的键原样显示，也不会丢数据。
 */
/** 字段中文名映射：来自 seed 的 field_labels */
export function getFieldLabels(): Record<string, string> {
  return readAppData<Record<string, string>>('field_labels');
}
