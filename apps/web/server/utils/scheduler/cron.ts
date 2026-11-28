/**
 * 轻量 Cron 解析器（无第三方依赖）。
 *
 * 支持标准 5 段：分 时 日 月 周，每段支持 `*`、`a,b,c` 列表、`a-b` 范围、
 * 星号加斜杠的 n 步长（如每 5 分钟）以及 `a-b/n` 步长。
 * 不支持 L/W/# 等扩展语法（需求明确排除月末特例）。
 *
 * 语义与 Vixie cron 一致：日（dom）与周（dow）都是受限字段时取「或」；
 * 只有一个受限时按那一个字段匹配。时间按 Node 进程本地时区计算，
 * 与调度器 `new Date()` 的口径保持一致。
 */

export interface ParsedCron {
  /** 返回严格晚于 from 的下一次触发时间（秒、毫秒归零） */
  next(from?: Date): Date;
}

interface CronField {
  values: Set<number>;
  /** 原始表达式是否为 `*`（决定 dom / dow 的「或」语义） */
  wildcard: boolean;
}

interface FieldLimit {
  min: number;
  max: number;
}

const FIELD_LIMITS: readonly FieldLimit[] = [
  { min: 0, max: 59 }, // minute
  { min: 0, max: 23 }, // hour
  { min: 1, max: 31 }, // day of month
  { min: 1, max: 12 }, // month
  { min: 0, max: 7 }, // day of week（7 = 周日）
];

const MAX_SEARCH_DAYS = 366 * 4;

function parseNumber(token: string, label: string): number {
  if (!/^\d+$/.test(token)) {
    throw new Error(`${label} 含非法数字：${token}`);
  }
  return Number(token);
}

function normalizeSunday(value: number): number {
  return value === 7 ? 0 : value;
}

function parseField(
  raw: string,
  limit: FieldLimit,
  label: string,
  normalize?: (value: number) => number,
): CronField {
  const expression = raw.trim();
  if (!expression) throw new Error(`${label}不能为空`);

  const values = new Set<number>();
  const addValue = (value: number): void => {
    const normalized = normalize ? normalize(value) : value;
    if (normalized >= limit.min && normalized <= limit.max) {
      values.add(normalized);
    }
  };

  for (const item of expression.split(',')) {
    const segment = item.trim();
    if (!segment) throw new Error(`${label} 列表含空项：${expression}`);

    let base = segment;
    let step = 1;
    if (segment.includes('/')) {
      const pieces = segment.split('/');
      if (pieces.length !== 2) throw new Error(`${label} 步长格式错误：${segment}`);
      base = pieces[0]!;
      step = parseNumber(pieces[1]!, `${label}步长`);
      if (step <= 0) throw new Error(`${label}步长必须大于 0：${segment}`);
    }

    let start: number;
    let end: number;
    if (base === '*') {
      start = limit.min;
      end = limit.max;
    } else if (base.includes('-')) {
      const range = base.split('-');
      if (range.length !== 2) throw new Error(`${label} 范围格式错误：${base}`);
      start = parseNumber(range[0]!, `${label}范围起点`);
      end = parseNumber(range[1]!, `${label}范围终点`);
      if (start > end) throw new Error(`${label} 范围起点大于终点：${base}`);
    } else {
      start = parseNumber(base, label);
      // `5/2` 等价于从 5 起、到字段上限为止的步长
      end = step === 1 ? start : limit.max;
    }

    for (let value = start; value <= end; value += step) addValue(value);
  }

  if (values.size === 0) throw new Error(`${label} 没有有效取值：${expression}`);
  return { values, wildcard: expression === '*' };
}

function sortedValues(field: CronField): number[] {
  return [...field.values].sort((a, b) => a - b);
}

/**
 * 解析 Cron 表达式。表达式非法时立即抛错，便于新增/编辑任务时做前置校验。
 */
export function parseCron(expression: string): ParsedCron {
  if (typeof expression !== 'string') {
    throw new Error('Cron 表达式必须是字符串');
  }
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`Cron 表达式需要 5 个字段（分 时 日 月 周），当前 ${parts.length} 个`);
  }

  const minute = parseField(parts[0]!, FIELD_LIMITS[0]!, '分钟');
  const hour = parseField(parts[1]!, FIELD_LIMITS[1]!, '小时');
  const dayOfMonth = parseField(parts[2]!, FIELD_LIMITS[2]!, '日期');
  const month = parseField(parts[3]!, FIELD_LIMITS[3]!, '月份');
  const dayOfWeek = parseField(
    parts[4]!,
    FIELD_LIMITS[4]!,
    '星期',
    normalizeSunday,
  );

  const minutes = sortedValues(minute);
  const hours = sortedValues(hour);

  function dayMatches(date: Date): boolean {
    if (!month.values.has(date.getMonth() + 1)) return false;
    const domOk = dayOfMonth.values.has(date.getDate());
    const dowOk = dayOfWeek.values.has(date.getDay());
    if (dayOfMonth.wildcard && dayOfWeek.wildcard) return true;
    if (dayOfMonth.wildcard) return dowOk;
    if (dayOfWeek.wildcard) return domOk;
    return domOk || dowOk;
  }

  /** 在指定日期内找 >= fromHour:fromMinute 的第一个匹配时刻 */
  function timeOnDay(
    date: Date,
    fromHour: number,
    fromMinute: number,
  ): Date | null {
    for (const h of hours) {
      if (h < fromHour) continue;
      const minStart = h === fromHour ? fromMinute : -1;
      for (const m of minutes) {
        if (m < minStart) continue;
        const candidate = new Date(date);
        candidate.setHours(h, m, 0, 0);
        // 跳过夏令时切换导致的不存在时刻
        if (candidate.getHours() === h && candidate.getMinutes() === m) {
          return candidate;
        }
      }
    }
    return null;
  }

  return {
    next(from: Date = new Date()): Date {
      const start = new Date(from);
      start.setSeconds(0, 0);
      start.setMinutes(start.getMinutes() + 1);

      const limit = from.getTime() + MAX_SEARCH_DAYS * 24 * 60 * 60 * 1000;
      const cursor = new Date(start);

      for (let day = 0; day <= MAX_SEARCH_DAYS && cursor.getTime() <= limit; day++) {
        if (dayMatches(cursor)) {
          const firstDay =
            cursor.getFullYear() === start.getFullYear() &&
            cursor.getMonth() === start.getMonth() &&
            cursor.getDate() === start.getDate();
          const found = timeOnDay(
            cursor,
            firstDay ? start.getHours() : -1,
            firstDay ? start.getMinutes() : -1,
          );
          if (found && found.getTime() >= start.getTime()) return found;
        }
        cursor.setDate(cursor.getDate() + 1);
        cursor.setHours(0, 0, 0, 0);
      }

      throw new Error(`Cron 表达式在可预见范围内没有匹配时间：${expression}`);
    },
  };
}
