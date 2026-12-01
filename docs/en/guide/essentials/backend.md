# Backend service (Hono)

The project ships a real backend service built on Hono v4 and SQLite. It provides 169 RESTful endpoints, a unified response contract, server-side authorization and audit logging. All frontend `/api/**` requests are answered by this service — there is no in-browser interception or snapshot.

```
Development: apps/web dev server ── 6080
   ├── Vite serves page modules and HMR
   └── Hono dev server plugin serves /api/** and /_ws (source: apps/web/server)

Production: node .hono/server.mjs ── same origin
   ├── static pages (public, from vite build's dist)
   └── /api/** and /_ws served by the Hono server
```

- Config: `apps/web/server/app.ts`; source: `apps/web/server/`; the SQLite database lives in `apps/web/.data/` (override with `DB_FILE`).
- In development the `hono-dev-server` plugin shares Vite's dev server with the frontend — no separate port or reverse proxy.
- In production run `pnpm server:build` to build the Node server and `pnpm server:start` to launch it. The static frontend is copied to `public/` and served from the same origin.
- The environment is selected by `APP_ENV` (preferred) / `NODE_ENV`. On startup `SEED_VERSION` decides whether to rebuild: business data is kept when the version matches, otherwise tables are dropped, recreated and reseeded.

## Automatic route registration

Dispatch uses Hono's explicit route registry: every handler declares `method` and `path` via `defineRoute({ method, path, handler })` — the single source of truth for the URL. After adding a file under `apps/web/server/api/`, run `node server/generate-routes.mjs` to regenerate `server/routes.generated.ts` (currently 169 handlers / 128 unique paths):

```ts
// server/api/system/tag/list.get.ts
import { success } from '../../../utils/response';
import { defineRoute } from '../../../runtime';

export default defineRoute({
  method: 'GET',
  path: '/system/tag',
  handler({ query }) {
    return success(
      { items: [{ id: 1, name: String(query.keyword ?? '') }], total: 1 },
      'ok',
    );
  },
});
```

- Paths follow REST: `GET /system/tag` (list), `POST /system/tag` (create), `GET/PUT/DELETE /system/tag/:id` (detail/update/delete); action-style sub-resources such as `/tree`, `/options` and `/stats` are declared separately.
- File names only organize source code; they do not determine the URL. Different methods on the same path live in different files.
- The registry sorts by path specificity, so static paths win over `/:id` dynamic segments and detail routes cannot shadow list routes.
- `defineRoute` only handles request adaptation, error normalization, the unified envelope, tracing headers and auditing — it does not participate in routing. Its optional `permission` field registers the endpoint permission code.

## Response contract

Every API returns `{ code, data, message }`. Business failures still use HTTP 200 and are distinguished by `code`. Trace IDs and timing are delivered via `x-request-id` / `x-trace-id` / `x-response-time` headers.

Requests pass through this middleware chain: `trace → timing → IP rules → debounce → rate limit → tenant → auth → RBAC → MFA → data scope → audit`. RBAC resolves the required permission code from `method + path`; data scope supports `all/custom/dept/self`. Endpoints without a declared permission are allowed by default so permissions can be rolled out gradually.

## Data access

SQLite is the only storage. The DDL source of truth is `apps/web/server/utils/db/sqlite/schema.ts` (51 tables), which generates `server/db/schema.sql` and `server/db/schema-sql.generated.ts`. Built-in data comes solely from `server/db/seed-data.sql` (including 53 permission codes) and its generated constant. `server/db-init.ts` initializes idempotently against `SEED_VERSION = 12`: matching versions execute `SCHEMA_SQL` and keep business data; a version change drops, recreates and reseeds the tables.Config/metadata lives in `tb_app_data` and is read via `readAppData<T>(key)`; `utils/db/**` no longer embeds record data.

The schema follows `backend/prisma/schema.prisma`: strongly typed business columns plus a `data` JSON fallback, `tenant_id`, soft-delete and audit fields, with relationships declared as explicit foreign keys (constraints are disabled at runtime for soft deletes and bulk reloads) and indexes on frequently filtered columns. All reads and writes go through `utils/db/**`, which keeps the typed column mirror in sync on every write.

## Foundation modules

| Module               | Location and capabilities                                                                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RBAC                 | `utils/db/permission.ts`, `middleware/rbac.ts`, `api/system/permission/**`, `api/system/user/[id]/roles.*`, `api/system/role/[id]/permissions.*`; user / role / permission graph with endpoint and data-scope checks |
| Multi-level approval | `utils/db/approval-template.ts`, `utils/db/approval-task.ts`, `utils/approval-advanced.ts`, `api/approval/**`; custom nodes and approver sources (fixed / leader / role / initiator), serial and parallel countersign, todo / done, approve / reject / withdraw |
| File management      | `utils/storage/**`, `utils/db/upload-session.ts`, `api/system/file/**`; upload, download, chunked upload (init / part / complete), metadata and access control, local or in-memory backend |
| Job scheduling       | `utils/scheduler/**`, `utils/db/job.ts`, `api/job/**`, `job-bootstrap.ts`; dynamic create and start/stop, 5-field cron, parameters and run logs, overlap prevention and timeout abort, status metrics |
| API documentation    | `utils/openapi-generator.ts`, `utils/openapi-spec.ts`; `GET /openapi` serves OpenAPI 3.1 and `GET /docs` serves a self-contained interactive page                                |
| Unified logging      | `utils/db/request-log.ts`, `utils/db/error-log.ts`, `logging-setup.ts`, `api/system/*log*`, `api/log/search`; request / audit / error logs, level filtering and search, masked before persistence |

## API docs and verification

`GET /openapi` serves an OpenAPI 3.1 document (169 operations / 128 unique paths), built by scanning `server/api` source without importing or executing handlers. `GET /docs` is a self-contained interactive page: operations grouped by tag on the left, parameters, error codes and a "try it" panel on the right, with no external CDN dependency.

- `pnpm build:web`: build the static frontend.
- `pnpm server:build` / `pnpm server:start`: build and launch the production backend.
- `pnpm test:unit`: unit tests; server type-check reports 0 errors, DDL 50/50 executable, module tests 63/63.
- `pnpm test:e2e`: Playwright end-to-end tests on three engines.

For the full table design, field type mapping and relationship rationale, see [database and architecture design](/DATABASE_DESIGN).
