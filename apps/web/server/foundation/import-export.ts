/**
 * 通用导入导出（底座能力）
 *
 * - 与 UI 组件 `ImportExport.vue` 对接：后端只负责 CSV 解析/生成、字段映射与错误明细；
 * - 只支持 CSV，避免引入重量级 Excel 依赖；Excel 可在应用层转换为 CSV 后调用；
 * - 防御：表头白名单、单元格长度上限、公式注入中和、行数上限；
 * - 纯函数实现，可在 Node 与单测环境直接调用。
 */

export interface ImportColumn {
  key: string;
  label: string;
  required?: boolean;
  transform?: (value: string) => unknown;
  validate?: (value: string, row: Record<string, unknown>) => null | string;
}

export interface ImportOptions {
  columns: readonly ImportColumn[];
  maxRows?: number;
}

export interface ImportError {
  row: number;
  field: string;
  message: string;
}

export interface ImportResult<T = Record<string, unknown>> {
  errors: ImportError[];
  failCount: number;
  rows: T[];
  successCount: number;
  total: number;
}

const MAX_CELL_LENGTH = 2000;

/** RFC 4180 风格 CSV 解析：支持引号包裹、双引号转义、CRLF 与尾随空行 */
export function parseCsv(input: unknown): string[][] {
  const text = typeof input === 'string' ? input : '';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row.map((item) => item.replace(/\r$/, '')));
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.replace(/\r$/, ''));
    rows.push(row);
  }
  return rows.filter((item) => item.some((cellValue) => cellValue.trim() !== ''));
}

/** 防公式注入：导出/回显时把危险前缀改为文本标记 */
export function neutralizeCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  const clipped = text.length > MAX_CELL_LENGTH ? text.slice(0, MAX_CELL_LENGTH) : text;
  return /^[=+\-@\t\r]/.test(clipped) ? `'${clipped}` : clipped;
}

function escapeCsvCell(value: unknown): string {
  const text = neutralizeCell(value).replace(/"/g, '""');
  return /[",\n\r]/.test(text) ? `"${text}"` : text;
}

/** 生成 CSV 文本，带 UTF-8 BOM，Excel 打开不乱码 */
export function stringifyCsv(
  rows: readonly (readonly unknown[])[],
  headers?: readonly string[],
): string {
  const lines = (headers ? [headers, ...rows] : rows).map((row) =>
    row.map(escapeCsvCell).join(','),
  );
  return `\uFEFF${lines.join('\r\n')}`;
}

/** 按列定义生成导入模板（表头 + 一行示例说明） */
export function buildTemplate(columns: readonly ImportColumn[]): string {
  return stringifyCsv(
    [columns.map((column) => `必填：${column.label}`)],
    columns.map((column) => column.label),
  );
}

/** 解析并按列映射、校验；错误累计到 errors，不因单行失败中断整批 */
export function importRows<T extends Record<string, unknown> = Record<string, unknown>>(
  input: unknown,
  options: ImportOptions,
): ImportResult<T> {
  const raw = parseCsv(input);
  const errors: ImportError[] = [];
  if (raw.length === 0) {
    return { errors, failCount: 0, rows: [], successCount: 0, total: 0 };
  }

  const [rawHeaders = [], ...dataRows] = raw;
  const headers = rawHeaders.map((header) => header.trim());
  const columns = options.columns;
  const maxRows = Math.max(1, options.maxRows ?? 5000);

  for (const column of columns) {
    if (!headers.includes(column.label)) {
      errors.push({ row: 0, field: column.label, message: `缺少必填列：${column.label}` });
    }
  }

  const rows: T[] = [];
  const limited = dataRows.slice(0, maxRows);
  if (dataRows.length > maxRows) {
    errors.push({
      row: maxRows + 1,
      field: '*',
      message: `单次最多导入 ${maxRows} 行，多余行已忽略`,
    });
  }

  limited.forEach((cells, index) => {
    const rowNumber = index + 2;
    const record: Record<string, unknown> = {};
    let valid = true;

    columns.forEach((column, columnIndex) => {
      const headerIndex = headers.indexOf(column.label);
      const rawValue = headerIndex >= 0 ? (cells[headerIndex] ?? cells[columnIndex] ?? '') : '';
      const value = String(rawValue).trim().slice(0, MAX_CELL_LENGTH);
      if (!value && column.required) {
        errors.push({ row: rowNumber, field: column.label, message: `${column.label}不能为空` });
        valid = false;
        return;
      }
      const message = column.validate?.(value, record);
      if (message) {
        errors.push({ row: rowNumber, field: column.label, message });
        valid = false;
        return;
      }
      record[column.key] = column.transform ? column.transform(value) : value;
    });

    if (valid) rows.push(record as T);
  });

  return {
    errors,
    failCount: errors.filter((error) => error.row > 0).length,
    rows,
    successCount: rows.length,
    total: limited.length,
  };
}
