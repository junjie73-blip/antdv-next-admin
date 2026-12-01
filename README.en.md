# Antdv Next Vue Admin

**English** | [简体中文](./README.md)

A modern enterprise admin template: Vue 3 + TypeScript + reka-ui / shadcn-vue + Tailwind CSS v4, pnpm monorepo. It ships a real Hono + SQLite backend (same origin in development) with six foundation modules — RBAC, multi-level approval, file management, job scheduling, API docs and unified logging — plus chromium / firefox / webkit end-to-end tests.

---

## Tech stack

| Category        | Technology         | Version      |
| --------------- | ------------------ | ------------ |
| Framework       | Vue 3 + TypeScript | 3.5.43 / 6.0 |
| UI              | reka-ui + shadcn   | 2.11.0       |
| Styling         | Tailwind CSS v4    | ^4.3.3       |
| State           | Pinia 3            | ^3.0.4       |
| Routing         | Vue Router         | ^5.3.1       |
| HTTP            | custom fetch layer | —            |
| i18n            | vue-i18n           | ^11.4.13     |
| Charts          | ECharts            | ^6.1.0       |
| Build           | Vite               | ^8.3.3       |
| Backend         | Hono + SQLite      | 4.13.22      |
| Package manager | pnpm               | 10.12.4      |

Most versions come from the catalog in the root `pnpm-workspace.yaml`; sub-packages write `"xxx": "catalog:"`. Hono and `@hono/node-server` are declared directly in `apps/web/package.json`. This table reflects the currently installed versions.

---

## Quick start

```bash
pnpm install          # preinstall enforces pnpm; npm/yarn are blocked
pnpm dev              # admin app  http://localhost:6080
```

Login account: `admin` / `admin123`.

The backend runs on Hono v4: in dev a plugin serves `/api/**` and `/_ws` on the same Vite port (6080), with no separate process. In production use `pnpm server:build` + `pnpm server:start` to serve pages and APIs from one origin. Data lives in SQLite (`apps/web/.data/`, override with `DB_FILE`); when the seed version changes the database is rebuilt and seeded automatically. Requires Node `>=22`. API docs: `/docs` (interactive) and `/openapi` (OpenAPI 3.1 spec).

---

## Backend and API foundation

The backend lives in `apps/web/server/` and exposes 169 RESTful endpoints: `GET/POST /system/user` for list/create, `GET/PUT/DELETE /system/user/:id` for detail/update/delete, with action-style sub-resources such as `/tree`, `/options` and `/stats` declared separately. Every response is `{ code, data, message }`; business failures still return HTTP 200 and are distinguished by `code`. Trace IDs and timing are delivered via `x-request-id` / `x-trace-id` / `x-response-time` headers.

The DDL source of truth is `server/utils/db/sqlite/schema.ts` (51 tables), which generates `server/db/schema.sql` and `schema-sql.generated.ts`. Built-in data comes solely from `server/db/seed-data.sql` (including 53 permission codes). `server/db-init.ts` initializes idempotently against `SEED_VERSION = 12`: business data is preserved when the version matches, otherwise tables are dropped, recreated and reseeded. Config/metadata (report datasets, chart widgets, monitor snapshot, config panels, record modules, field labels, builtin permission codes) lives in `tb_app_data`; `utils/db/**` only holds repositories and queries, with no inline record data.All reads and writes go through `utils/db/**`; strongly typed columns coexist with a `data` JSON fallback, and relationships are declared as explicit foreign keys (constraints are disabled at runtime to support soft deletes and bulk reloads).

| Module           | Capabilities                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| RBAC             | User / role / permission graph, 53 built-in permission codes, declarative endpoint checks plus `all/custom/dept/self` data scope |
| Multi-level approval | Custom nodes and approver sources (fixed / leader / role / initiator), serial and parallel countersign, todo / done, approve / reject / withdraw |
| File management  | Upload, download, chunked upload (init / part / complete), metadata and access control, local or in-memory storage backend |
| Job scheduling   | Dynamic create and start/stop, 5-field cron, parameters and run logs, overlap prevention and timeout abort, status metrics |
| API documentation | `GET /openapi` serves OpenAPI 3.1 (169 operations / 128 paths); `GET /docs` is a self-contained interactive page with "try it" |
| Unified logging  | Request, audit and error logs collected in one place, level filtering and search, masked with the server-side policy before persistence |

Middleware is mounted in this order: `trace → timing → IP rules → debounce → rate limit → tenant → auth → RBAC → MFA → data scope → audit`. Endpoints without a declared permission are allowed by default to keep legacy routes working while permissions are rolled out gradually. See [database and architecture design](./docs/DATABASE_DESIGN.md) and the docs site's [backend service](./docs/guide/essentials/backend.md) page.

---

## Security

