/**
 * OpenAPI 3.1 规范生成器
 *
 * 运行时扫描 `server/api/**\/*.ts`，用正则提取 defineRoute 的 method/path 与文件 JSDoc，
 * 生成可被 Swagger UI 直接消费的规范对象。不 eval、不 import handler 本身，避免把
 * server/api 的数据库副作用带进文档端点。
 *
 * 运行环境差异：
 * - dev / vitest：import.meta.url 指向本源码文件，向上两级即可定位 `server/api`。
 * - build（esbuild 单文件 .hono/server.mjs）：import.meta.url 指向产物，向上找
 *   `server/api` 同样成立（产物位于 apps/web/.hono）；若部署时只拷贝产物而没有源码，
 *   扫描失败会回退为「空 paths + x-scan-warning」，文档 UI 仍可打开但无接口条目。
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ApiCode, CODE_CATALOG, type ApiCodeValue } from '../contracts/codes';

/** 生成器可注入参数；generatedAt 用于测试时固定时间戳 */
export interface OpenApiGeneratorOptions {
  version?: string;
  includeInternal?: boolean;
  generatedAt?: string;
}

type HttpMethod = 'get' | 'post' | 'put' | 'delete' | 'patch';

interface SchemaObject {
  type?: string;
  description?: string;
  enum?: Array<number | string>;
  properties?: Record<string, SchemaObject>;
  required?: string[];
  $ref?: string;
  example?: unknown;
}

interface MediaTypeObject {
  schema: SchemaObject;
  example?: unknown;
}

interface ParameterObject {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required?: boolean;
  description?: string;
  schema: SchemaObject;
}

interface OperationObject {
  operationId: string;
  summary?: string;
  description?: string;
  tags: string[];
  parameters?: ParameterObject[];
  requestBody?: {
    required?: boolean;
    content: Record<string, MediaTypeObject>;
  };
  responses: Record<string, {
    description: string;
    content?: Record<string, MediaTypeObject>;
  }>;
  deprecated?: boolean;
  security?: Array<Record<string, string[]>>;
  'x-permission'?: string;
  'x-validation-schema'?: string;
  'x-request-example'?: string;
  'x-error-codes'?: number[];
}

interface PathItemObject {
  get?: OperationObject;
  post?: OperationObject;
  put?: OperationObject;
  delete?: OperationObject;
  patch?: OperationObject;
}

/** 导出的规范类型：保持结构宽松，便于 Hono c.json 直接序列化 */
export interface OpenApiSpec {
  openapi: string;
  info: {
    title: string;
    version: string;
    description: string;
    'x-generated-at': string;
  };
  servers: Array<{ url: string; description: string }>;
  tags: Array<{ name: string; description?: string }>;
  paths: Record<string, PathItemObject>;
  components: {
    schemas: Record<string, SchemaObject>;
    securitySchemes: Record<string, {
      type: string;
      scheme?: string;
      bearerFormat?: string;
    }>;
  };
  security: Array<Record<string, string[]>>;
  'x-scan-warning'?: string;
  'x-scanned-handlers'?: number;
}

interface ValidationRef {
  name: string;
  kind: 'body' | 'query' | 'params';
}

interface ParsedRoute {
  method: HttpMethod;
  rawPath: string;
  summary?: string;
  description?: string;
  tag?: string;
  permission?: string;
  requestExample?: string;
  successExample?: unknown;
  deprecated: boolean;
  validations: ValidationRef[];
}

const TITLE = 'Antdv API';
const SPEC_DESCRIPTION =
  '真实后端接口服务：统一 R<T> 信封、集中状态码、zod 参数校验、服务端权限标识与审计操作日志。接口路径与 server/api 文件路由一一对应。';
const SERVERS = [
  { url: '/', description: '同源部署' },
  { url: 'http://localhost:6080', description: '本地开发（Hono 服务，与前端同端口）' },
];

/** 业务接口实际挂载在 /api 前缀下，写进 servers 会与 Hono 路由重复，故仅在说明中提示 */
const API_PREFIX_NOTE = '业务接口统一挂载在 /api 前缀下（例如 /api/system/user）。';

/** 路径首段 → 默认 tag；仅用于 JSDoc 未声明 @tag 的 handler */
const TAG_BY_PREFIX: Record<string, string> = {
  ai: 'AI 配置',
  approval: '审批流',
  auth: '认证',
  dashboard: '工作台',
  demo: '示例业务',
  enterprise: '企业管理',
  file: '文件管理',
  job: '定时任务',
  menus: '系统管理',
  scheduler: '定时任务',
  screen: '大屏设计',
  security: '安全中心',
  system: '系统管理',
  table: '表格设计',
  upload: '文件管理',
};

