-- server 数据库初始化脚本（由 server/generate-schema-sql.mjs 生成，勿手改）
-- 单一真源：server/utils/db/sqlite/schema.ts
-- 执行方式：Hono 启动时由 db-init.ts 执行 SCHEMA_SQL
-- 全部语句可重复执行（CREATE IF NOT EXISTS / INSERT OR REPLACE）
-- seed_version = 14

-- ========== 建库级 PRAGMA ==========
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
-- 外键声明用于表达模型关联；运行时关闭强制，因业务删除为软删除、写入经仓储层。
PRAGMA foreign_keys = OFF;

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS __meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_user (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "avatar"            TEXT,
  "createdAt"         TEXT,
  "deptId"            REAL,
  "deptName"          TEXT,
  "email"             TEXT,
  "gender"            REAL,
  "id"                REAL,
  "nickname"          TEXT,
  "phone"             TEXT,
  "remark"            TEXT,
  "roles"             TEXT,
  "status"            REAL,
  "updatedAt"         TEXT,
  "username"          TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_user_deleted ON tb_user(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_user_biz ON tb_user(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_user_created ON tb_user(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_user_tenant ON tb_user(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_user_deptid ON tb_user("deptId");
CREATE INDEX IF NOT EXISTS idx_tb_user_status ON tb_user("status");
CREATE INDEX IF NOT EXISTS idx_tb_user_username ON tb_user("username");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_dept (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "code"              TEXT,
  "createdAt"         TEXT,
  "id"                REAL,
  "leader"            TEXT,
  "name"              TEXT,
  "parentId"          REAL,
  "phone"             TEXT,
  "remark"            TEXT,
  "sortOrder"         REAL,
  "status"            REAL,
  "userCount"         REAL,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_dept_deleted ON tb_dept(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_dept_biz ON tb_dept(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_dept_created ON tb_dept(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_dept_tenant ON tb_dept(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_dept_code ON tb_dept("code");
CREATE INDEX IF NOT EXISTS idx_tb_dept_parentid ON tb_dept("parentId");
CREATE INDEX IF NOT EXISTS idx_tb_dept_status ON tb_dept("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_role (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "code"              TEXT,
  "createdAt"         TEXT,
  "description"       TEXT,
  "id"                REAL,
  "menuIds"           TEXT,
  "name"              TEXT,
  "sort"              REAL,
  "status"            REAL,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_role_deleted ON tb_role(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_role_biz ON tb_role(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_role_created ON tb_role(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_role_tenant ON tb_role(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_role_code ON tb_role("code");
CREATE INDEX IF NOT EXISTS idx_tb_role_status ON tb_role("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_post (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "code"              TEXT,
  "createdAt"         TEXT,
  "deptId"            REAL,
  "deptName"          TEXT,
  "id"                REAL,
  "name"              TEXT,
  "remark"            TEXT,
  "sortOrder"         REAL,
  "status"            REAL,
  "userCount"         REAL,
  "userIds"           TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_post_deleted ON tb_post(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_post_biz ON tb_post(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_post_created ON tb_post(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_post_tenant ON tb_post(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_post_code ON tb_post("code");
CREATE INDEX IF NOT EXISTS idx_tb_post_deptid ON tb_post("deptId");
CREATE INDEX IF NOT EXISTS idx_tb_post_status ON tb_post("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_dict_type (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "items"             TEXT,
  "remark"            TEXT,
  "status"            REAL,
  "typeCode"          TEXT,
  "typeName"          TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_dict_type_deleted ON tb_dict_type(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_dict_type_biz ON tb_dict_type(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_dict_type_created ON tb_dict_type(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_dict_type_tenant ON tb_dict_type(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_dict_type_status ON tb_dict_type("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_dict_item (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_dict_item_deleted ON tb_dict_item(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_dict_item_biz ON tb_dict_item(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_dict_item_created ON tb_dict_item(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_dict_item_tenant ON tb_dict_item(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_notice (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "content"           TEXT,
  "id"                REAL,
  "priority"          REAL,
  "readTime"          TEXT,
  "sender"            TEXT,
  "sendTime"          TEXT,
  "status"            REAL,
  "title"             TEXT,
  "type"              REAL,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_notice_deleted ON tb_notice(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_notice_biz ON tb_notice(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_notice_created ON tb_notice(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_notice_tenant ON tb_notice(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_notice_status ON tb_notice("status");
CREATE INDEX IF NOT EXISTS idx_tb_notice_type ON tb_notice("type");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_file (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "createdAt"         TEXT,
  "extension"         TEXT,
  "id"                REAL,
  "isFolder"          INTEGER,
  "mimeType"          TEXT,
  "name"              TEXT,
  "parentId"          TEXT,
  "path"              TEXT,
  "size"              REAL,
  "sizeDisplay"       TEXT,
  "type"              TEXT,
  "updatedAt"         TEXT,
  "uploader"          TEXT,
  "uploaderId"        REAL,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_file_deleted ON tb_file(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_file_biz ON tb_file(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_file_created ON tb_file(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_file_tenant ON tb_file(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_file_parentid ON tb_file("parentId");
CREATE INDEX IF NOT EXISTS idx_tb_file_type ON tb_file("type");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_online (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "browser"           TEXT,
  "id"                REAL,
  "ip"                TEXT,
  "location"          TEXT,
  "loginTime"         TEXT,
  "nickname"          TEXT,
  "os"                TEXT,
  "sessionId"         TEXT,
  "status"            REAL,
  "tokenId"           TEXT,
  "username"          TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_online_deleted ON tb_online(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_online_biz ON tb_online(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_online_created ON tb_online(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_online_tenant ON tb_online(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_online_status ON tb_online("status");
CREATE INDEX IF NOT EXISTS idx_tb_online_username ON tb_online("username");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_oper_log (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "costTime"          REAL,
  "errorMsg"          TEXT,
  "id"                REAL,
  "jsonResult"        TEXT,
  "method"            TEXT,
  "operatorType"      REAL,
  "operIp"            TEXT,
  "operLocation"      TEXT,
  "operName"          TEXT,
  "operParam"         TEXT,
  "operTime"          TEXT,
  "operType"          TEXT,
  "operUrl"           TEXT,
  "requestMethod"     TEXT,
  "status"            REAL,
  "title"             TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_oper_log_deleted ON tb_oper_log(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_oper_log_biz ON tb_oper_log(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_oper_log_created ON tb_oper_log(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_oper_log_tenant ON tb_oper_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_oper_log_status ON tb_oper_log("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_login_log (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "browser"           TEXT,
  "duration"          REAL,
  "id"                REAL,
  "ip"                TEXT,
  "location"          TEXT,
  "loginAccount"      TEXT,
  "loginTime"         TEXT,
  "message"           TEXT,
  "os"                TEXT,
  "status"            TEXT,
  "userAgent"         TEXT,
  "username"          TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_login_log_deleted ON tb_login_log(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_login_log_biz ON tb_login_log(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_login_log_created ON tb_login_log(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_login_log_tenant ON tb_login_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_login_log_status ON tb_login_log("status");
CREATE INDEX IF NOT EXISTS idx_tb_login_log_username ON tb_login_log("username");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_client_log (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "level"             TEXT,
  "message"           TEXT,
  "page"              TEXT,
  "source"            TEXT,
  "time"              TEXT,
  "traceId"           TEXT,
  "username"          TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_client_log_deleted ON tb_client_log(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_client_log_biz ON tb_client_log(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_client_log_created ON tb_client_log(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_client_log_tenant ON tb_client_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_client_log_level ON tb_client_log("level");
CREATE INDEX IF NOT EXISTS idx_tb_client_log_traceid ON tb_client_log("traceId");
CREATE INDEX IF NOT EXISTS idx_tb_client_log_username ON tb_client_log("username");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_captcha_log (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "code"              TEXT,
  "id"                REAL,
  "ip"                TEXT,
  "location"          TEXT,
  "receiver"          TEXT,
  "result"            TEXT,
  "scene"             TEXT,
  "time"              TEXT,
  "type"              TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_captcha_log_deleted ON tb_captcha_log(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_captcha_log_biz ON tb_captcha_log(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_captcha_log_created ON tb_captcha_log(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_captcha_log_tenant ON tb_captcha_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_captcha_log_code ON tb_captcha_log("code");
CREATE INDEX IF NOT EXISTS idx_tb_captcha_log_type ON tb_captcha_log("type");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_settings (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "createdAt"         TEXT,
  "description"       TEXT,
  "enabled"           INTEGER,
  "group"             TEXT,
  "id"                REAL,
  "key"               TEXT,
  "name"              TEXT,
  "type"              TEXT,
  "updatedAt"         TEXT,
  "value"             TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_settings_deleted ON tb_settings(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_settings_biz ON tb_settings(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_settings_created ON tb_settings(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_settings_tenant ON tb_settings(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_settings_type ON tb_settings("type");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_config (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                TEXT,
  "values"            TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_config_deleted ON tb_config(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_config_biz ON tb_config(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_config_created ON tb_config(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_config_tenant ON tb_config(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_task (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "createdAt"         TEXT,
  "dueDate"           TEXT,
  "id"                REAL,
  "owner"             TEXT,
  "priority"          TEXT,
  "progress"          REAL,
  "remark"            TEXT,
  "status"            TEXT,
  "title"             TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_task_deleted ON tb_task(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_task_biz ON tb_task(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_task_created ON tb_task(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_task_tenant ON tb_task(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_task_status ON tb_task("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_approval (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "amount"            TEXT,
  "applicant"         TEXT,
  "approver"          TEXT,
  "code"              TEXT,
  "date"              TEXT,
  "groupId"           REAL,
  "id"                REAL,
  "reason"            TEXT,
  "status"            TEXT,
  "title"             TEXT,
  "type"              TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_approval_deleted ON tb_approval(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_approval_biz ON tb_approval(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_created ON tb_approval(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_approval_tenant ON tb_approval(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_code ON tb_approval("code");
CREATE INDEX IF NOT EXISTS idx_tb_approval_status ON tb_approval("status");
CREATE INDEX IF NOT EXISTS idx_tb_approval_type ON tb_approval("type");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_approval_group (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "code"              TEXT,
  "description"       TEXT,
  "id"                REAL,
  "name"              TEXT,
  "owner"             TEXT,
  "processCount"      REAL,
  "status"            TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_approval_group_deleted ON tb_approval_group(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_approval_group_biz ON tb_approval_group(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_group_created ON tb_approval_group(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_approval_group_tenant ON tb_approval_group(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_group_code ON tb_approval_group("code");
CREATE INDEX IF NOT EXISTS idx_tb_approval_group_status ON tb_approval_group("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_approval_instance (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "code"              TEXT,
  "duration"          TEXT,
  "finishedAt"        TEXT,
  "groupName"         TEXT,
  "id"                REAL,
  "name"              TEXT,
  "node"              TEXT,
  "owner"             TEXT,
  "startTime"         TEXT,
  "status"            TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_approval_instance_deleted ON tb_approval_instance(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_approval_instance_biz ON tb_approval_instance(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_instance_created ON tb_approval_instance(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_approval_instance_tenant ON tb_approval_instance(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_instance_code ON tb_approval_instance("code");
CREATE INDEX IF NOT EXISTS idx_tb_approval_instance_status ON tb_approval_instance("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_approval_level (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_approval_level_deleted ON tb_approval_level(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_approval_level_biz ON tb_approval_level(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_level_created ON tb_approval_level(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_approval_level_tenant ON tb_approval_level(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_ai_agent (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "code"              TEXT,
  "description"       TEXT,
  "id"                REAL,
  "name"              TEXT,
  "owner"             TEXT,
  "status"            TEXT,
  "tags"              TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_ai_agent_deleted ON tb_ai_agent(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_ai_agent_biz ON tb_ai_agent(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_agent_created ON tb_ai_agent(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_ai_agent_tenant ON tb_ai_agent(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_agent_code ON tb_ai_agent("code");
CREATE INDEX IF NOT EXISTS idx_tb_ai_agent_status ON tb_ai_agent("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_ai_provider (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "code"              TEXT,
  "description"       TEXT,
  "endpoint"          TEXT,
  "id"                REAL,
  "keyMasked"         TEXT,
  "keyStatus"         TEXT,
  "name"              TEXT,
  "protocol"          TEXT,
  "status"            TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_ai_provider_deleted ON tb_ai_provider(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_ai_provider_biz ON tb_ai_provider(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_provider_created ON tb_ai_provider(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_ai_provider_tenant ON tb_ai_provider(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_provider_code ON tb_ai_provider("code");
CREATE INDEX IF NOT EXISTS idx_tb_ai_provider_status ON tb_ai_provider("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_ai_model (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "callsToday"        REAL,
  "code"              TEXT,
  "context"           TEXT,
  "id"                REAL,
  "name"              TEXT,
  "protocol"          TEXT,
  "providerId"        REAL,
  "providerName"      TEXT,
  "status"            TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_ai_model_deleted ON tb_ai_model(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_ai_model_biz ON tb_ai_model(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_model_created ON tb_ai_model(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_ai_model_tenant ON tb_ai_model(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_model_code ON tb_ai_model("code");
CREATE INDEX IF NOT EXISTS idx_tb_ai_model_status ON tb_ai_model("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_ai_knowledge (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "chunks"            REAL,
  "code"              TEXT,
  "docs"              REAL,
  "id"                REAL,
  "name"              TEXT,
  "scope"             TEXT,
  "status"            TEXT,
  "updatedAt"         TEXT,
  "vectorModel"       TEXT,
  "vectors"           REAL,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_ai_knowledge_deleted ON tb_ai_knowledge(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_ai_knowledge_biz ON tb_ai_knowledge(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_knowledge_created ON tb_ai_knowledge(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_ai_knowledge_tenant ON tb_ai_knowledge(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_knowledge_code ON tb_ai_knowledge("code");
CREATE INDEX IF NOT EXISTS idx_tb_ai_knowledge_status ON tb_ai_knowledge("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_ai_flow (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "code"              TEXT,
  "description"       TEXT,
  "id"                REAL,
  "name"              TEXT,
  "nodeCount"         REAL,
  "status"            TEXT,
  "updatedAt"         TEXT,
  "version"           REAL,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_ai_flow_deleted ON tb_ai_flow(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_ai_flow_biz ON tb_ai_flow(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_flow_created ON tb_ai_flow(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_ai_flow_tenant ON tb_ai_flow(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_flow_code ON tb_ai_flow("code");
CREATE INDEX IF NOT EXISTS idx_tb_ai_flow_status ON tb_ai_flow("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_table_demo (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "address"           TEXT,
  "age"               REAL,
  "createdAt"         TEXT,
  "email"             TEXT,
  "id"                TEXT,
  "name"              TEXT,
  "phone"             TEXT,
  "status"            TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_table_demo_deleted ON tb_table_demo(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_table_demo_biz ON tb_table_demo(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_table_demo_created ON tb_table_demo(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_table_demo_tenant ON tb_table_demo(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_table_demo_status ON tb_table_demo("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_security_event (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "createdAt"         TEXT,
  "description"       TEXT,
  "id"                TEXT,
  "level"             TEXT,
  "location"          TEXT,
  "sourceIp"          TEXT,
  "status"            TEXT,
  "title"             TEXT,
  "type"              TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_security_event_deleted ON tb_security_event(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_security_event_biz ON tb_security_event(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_event_created ON tb_security_event(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_security_event_tenant ON tb_security_event(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_event_level ON tb_security_event("level");
CREATE INDEX IF NOT EXISTS idx_tb_security_event_status ON tb_security_event("status");
CREATE INDEX IF NOT EXISTS idx_tb_security_event_type ON tb_security_event("type");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_security_alert (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "actions"           TEXT,
  "id"                TEXT,
  "level"             TEXT,
  "message"           TEXT,
  "source"            TEXT,
  "timestamp"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_security_alert_deleted ON tb_security_alert(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_security_alert_biz ON tb_security_alert(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_alert_created ON tb_security_alert(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_security_alert_tenant ON tb_security_alert(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_alert_level ON tb_security_alert("level");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_security_audit (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "action"            TEXT,
  "actor"             TEXT,
  "createdAt"         TEXT,
  "detail"            TEXT,
  "id"                TEXT,
  "ip"                TEXT,
  "method"            TEXT,
  "path"              TEXT,
  "result"            TEXT,
  "risk"              TEXT,
  "traceId"           TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_security_audit_deleted ON tb_security_audit(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_security_audit_biz ON tb_security_audit(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_audit_created ON tb_security_audit(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_security_audit_tenant ON tb_security_audit(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_audit_action ON tb_security_audit("action");
CREATE INDEX IF NOT EXISTS idx_tb_security_audit_traceid ON tb_security_audit("traceId");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_security_mask_policy (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "enabled"           INTEGER,
  "field"             TEXT,
  "id"                REAL,
  "keepEnd"           REAL,
  "keepStart"         REAL,
  "scope"             TEXT,
  "type"              TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_security_mask_policy_deleted ON tb_security_mask_policy(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_security_mask_policy_biz ON tb_security_mask_policy(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_mask_policy_created ON tb_security_mask_policy(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_security_mask_policy_tenant ON tb_security_mask_policy(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_mask_policy_type ON tb_security_mask_policy("type");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_security_ai_policy (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "action"            TEXT,
  "description"       TEXT,
  "enabled"           INTEGER,
  "id"                REAL,
  "key"               TEXT,
  "name"              TEXT,
  "threshold"         REAL,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_policy_deleted ON tb_security_ai_policy(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_policy_biz ON tb_security_ai_policy(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_policy_created ON tb_security_ai_policy(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_policy_tenant ON tb_security_ai_policy(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_policy_action ON tb_security_ai_policy("action");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_security_ai_call (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "action"            TEXT,
  "actor"             TEXT,
  "categories"        TEXT,
  "createdAt"         TEXT,
  "id"                TEXT,
  "level"             TEXT,
  "prompt"            TEXT,
  "traceId"           TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_call_deleted ON tb_security_ai_call(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_call_biz ON tb_security_ai_call(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_call_created ON tb_security_ai_call(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_call_tenant ON tb_security_ai_call(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_call_action ON tb_security_ai_call("action");
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_call_level ON tb_security_ai_call("level");
CREATE INDEX IF NOT EXISTS idx_tb_security_ai_call_traceid ON tb_security_ai_call("traceId");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_ai_cp_provider (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "enabled"           INTEGER,
  "endpoint"          TEXT,
  "id"                REAL,
  "keyRef"            TEXT,
  "keyTail"           TEXT,
  "models"            TEXT,
  "name"              TEXT,
  "protocol"          TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_provider_deleted ON tb_ai_cp_provider(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_provider_biz ON tb_ai_cp_provider(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_provider_created ON tb_ai_cp_provider(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_provider_tenant ON tb_ai_cp_provider(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_ai_cp_prompt (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "enabled"           INTEGER,
  "id"                REAL,
  "name"              TEXT,
  "route"             TEXT,
  "system"            TEXT,
  "updatedAt"         TEXT,
  "variables"         TEXT,
  "version"           REAL,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_prompt_deleted ON tb_ai_cp_prompt(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_prompt_biz ON tb_ai_cp_prompt(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_prompt_created ON tb_ai_cp_prompt(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_prompt_tenant ON tb_ai_cp_prompt(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_ai_cp_context (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "maskPii"           INTEGER,
  "maxHistory"        REAL,
  "maxTokens"         REAL,
  "name"              TEXT,
  "strategy"          TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_context_deleted ON tb_ai_cp_context(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_context_biz ON tb_ai_cp_context(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_context_created ON tb_ai_cp_context(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_context_tenant ON tb_ai_cp_context(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_ai_cp_trace (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "args"              TEXT,
  "createdAt"         TEXT,
  "id"                REAL,
  "ms"                REAL,
  "result"            TEXT,
  "route"             TEXT,
  "tokens"            REAL,
  "tool"              TEXT,
  "traceId"           TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_trace_deleted ON tb_ai_cp_trace(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_trace_biz ON tb_ai_cp_trace(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_trace_created ON tb_ai_cp_trace(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_trace_tenant ON tb_ai_cp_trace(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_ai_cp_trace_traceid ON tb_ai_cp_trace("traceId");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_permission (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "code"              TEXT,
  "name"              TEXT,
  "module"            TEXT,
  "type"              TEXT,
  "resource"          TEXT,
  "action"            TEXT,
  "description"       TEXT,
  "scope"             TEXT,
  "status"            TEXT,
  "sortOrder"         REAL,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_permission_deleted ON tb_permission(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_permission_biz ON tb_permission(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_permission_created ON tb_permission(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_permission_tenant ON tb_permission(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_permission_code ON tb_permission("code");
CREATE INDEX IF NOT EXISTS idx_tb_permission_type ON tb_permission("type");
CREATE INDEX IF NOT EXISTS idx_tb_permission_action ON tb_permission("action");
CREATE INDEX IF NOT EXISTS idx_tb_permission_status ON tb_permission("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_approval_template (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "name"              TEXT,
  "code"              TEXT,
  "description"       TEXT,
  "status"            TEXT,
  "mode"              TEXT,
  "nodes"             TEXT,
  "owner"             TEXT,
  "version"           REAL,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_approval_template_deleted ON tb_approval_template(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_approval_template_biz ON tb_approval_template(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_template_created ON tb_approval_template(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_approval_template_tenant ON tb_approval_template(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_template_code ON tb_approval_template("code");
CREATE INDEX IF NOT EXISTS idx_tb_approval_template_status ON tb_approval_template("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_approval_task (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "recordId"          REAL,
  "instanceId"        REAL,
  "nodeId"            TEXT,
  "title"             TEXT,
  "assignee"          TEXT,
  "status"            TEXT,
  "action"            TEXT,
  "comment"           TEXT,
  "actedAt"           TEXT,
  "dueAt"             TEXT,
  "round"             REAL,
  "step"              REAL,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_approval_task_deleted ON tb_approval_task(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_approval_task_biz ON tb_approval_task(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_task_created ON tb_approval_task(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_approval_task_tenant ON tb_approval_task(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_approval_task_recordid ON tb_approval_task("recordId");
CREATE INDEX IF NOT EXISTS idx_tb_approval_task_assignee ON tb_approval_task("assignee");
CREATE INDEX IF NOT EXISTS idx_tb_approval_task_status ON tb_approval_task("status");
CREATE INDEX IF NOT EXISTS idx_tb_approval_task_action ON tb_approval_task("action");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_job (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "name"              TEXT,
  "code"              TEXT,
  "handler"           TEXT,
  "cron"              TEXT,
  "params"            TEXT,
  "enabled"           TEXT,
  "status"            TEXT,
  "overlap"           TEXT,
  "timeoutMs"         REAL,
  "lastRunAt"         TEXT,
  "nextRunAt"         TEXT,
  "runCount"          REAL,
  "failCount"         REAL,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_job_deleted ON tb_job(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_job_biz ON tb_job(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_job_created ON tb_job(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_job_tenant ON tb_job(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_job_code ON tb_job("code");
CREATE INDEX IF NOT EXISTS idx_tb_job_status ON tb_job("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_job_run (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "jobId"             REAL,
  "trigger"           TEXT,
  "status"            TEXT,
  "startedAt"         TEXT,
  "finishedAt"        TEXT,
  "durationMs"        REAL,
  "result"            TEXT,
  "error"             TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_job_run_deleted ON tb_job_run(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_job_run_biz ON tb_job_run(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_job_run_created ON tb_job_run(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_job_run_tenant ON tb_job_run(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_job_run_jobid ON tb_job_run("jobId");
CREATE INDEX IF NOT EXISTS idx_tb_job_run_status ON tb_job_run("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_upload_session (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "uploadId"          TEXT,
  "name"              TEXT,
  "mimeType"          TEXT,
  "size"              REAL,
  "chunkSize"         REAL,
  "totalChunks"       REAL,
  "uploadedChunks"    TEXT,
  "storageKey"        TEXT,
  "path"              TEXT,
  "status"            TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_upload_session_deleted ON tb_upload_session(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_upload_session_biz ON tb_upload_session(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_upload_session_created ON tb_upload_session(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_upload_session_tenant ON tb_upload_session(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_upload_session_status ON tb_upload_session("status");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_request_log (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "traceId"           TEXT,
  "method"            TEXT,
  "path"              TEXT,
  "status"            REAL,
  "code"              REAL,
  "level"             TEXT,
  "durationMs"        REAL,
  "actor"             TEXT,
  "tenantId"          TEXT,
  "ip"                TEXT,
  "requestBody"       TEXT,
  "responseBody"      TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_request_log_deleted ON tb_request_log(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_request_log_biz ON tb_request_log(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_request_log_created ON tb_request_log(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_request_log_tenant ON tb_request_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_request_log_traceid ON tb_request_log("traceId");
CREATE INDEX IF NOT EXISTS idx_tb_request_log_status ON tb_request_log("status");
CREATE INDEX IF NOT EXISTS idx_tb_request_log_code ON tb_request_log("code");
CREATE INDEX IF NOT EXISTS idx_tb_request_log_level ON tb_request_log("level");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_error_log (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "traceId"           TEXT,
  "level"             TEXT,
  "code"              REAL,
  "message"           TEXT,
  "stack"             TEXT,
  "method"            TEXT,
  "path"              TEXT,
  "actor"             TEXT,
  "source"            TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_error_log_deleted ON tb_error_log(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_error_log_biz ON tb_error_log(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_error_log_created ON tb_error_log(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_error_log_tenant ON tb_error_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_error_log_traceid ON tb_error_log("traceId");
CREATE INDEX IF NOT EXISTS idx_tb_error_log_level ON tb_error_log("level");
CREATE INDEX IF NOT EXISTS idx_tb_error_log_code ON tb_error_log("code");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_trace_span (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "traceId"           TEXT,
  "spanId"            TEXT,
  "parentSpanId"      TEXT,
  "name"              TEXT,
  "kind"              TEXT,
  "startTime"         TEXT,
  "durationMs"        REAL,
  "status"            REAL,
  "level"             TEXT,
  "method"            TEXT,
  "path"              TEXT,
  "actor"             TEXT,
  "attributes"        TEXT,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_trace_span_deleted ON tb_trace_span(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_trace_span_biz ON tb_trace_span(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_trace_span_created ON tb_trace_span(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_trace_span_tenant ON tb_trace_span(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_trace_span_traceid ON tb_trace_span("traceId");
CREATE INDEX IF NOT EXISTS idx_tb_trace_span_spanid ON tb_trace_span("spanId");
CREATE INDEX IF NOT EXISTS idx_tb_trace_span_kind ON tb_trace_span("kind");
CREATE INDEX IF NOT EXISTS idx_tb_trace_span_status ON tb_trace_span("status");
CREATE INDEX IF NOT EXISTS idx_tb_trace_span_level ON tb_trace_span("level");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_slow_sql (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                REAL,
  "traceId"           TEXT,
  "spanId"            TEXT,
  "sql"               TEXT,
  "operation"         TEXT,
  "tableName"         TEXT,
  "params"            TEXT,
  "durationMs"        REAL,
  "rowCount"          REAL,
  "method"            TEXT,
  "path"              TEXT,
  "actor"             TEXT,
  "thresholdMs"       REAL,
  "updatedAt"         TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_slow_sql_deleted ON tb_slow_sql(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_slow_sql_biz ON tb_slow_sql(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_slow_sql_created ON tb_slow_sql(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_slow_sql_tenant ON tb_slow_sql(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tb_slow_sql_traceid ON tb_slow_sql("traceId");
CREATE INDEX IF NOT EXISTS idx_tb_slow_sql_spanid ON tb_slow_sql("spanId");
CREATE INDEX IF NOT EXISTS idx_tb_slow_sql_operation ON tb_slow_sql("operation");
CREATE INDEX IF NOT EXISTS idx_tb_slow_sql_tablename ON tb_slow_sql("tableName");

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_app_data (
  _pk        TEXT PRIMARY KEY,
  biz_id     TEXT UNIQUE,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "id"                TEXT,
  data       TEXT NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tb_app_data_deleted ON tb_app_data(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_app_data_biz ON tb_app_data(biz_id);
CREATE INDEX IF NOT EXISTS idx_tb_app_data_created ON tb_app_data(created_at);
CREATE INDEX IF NOT EXISTS idx_tb_app_data_tenant ON tb_app_data(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_user_dept (
  _pk        TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "user_id"   TEXT NOT NULL,
  "dept_id"  TEXT NOT NULL,
  payload    TEXT,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY ("user_id") REFERENCES tb_user(biz_id) ON DELETE NO ACTION,
  FOREIGN KEY ("dept_id") REFERENCES tb_dept(biz_id) ON DELETE NO ACTION
);
CREATE INDEX IF NOT EXISTS idx_tb_user_dept_left ON tb_user_dept("user_id");
CREATE INDEX IF NOT EXISTS idx_tb_user_dept_right ON tb_user_dept("dept_id");
CREATE INDEX IF NOT EXISTS idx_tb_user_dept_deleted ON tb_user_dept(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_user_dept_tenant ON tb_user_dept(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_user_role (
  _pk        TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "user_id"   TEXT NOT NULL,
  "role_id"  TEXT NOT NULL,
  payload    TEXT,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY ("user_id") REFERENCES tb_user(biz_id) ON DELETE NO ACTION,
  FOREIGN KEY ("role_id") REFERENCES tb_role(biz_id) ON DELETE NO ACTION
);
CREATE INDEX IF NOT EXISTS idx_tb_user_role_left ON tb_user_role("user_id");
CREATE INDEX IF NOT EXISTS idx_tb_user_role_right ON tb_user_role("role_id");
CREATE INDEX IF NOT EXISTS idx_tb_user_role_deleted ON tb_user_role(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_user_role_tenant ON tb_user_role(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_user_post (
  _pk        TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "user_id"   TEXT NOT NULL,
  "post_id"  TEXT NOT NULL,
  payload    TEXT,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY ("user_id") REFERENCES tb_user(biz_id) ON DELETE NO ACTION,
  FOREIGN KEY ("post_id") REFERENCES tb_post(biz_id) ON DELETE NO ACTION
);
CREATE INDEX IF NOT EXISTS idx_tb_user_post_left ON tb_user_post("user_id");
CREATE INDEX IF NOT EXISTS idx_tb_user_post_right ON tb_user_post("post_id");
CREATE INDEX IF NOT EXISTS idx_tb_user_post_deleted ON tb_user_post(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_user_post_tenant ON tb_user_post(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_role_menu (
  _pk        TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "role_id"   TEXT NOT NULL,
  "menu_id"  TEXT NOT NULL,
  payload    TEXT,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY ("role_id") REFERENCES tb_role(biz_id) ON DELETE NO ACTION
);
CREATE INDEX IF NOT EXISTS idx_tb_role_menu_left ON tb_role_menu("role_id");
CREATE INDEX IF NOT EXISTS idx_tb_role_menu_right ON tb_role_menu("menu_id");
CREATE INDEX IF NOT EXISTS idx_tb_role_menu_deleted ON tb_role_menu(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_role_menu_tenant ON tb_role_menu(tenant_id);

-- ---- DDL ----
CREATE TABLE IF NOT EXISTS tb_role_permission (
  _pk        TEXT PRIMARY KEY,
  tenant_id  TEXT NOT NULL DEFAULT 'default',
  "role_id"   TEXT NOT NULL,
  "permission_id"  TEXT NOT NULL,
  payload    TEXT,
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY ("role_id") REFERENCES tb_role(biz_id) ON DELETE NO ACTION,
  FOREIGN KEY ("permission_id") REFERENCES tb_permission(biz_id) ON DELETE NO ACTION
);
CREATE INDEX IF NOT EXISTS idx_tb_role_permission_left ON tb_role_permission("role_id");
CREATE INDEX IF NOT EXISTS idx_tb_role_permission_right ON tb_role_permission("permission_id");
CREATE INDEX IF NOT EXISTS idx_tb_role_permission_deleted ON tb_role_permission(deleted);
CREATE INDEX IF NOT EXISTS idx_tb_role_permission_tenant ON tb_role_permission(tenant_id);
