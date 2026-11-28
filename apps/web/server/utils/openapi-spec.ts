/**
 * OpenAPI 3.1 规范入口与自包含交互式文档页
 *
 * `OPENAPI_SPEC` 由生成器扫描 server/api 得到（见 openapi-generator.ts），
 * 下面的 FALLBACK_* 常量保留旧的 ApiEnvelope / bearerAuth 定义作为兜底：
 * 即便生成器因部署产物不含源码而回退为空 paths，响应结构也依然自洽。
 *
 * app.ts 的 /docs 目前用 CDN Scalar；整合时把该内联 HTML 替换为 DOCS_HTML 即可：
 *   app.get('/docs', (c) => c.html(DOCS_HTML));
 */
import { buildOpenApiSpec } from './openapi-generator';

export { clearOpenApiCache } from './openapi-generator';

/** 兜底信封 schema（生成器内部使用同一结构，保留导出供外部引用） */
export const FALLBACK_SCHEMAS = {
  ApiEnvelope: {
    type: 'object',
    required: ['code', 'data', 'message'],
    properties: {
      code: { type: 'integer', description: '业务码，200 表示成功' },
      data: { description: '业务数据' },
      message: { type: 'string', description: '响应文案' },
    },
  },
} as const;

/** 兜底鉴权方案 */
export const FALLBACK_SECURITY_SCHEMES = {
  bearerAuth: {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'token_<username>_<timestamp>',
  },
} as const;

/** 供 app.ts `await import` 使用的规范对象（模块加载时构建一次并缓存） */
export const OPENAPI_SPEC = buildOpenApiSpec();

/**
 * 自包含的 Swagger UI 风格交互文档：左侧按 tag 分组的接口列表，右侧详情 +
 * Try it 调试面板。不依赖任何 CDN，直接消费同源的 `/openapi`。
 */