const TAG_DESCRIPTION: Record<string, string> = {
  认证: '登录与会话',
  系统管理: '用户、角色、菜单、部门等',
  审批流: '审批单据与流程',
  安全中心: '审计、脱敏与 AI 策略',
  'AI 配置': '模型、供应商、知识库与编排',
  示例业务: '演示用业务接口',
};

/** 标准错误响应：任务约定的 6 个 HTTP/业务码 */
const STANDARD_ERROR_CODES: ApiCodeValue[] = [
  ApiCode.BAD_REQUEST,
  ApiCode.UNAUTHORIZED,
  ApiCode.FORBIDDEN,
  ApiCode.NOT_FOUND,
  ApiCode.TOO_MANY_REQUESTS,
  ApiCode.INTERNAL_ERROR,
];

const descriptorByCode = new Map(CODE_CATALOG.map((item) => [item.code, item]));

let cachedSpec: OpenApiSpec | undefined;

/** 只缓存默认参数产物；注入 version/generatedAt/includeInternal 时返回独立对象 */
function hasOverrides(options: OpenApiGeneratorOptions): boolean {
  return (
    options.version !== undefined ||
    options.generatedAt !== undefined ||
    options.includeInternal !== undefined
  );
}

/** 清空缓存，供测试与热更新调用 */
export function clearOpenApiCache(): void {
  cachedSpec = undefined;
}

/**
 * 构建 OpenAPI 3.1 规范。运行时只扫描一次并缓存结果。
 */
export function buildOpenApiSpec(
  options: OpenApiGeneratorOptions = {},
): OpenApiSpec {
  if (cachedSpec && !hasOverrides(options)) return cachedSpec;

  const spec = generateSpec(options);
  if (!hasOverrides(options)) cachedSpec = spec;
  return spec;
}

function generateSpec(options: OpenApiGeneratorOptions): OpenApiSpec {
  const apiDir = findApiDir();
  const routes = apiDir ? scanRoutes(apiDir, options.includeInternal === true) : [];
  const version = options.version ?? readVersion() ?? '0.0.0';
  const generatedAt = options.generatedAt ?? new Date().toISOString();

  const paths: Record<string, PathItemObject> = {};
  const usedOperationIds = new Set<string>();
  const validationNames = new Set<string>();
  const tags = new Set<string>();

  for (const route of routes) {
    const openApiPath = toOpenApiPath(route.rawPath);
    const pathItem = (paths[openApiPath] ??= {});
    const operation = buildOperation(route, usedOperationIds, validationNames, tags);
    pathItem[route.method] = operation;
  }

  const schemas: Record<string, SchemaObject> = {
    ApiEnvelope: {
      type: 'object',
      required: ['code', 'data', 'message'],
      properties: {
        code: { type: 'integer', description: '业务码，200 表示成功；详见 ApiErrorCode' },
        data: { description: '业务数据' },
        message: { type: 'string', description: '响应文案' },
      },
    },
    ApiErrorCode: {
      type: 'integer',
      enum: CODE_CATALOG.map((item) => item.code),
      description: `统一业务码目录：${CODE_CATALOG.map((item) => `${item.code}=${item.message}`).join('；')}`,
    },
  };
  for (const name of validationNames) {
    schemas[name] = {
      type: 'object',
      description: `validate(${name}) 推断的占位 schema（生成器未解析 zod 定义，字段以运行时校验为准）`,
    };
  }

  const spec: OpenApiSpec = {
    openapi: '3.1.0',
    info: {
      title: TITLE,
      version,
      description: `${SPEC_DESCRIPTION} ${API_PREFIX_NOTE}`,
      'x-generated-at': generatedAt,
    },
    servers: SERVERS,
    tags: [...tags]
      .sort((a, b) => a.localeCompare(b, 'zh-CN'))
      .map((name) => ({ name, description: TAG_DESCRIPTION[name] })),
    paths,
    components: {
      schemas,
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'token_<username>_<timestamp>',
        },
      },
    },
    security: [],
    'x-scanned-handlers': routes.length,
  };

  if (!apiDir) {
    spec['x-scan-warning'] =
      '未找到 server/api 源码目录：esbuild 单文件产物部署时若不携带源码，paths 会回退为空。请在源码目录构建或随产物携带 server/api。';
  }
  return spec;
}

