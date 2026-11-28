import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { ApiCode, CODE_CATALOG } from '../server/contracts/codes';
import {
  buildOpenApiSpec,
  clearOpenApiCache,
  type OpenApiSpec,
} from '../server/utils/openapi-generator';
import { DOCS_HTML, OPENAPI_SPEC } from '../server/utils/openapi-spec';

const FIXED_TIME = '2026-01-01T00:00:00.000Z';

function countOperations(spec: OpenApiSpec): number {
  return Object.values(spec.paths).reduce(
    (total, item) => total + Object.keys(item).length,
    0,
  );
}

describe('OpenAPI 规范生成器', () => {
  it('扫描全部 handler，并包含关键路径', () => {
    clearOpenApiCache();
    const spec = buildOpenApiSpec({ generatedAt: FIXED_TIME });

    // OpenAPI 以 path 为键、method 为子键；130 个 handler 对应 97 个唯一 path。
    expect(Object.keys(spec.paths).length).toBeGreaterThanOrEqual(90);
    expect(countOperations(spec)).toBeGreaterThanOrEqual(130);
    expect(spec.paths['/system/user']).toBeDefined();
    expect(spec.paths['/auth/login']).toBeDefined();
    expect(spec.paths['/approval/mine']).toBeDefined();
    expect(spec['x-scanned-handlers']).toBeGreaterThanOrEqual(130);
    expect(spec.openapi).toBe('3.1.0');
  });

  it('GET /system/user 含描述、tag、权限与标准错误响应', () => {
    const spec = buildOpenApiSpec({ generatedAt: FIXED_TIME });
    const operation = spec.paths['/system/user']?.get;

    expect(operation).toBeDefined();
    expect(operation?.operationId).toBe('getSystemUser');
    expect(operation?.description).toBeTruthy();
    expect(operation?.tags).toContain('系统管理 / 用户管理');
    expect(operation?.['x-permission']).toBe('system:user:list');
    expect(operation?.security).toEqual([{ bearerAuth: [] }]);
    expect(operation?.['x-validation-schema']).toBe('userQuerySchema');
    for (const code of [400, 403, 500]) {
      expect(operation?.responses[String(code)]).toBeDefined();
      expect(operation?.responses[String(code)].description).toContain(String(code));
    }
    expect(operation?.responses['200'].content?.['application/json'].schema.$ref).toBe(
      '#/components/schemas/ApiEnvelope',
    );
  });

  it('路径参数 /system/user/{id} 生成为 integer path parameter', () => {
    const spec = buildOpenApiSpec({ generatedAt: FIXED_TIME });
    const operation = spec.paths['/system/user/{id}']?.delete;

    expect(operation).toBeDefined();
    expect(operation?.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'integer' },
        }),
      ]),
    );
  });

  it('错误码 schema 覆盖 CODE_CATALOG 全部码', () => {
    const spec = buildOpenApiSpec({ generatedAt: FIXED_TIME });
    const schema = spec.components.schemas.ApiErrorCode;

    expect(schema?.type).toBe('integer');
    expect(schema?.enum).toEqual(CODE_CATALOG.map((item) => item.code));
    expect(schema?.enum).toContain(ApiCode.INTERNAL_ERROR);
  });

  it('版本号来自 apps/web/package.json', () => {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string };
    const spec = buildOpenApiSpec({ generatedAt: FIXED_TIME });

    expect(spec.info.version).toBe(pkg.version);
    expect(spec.info['x-generated-at']).toBe(FIXED_TIME);
    expect(OPENAPI_SPEC.info.version).toBe(pkg.version);
  });

  it('缓存命中与 clearOpenApiCache 行为', () => {
    clearOpenApiCache();
    const first = buildOpenApiSpec();
    const second = buildOpenApiSpec();
    expect(second).toBe(first);

    clearOpenApiCache();
    const third = buildOpenApiSpec();
    expect(third).not.toBe(first);
  });

  it('DOCS_HTML 自包含且引用 /openapi 与 Try it', () => {
    expect(DOCS_HTML).toContain('/openapi');
    expect(DOCS_HTML).toContain('Try it');
    expect(DOCS_HTML).not.toContain('cdn.jsdelivr.net');
    expect(DOCS_HTML).toContain('Authorization');
  });
});