export const DOCS_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Antdv API · 交互式接口文档</title>
<style>
  :root {
    --bg: #f6f7f9;
    --panel: #ffffff;
    --ink: #1f2329;
    --muted: #6b7280;
    --line: #e5e7eb;
    --brand: #2563eb;
    --get: #16a34a;
    --post: #2563eb;
    --put: #d97706;
    --delete: #dc2626;
    --code: #0f172a;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font: 14px/1.6 -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; color: var(--ink); background: var(--bg); }
  header { height: 56px; padding: 0 20px; display: flex; align-items: center; gap: 16px; background: #111827; color: #f9fafb; }
  header h1 { font-size: 16px; margin: 0; font-weight: 600; }
  header .meta { color: #9ca3af; font-size: 12px; }
  header a { color: #93c5fd; text-decoration: none; font-size: 12px; margin-left: auto; }
  .layout { display: flex; height: calc(100vh - 56px); }
  aside { width: 320px; flex: none; overflow-y: auto; background: var(--panel); border-right: 1px solid var(--line); padding: 12px 0 32px; }
  aside .group { font-size: 12px; font-weight: 600; color: var(--muted); padding: 14px 16px 6px; letter-spacing: .04em; }
  aside button { display: flex; width: 100%; gap: 8px; align-items: center; border: 0; background: transparent; padding: 7px 16px; cursor: pointer; text-align: left; font: inherit; color: var(--ink); }
  aside button:hover, aside button.active { background: #eff6ff; }
  aside button .op { font-size: 10px; font-weight: 700; width: 52px; flex: none; }
  aside button .p { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  main { flex: 1; overflow-y: auto; padding: 24px 32px 80px; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 20px 24px; margin-bottom: 18px; }
  .title { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .method { color: #fff; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 4px; }
  .path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 16px; }
  .muted { color: var(--muted); font-size: 13px; }
  .tag { display: inline-block; background: #eef2ff; color: #4338ca; border-radius: 999px; padding: 2px 10px; font-size: 12px; }
  h2 { font-size: 15px; margin: 0 0 10px; }
  pre { background: var(--code); color: #e2e8f0; padding: 14px; border-radius: 6px; overflow: auto; font-size: 12px; margin: 8px 0 0; }
  table { border-collapse: collapse; width: 100%; font-size: 13px; }
  th, td { border-bottom: 1px solid var(--line); padding: 8px 10px; text-align: left; vertical-align: top; }
  th { color: var(--muted); font-weight: 600; background: #f9fafb; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background: #f1f5f9; padding: 1px 5px; border-radius: 3px; font-size: 12px; }
  .try { display: grid; gap: 10px; margin-top: 8px; }
  .try label { font-size: 12px; color: var(--muted); }
  .try input, .try textarea { width: 100%; padding: 9px 10px; border: 1px solid var(--line); border-radius: 6px; font: 13px ui-monospace, SFMono-Regular, Menlo, monospace; }
  .try textarea { min-height: 110px; resize: vertical; }
  .try button { justify-self: start; background: var(--brand); color: #fff; border: 0; border-radius: 6px; padding: 9px 20px; cursor: pointer; font-weight: 600; }
  .try button:hover { background: #1d4ed8; }
  .empty { color: var(--muted); padding: 40px; text-align: center; }
</style>
</head>
<body>
<header>
  <h1>Antdv API · 交互式接口文档</h1>
  <span class="meta" id="meta">加载中…</span>
  <a href="/openapi">查看规范原文 /openapi</a>
</header>
<div class="layout">
  <aside id="sidebar"><div class="empty">正在读取 /openapi …</div></aside>
  <main>
    <section class="card" id="detail"><div class="empty">从左侧选择一个接口，查看契约与 Try it 调试。</div></section>
  </main>
</div>
<script>
var API_PREFIX = '/api';
var specCache = null;

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function methodColor(method) {
  return { GET: 'var(--get)', POST: 'var(--post)', PUT: 'var(--put)', DELETE: 'var(--delete)', PATCH: '#7c3aed' }[method] || '#64748b';
}

function operationKey(method, path) { return method.toUpperCase() + ' ' + path; }

function allOperations(spec) {
  var list = [];
  Object.keys(spec.paths || {}).forEach(function (path) {
    Object.keys(spec.paths[path]).forEach(function (method) {
      var op = spec.paths[path][method];
      if (op && typeof op === 'object') list.push({ path: path, method: method.toUpperCase(), op: op });
    });
  });
  return list;
}

function renderSidebar(spec) {
  var groups = {};
  allOperations(spec).forEach(function (item) {
    var tag = (item.op.tags && item.op.tags[0]) || '未分类';
    (groups[tag] = groups[tag] || []).push(item);
  });
  var html = '';
  Object.keys(groups).sort().forEach(function (tag) {
    html += '<div class="group">' + esc(tag) + '</div>';
    groups[tag].forEach(function (item) {
      var key = operationKey(item.method, item.path);
      html += '<button data-key="' + esc(key) + '"><span class="op" style="color:' + methodColor(item.method) + '">' + item.method + '</span><span class="p">' + esc(item.path) + '</span></button>';
    });
  });
  document.getElementById('sidebar').innerHTML = html || '<div class="empty">规范中没有接口（构建产物可能未携带 server/api 源码）。</div>';
  Array.prototype.forEach.call(document.querySelectorAll('#sidebar button'), function (btn) {
    btn.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('#sidebar button'), function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      renderDetail(btn.getAttribute('data-key'));
    });
  });
}

function exampleText(op, status) {
  var response = (op.responses || {})[status] || {};
  var content = response.content || {};
  var json = content['application/json'] || {};
  return json.example == null ? '' : JSON.stringify(json.example, null, 2);
}

function paramsTable(op) {
  var rows = op.parameters || [];
  if (!rows.length && !op['x-validation-schema']) return '<p class="muted">无显式参数。</p>';
  var html = '<table><thead><tr><th>名称</th><th>位置</th><th>必填</th><th>类型 / 校验</th></tr></thead><tbody>';
  rows.forEach(function (p) {
    html += '<tr><td><code>' + esc(p.name) + '</code></td><td>' + esc(p.in) + '</td><td>' + (p.required ? '是' : '否') + '</td><td>' + esc((p.schema || {}).type || 'any') + '</td></tr>';
  });
  if (op['x-validation-schema']) {
    html += '<tr><td colspan="4">校验 schema：<code>' + esc(op['x-validation-schema']) + '</code>（components.schemas 占位引用）</td></tr>';
  }
  return html + '</tbody></table>';
}

function errorTable(op) {
  var codes = op['x-error-codes'] || [];
  if (!codes.length) return '';
  var html = '<table><thead><tr><th>业务码</th><th>说明</th></tr></thead><tbody>';
  codes.forEach(function (code) {
    var response = (op.responses || {})[String(code)] || {};
    html += '<tr><td><code>' + code + '</code></td><td>' + esc(response.description || '') + '</td></tr>';
  });
  return html + '</tbody></table>';
}

function renderDetail(key) {
  var found = null;
  allOperations(specCache).forEach(function (item) {
    if (operationKey(item.method, item.path) === key) found = item;
  });
  if (!found) return;
  var op = found.op;
  var url = API_PREFIX + found.path;
  var bodyExample = ((op.requestBody || {}).content || {})['application/json'] || {};
  var bodyValue = bodyExample.example == null ? '' : JSON.stringify(bodyExample.example, null, 2);
  var html = '';
  html += '<div class="title"><span class="method" style="background:' + methodColor(found.method) + '">' + found.method + '</span><span class="path">' + esc(found.path) + '</span>';
  (op.tags || []).forEach(function (t) { html += '<span class="tag">' + esc(t) + '</span>'; });
  if (op.deprecated) html += '<span class="tag" style="background:#fee2e2;color:#b91c1c">已弃用</span>';
  html += '</div>';
  html += '<p class="muted">' + esc(op.summary || op.description || '') + '</p>';
  if (op.description && op.description !== op.summary) html += '<p>' + esc(op.description) + '</p>';
  if (op['x-permission']) html += '<p>权限码：<code>' + esc(op['x-permission']) + '</code> · 需要 bearer token</p>';
  html += '</div><div class="card"><h2>参数</h2>' + paramsTable(op) + '</div>';
  html += '<div class="card"><h2>成功响应示例（R&lt;T&gt; 信封）</h2><pre>' + esc(exampleText(op, '200') || '{ "code": 200, "data": null, "message": "ok" }') + '</pre></div>';
  html += '<div class="card"><h2>错误码</h2>' + errorTable(op) + '</div>';
  html += '<div class="card"><h2>Try it</h2><div class="try">';
  html += '<label>请求路径（可追加 query）</label><input id="try-url" value="' + esc(url) + '" />';
  html += '<label>Bearer token（公开接口可留空）</label><input id="try-token" placeholder="token_admin_..." />';
  if (found.method !== 'GET' && found.method !== 'DELETE') {
    html += '<label>请求体 JSON</label><textarea id="try-body">' + esc(bodyValue) + '</textarea>';
  }
  html += '<button id="try-send">Try it → 发送请求</button><pre id="try-result">响应将显示在这里。</pre></div></div>';
  document.getElementById('detail').innerHTML = html;
  document.getElementById('try-send').addEventListener('click', function () { sendRequest(found.method); });
}

function sendRequest(method) {
  var url = document.getElementById('try-url').value;
  var token = document.getElementById('try-token').value.trim();
  var result = document.getElementById('try-result');
  var options = { method: method, headers: {} };
  if (token) options.headers['Authorization'] = 'Bearer ' + token;
  var bodyEl = document.getElementById('try-body');
  if (bodyEl && bodyEl.value.trim()) {
    options.headers['Content-Type'] = 'application/json';
    options.body = bodyEl.value;
  }
  result.textContent = '请求中…';
  fetch(url, options).then(function (res) {
    return res.text().then(function (text) { return { status: res.status, text: text }; });
  }).then(function (out) {
    var pretty = out.text;
    try { pretty = JSON.stringify(JSON.parse(out.text), null, 2); } catch (e) {}
    result.textContent = 'HTTP ' + out.status + '\\n' + pretty;
  }).catch(function (err) { result.textContent = '请求失败：' + err.message; });
}

fetch('/openapi').then(function (res) { return res.json(); }).then(function (spec) {
  specCache = spec;
  var count = allOperations(spec).length;
  document.getElementById('meta').textContent = 'OpenAPI ' + spec.openapi + ' · v' + spec.info.version + ' · ' + count + ' 个接口 · 生成于 ' + spec.info['x-generated-at'];
  renderSidebar(spec);
}).catch(function (err) {
  document.getElementById('sidebar').innerHTML = '<div class="empty">读取 /openapi 失败：' + esc(err.message) + '</div>';
});
</script>
</body>
</html>`;