function buildOperation(
  route: ParsedRoute,
  usedOperationIds: Set<string>,
  validationNames: Set<string>,
  tags: Set<string>,
): OperationObject {
  const tag = route.tag ?? tagFromPath(route.rawPath);
  tags.add(tag);

  const operation: OperationObject = {
    operationId: uniqueOperationId(route.method, route.rawPath, usedOperationIds),
    summary: route.summary,
    description: route.description ?? route.summary,
    tags: [tag],
    responses: {},
    deprecated: route.deprecated || undefined,
  };

  const pathParams = extractPathParams(route.rawPath);
  if (pathParams.length) operation.parameters = pathParams;

  const bodyValidation = route.validations.find((item) => item.kind === 'body');
  const queryValidation = route.validations.find((item) => item.kind === 'query');
  const validation = bodyValidation ?? queryValidation ?? route.validations[0];
  if (validation) {
    operation['x-validation-schema'] = validation.name;
    validationNames.add(validation.name);
  }

  if (bodyValidation) {
    const content: Record<string, MediaTypeObject> = {
      'application/json': { schema: { $ref: `#/components/schemas/${bodyValidation.name}` } },
    };
    const example = parseJsonObject(route.requestExample);
    if (example !== undefined) content['application/json'].example = example;
    else if (route.requestExample) operation['x-request-example'] = route.requestExample;
    operation.requestBody = { required: true, content };
  } else if (route.requestExample) {
    operation['x-request-example'] = route.requestExample;
  }

  if (route.permission) {
    operation.security = [{ bearerAuth: [] }];
    operation['x-permission'] = route.permission;
  }

  const successContent: Record<string, MediaTypeObject> = {
    'application/json': { schema: { $ref: '#/components/schemas/ApiEnvelope' } },
  };
  if (route.successExample !== undefined) {
    successContent['application/json'].example = route.successExample;
  }
  operation.responses['200'] = {
    description: '200 ok（业务码 200）',
    content: successContent,
  };

  for (const code of STANDARD_ERROR_CODES) {
    const descriptor = descriptorByCode.get(code);
    const message = descriptor?.message ?? '请求失败';
    operation.responses[String(code)] = {
      description: `${code} ${message}（业务码 ${code}）`,
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/ApiEnvelope' },
          example: { code, data: null, message },
        },
      },
    };
  }
  operation['x-error-codes'] = CODE_CATALOG.filter((item) => !item.success).map(
    (item) => item.code,
  );

  return operation;
}

/** 扫描目录并解析所有 defineRoute handler */
function scanRoutes(apiDir: string, includeInternal: boolean): ParsedRoute[] {
  const files = listTsFiles(apiDir);
  const routes: ParsedRoute[] = [];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    if (!includeInternal && /@internal\b/.test(source)) continue;
    if (!includeInternal && /path:\s*'\/internal/.test(source)) continue;

    const methodMatch = source.match(
      /method:\s*'(GET|POST|PUT|DELETE|PATCH)'[\s\S]{0,120}?path:\s*'([^']+)'/,
    );
    if (!methodMatch) continue;

    routes.push({
      method: methodMatch[1].toLowerCase() as HttpMethod,
      rawPath: methodMatch[2],
      ...parseDocs(source),
      validations: extractValidations(source),
    });
  }
  return routes;
}

/** 解析 defineRoute 前的最后一个 JSDoc（或文件第一个 JSDoc）中的自由文本注解 */
function parseDocs(source: string): Omit<
  ParsedRoute,
  'method' | 'rawPath' | 'validations'