The template ships a Security Center (overview / audit trail / masking policies / AI security policies / AI call audit) with five-field request auditing, policy-driven server-side masking, menu and button level authorization, prompt injection detection, output moderation, rate limiting and risk grading. The backend adds endpoint-level RBAC, data-scope filtering and request / audit / error logs. See [SECURITY.md](./SECURITY.md) for scope, compliance mapping and extension points.

---

## Screenshots

> Captured from the local dev environment (`admin` / `admin123`), light theme, 1440×900.

### Analytics dashboard

KPI cards + ECharts trend chart. All colors come from design tokens, so switching a theme preset updates them automatically.

![Analytics dashboard](./screenshots/01-analysis.png)

### System management

Department tree on the left, data table on the right — every table has an action column. Create / edit uses a modal form; details use a drawer.

![User management](./screenshots/02-system-user.png)

<details>
<summary>More screenshots</summary>

**Component examples overview**

![Component examples](./screenshots/03-components.png)

**System logs** (operation / login / error logs merged into tabs)

![System logs](./screenshots/04-system-log.png)

**Modal form** (all fields visible with a pinned footer)

![Modal form](./screenshots/05-modal-form.png)

</details>

---

## Repository structure

```
apps/
├── web/                  # admin app (@antdv/web)
│   ├── src/
│   │   ├── api/          # API wrappers (request.ts provides get/post/put/del)
│   │   ├── composables/  # app-level composables (re-export @antdv/request)
│   │   ├── config/       # constants (cache key names, login path, etc.)
│   │   ├── layouts/      # app-side layout assembly (shells come from @antdv/layouts)
│   │   ├── locales/      # zh-CN / en-US
│   │   ├── plugins/      # runtime injection (request credentials, vue-query, table, UI shells)
│   │   ├── router/       # file-convention routing + guard registration (guards from @antdv/router)
│   │   ├── stores/       # user / app / route / dict / tabs
│   │   ├── utils/        # ws.ts singleton, cache, crypto, security init
│   │   └── views/        # pages: login system dashboard screen components ...
│   ├── e2e/              # Playwright end-to-end tests (three engines)
│   └── server/           # Hono backend source
│       ├── api/          # 169 handlers; file names organize source, defineRoute declares the URL
│       ├── contracts/    # status codes, errors, DTOs and permission contracts (framework-agnostic)
│       ├── db/           # schema.sql, seed-data.sql and their generated constants
│       ├── middleware/   # 13 middlewares (auth / rbac / rate-limit / audit / data-scope ...)
│       ├── utils/        # repositories, security, storage, scheduler, OpenAPI generator
│       └── *.ts/*.mjs    # runtime: app / runtime / route registry / db-init / scheduler and log hooks / build script
docs/                     # VitePress docs site, a package beside apps/; not part of the app build
packages/                 # runtime sub-packages (core/{base,ui-kit,composables,preferences} / request / layouts / router / enums / utils / directives ...)
internal/                 # build and lint tooling (vite-config / lint-configs / tsconfig / node-utils)
scripts/                  # repo tasks such as vsh
.changeset/               # versions and change notes
.github/workflows/        # ci.yml (CI gate) + docs.yml
```

> **Key constraint**: `packages/*` must **never** import `pinia` / `vue-router` / stores; capabilities they need are obtained via dependency injection, so each package can be reused standalone in other projects. What consumers get from a sub-package is its **`dist` output**, so after changing `packages/*/src` run `pnpm --filter <pkg> build` and restart dev.

---

## Development scripts

```bash
pnpm build            # full build (turbo)
pnpm dev:web          # web only (pages + same-origin API)
pnpm build:web        # build the static frontend only
pnpm server           # build and start the production backend (one origin)
pnpm server:build     # build backend into apps/web/.hono/ only
pnpm server:start     # start the already-built backend
pnpm lint             # eslint (vsh lint)
pnpm check            # circular deps + dependency direction + type-check + spelling
pnpm test:unit        # vitest, builds dependencies first per the turbo task graph
pnpm test:e2e         # Playwright, chromium / firefox / webkit
pnpm check:type       # vue-tsc (pre-existing type debt; reports but does not block)
pnpm docs:dev         # VitePress docs site (http://localhost:5200)
pnpm changeset        # record a change note
```

Server type-check: 0 errors; DDL: 50/50 executable; module tests: 63/63; web tests: 180/181 (the only failure is the pre-existing case `src/api/__tests__/request.spec.ts:103`). CI (`.github/workflows/ci.yml`) has three jobs: `quality` (lint + circular dependencies + unit tests, blocking), `e2e` (three-engine matrix, blocking) and `type-check` (pre-existing debt, reports but does not block).

---

## Contributing

- Commit messages follow the Angular commit convention (Conventional Commits); `pnpm commit` generates them interactively;
- Make sure `pnpm lint` and `pnpm test:unit` pass before committing;
- Add a changeset (`pnpm changeset`) for changes that affect released artifacts.

---

## License

MIT, see `LICENSE`.