> {
  const defineIndex = source.indexOf('defineRoute(');
  const blocks = [...source.matchAll(/\/\*\*([\s\S]*?)\*\//g)];
  const block =
    [...blocks].reverse().find((match) => match.index < defineIndex) ?? blocks[0];

  const lines = block
    ? block[1]
        .split('\n')
        .map((line) => line.replace(/^\s*\*\s?/, '').trimEnd())
    : [];

  const summaryLine = lines.find((line) => line.trim() && !line.trim().startsWith('@'));
  const rawSummary = summaryLine?.trim();
  const summary = rawSummary?.replace(/（[^）]*?(?:GET|POST|PUT|DELETE|PATCH)[^）]*）\s*$/i, '').trim();

  const rawPermission = annotation(lines, 'permission');
  const permission =
    rawPermission && !/^(无|公开|none|public)/i.test(rawPermission.trim())
      ? rawPermission.trim()
      : undefined;

  return {
    summary: summary || undefined,
    description: annotation(lines, 'description') ?? summary,
    tag: annotation(lines, 'tag')?.trim() || undefined,
    permission,
    requestExample: annotation(lines, 'example 请求'),
    successExample: parseJsonObject(annotation(lines, 'example 成功响应')),
    deprecated: lines.some((line) => line.trim().startsWith('@deprecated')),
  };
}

/** 从清理后的 JSDoc 行里取某个 @key 的文本（含后续缩进行，遇到下一个 @ 或空行停止） */
function annotation(lines: string[], key: string): string | undefined {
  const marker = `@${key}`;
  const index = lines.findIndex((line) => line.trim().startsWith(marker));
  if (index === -1) return undefined;

  const collected: string[] = [];
  const first = lines[index].trim().slice(marker.length).trim();
  if (first) collected.push(first);

  for (let i = index + 1; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (line.startsWith('@')) break;
    if (!line) {
      if (collected.length) break;
      continue;
    }
    collected.push(line);
  }
  const text = collected.join('\n').trim();
  return text ? stripCodeFence(text) : undefined;
}

/** 去掉 ```json / ` 包裹，保留内部文本 */
function stripCodeFence(text: string): string {
  let value = text.trim();
  const fence = value.match(/^```[a-zA-Z0-9_-]*\n?([\s\S]*?)\n?```$/);
  if (fence) return fence[1].trim();
  if (value.startsWith('`') && value.endsWith('`') && value.length > 1) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

/** 尝试把示例文本解析为 JSON 对象；解析失败返回 undefined（不把原始字符串塞进 example） */
function parseJsonObject(text?: string): unknown {
  if (!text) return undefined;
  const value = stripCodeFence(text);
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed;
  } catch {
    return undefined;
  }
}

/** 提取 validate(<schemaName>, data, 'body'|'query'|'params') */
function extractValidations(source: string): ValidationRef[] {
  const refs: ValidationRef[] = [];
  const regex = /validate\(\s*([A-Za-z_$][\w$]*)\s*,[^,]+,\s*'(body|query|params)'\s*\)/g;
  for (const match of source.matchAll(regex)) {
    const name = match[1];
    const kind = match[2] as ValidationRef['kind'];
    if (!refs.some((item) => item.name === name && item.kind === kind)) {
      refs.push({ name, kind });
    }
  }
  return refs;
}

/** :id → {id}；同时保留路径原始写法用于参数类型推断 */
function toOpenApiPath(rawPath: string): string {
  return rawPath.replace(/:([A-Za-z_][\w]*)/g, '{$1}');
}

function extractPathParams(rawPath: string): ParameterObject[] {
  return [...rawPath.matchAll(/:([A-Za-z_][\w]*)/g)].map((match) => {
    const name = match[1];
    return {
      name,
      in: 'path',
      required: true,
      description: `路径参数 ${name}`,
      schema: {
        type: /id$/i.test(name) ? 'integer' : 'string',
      },
    };
  });
}

function tagFromPath(rawPath: string): string {
  const first = rawPath.split('/').filter(Boolean)[0] ?? 'other';
  return TAG_BY_PREFIX[first] ?? first;
}

function uniqueOperationId(
  method: HttpMethod,
  rawPath: string,
  used: Set<string>,
): string {
  const segments = toOpenApiPath(rawPath)
    .replace(/[{}]/g, '')
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.replace(/[^A-Za-z0-9]/g, ' ').trim())
    .filter(Boolean)
    .map((segment) =>
      segment
        .split(/\s+/)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(''),
    );
  const base = `${method}${segments.join('')}` || method;
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let index = 2;
  while (used.has(`${base}${index}`)) index += 1;
  const id = `${base}${index}`;
  used.add(id);
  return id;
}

function listTsFiles(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...listTsFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.ts')) result.push(full);
  }
  return result;
}

/** 从本文件位置向上定位 server/api；兼容源码、vitest 与 esbuild 单文件产物 */
function findApiDir(): string | undefined {
  for (const start of startDirectories()) {
    let dir = start;
    for (let depth = 0; depth < 6; depth += 1) {
      const nested = path.join(dir, 'server', 'api');
      if (existsSync(nested) && hasTsFile(nested)) return nested;
      if (path.basename(dir) === 'server') {
        const direct = path.join(dir, 'api');
        if (existsSync(direct) && hasTsFile(direct)) return direct;
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return undefined;
}

function startDirectories(): string[] {
  const starts: string[] = [];
  try {
    starts.push(path.dirname(fileURLToPath(import.meta.url)));
  } catch {
    // 某些运行环境（如内联 eval）没有 import.meta.url，退回 cwd
  }
  if (process.cwd()) starts.push(process.cwd());
  return [...new Set(starts)];
}

function hasTsFile(dir: string): boolean {
  return readdirSync(dir).some((name) => name.endsWith('.ts'));
}

/** 从 apps/web/package.json 读取 version；找不到时用兜底版本 */
function readVersion(): string | undefined {
  for (const start of startDirectories()) {
    let dir = start;
    for (let depth = 0; depth < 6; depth += 1) {
      const file = path.join(dir, 'package.json');
      if (existsSync(file)) {
        try {
          const pkg: { name?: string; version?: string } = JSON.parse(
            readFileSync(file, 'utf8'),
          );
          if (typeof pkg.version === 'string') return pkg.version;
        } catch {
          // 忽略不可解析的 package.json，继续向上找
        }
      }
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return undefined;
}
