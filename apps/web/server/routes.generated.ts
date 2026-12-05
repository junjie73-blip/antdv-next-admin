/**
 * 路由注册清单（由 server/generate-routes.mjs 生成，勿手改）。
 * 共 187 个 handler，按各自 __route 元信息注册。
 * 注册器内部按路径 specificity 排序，保证静态路径优先于 /:id 动态段。
 */
import type { Hono } from 'hono';
import { registerAll } from './registry';

import api_ai_agent__id__delete from './api/ai/agent/[id].delete';
import api_ai_agent_list_get from './api/ai/agent/list.get';
import api_ai_agent_save_post from './api/ai/agent/save.post';
import api_ai_chat_post from './api/ai/chat.post';
import api_ai_control_plane_context__id__delete from './api/ai/control-plane/context/[id].delete';
import api_ai_control_plane_context_list_get from './api/ai/control-plane/context/list.get';
import api_ai_control_plane_context_save_post from './api/ai/control-plane/context/save.post';
import api_ai_control_plane_prompt__id__delete from './api/ai/control-plane/prompt/[id].delete';
import api_ai_control_plane_prompt_list_get from './api/ai/control-plane/prompt/list.get';
import api_ai_control_plane_prompt_save_post from './api/ai/control-plane/prompt/save.post';
import api_ai_control_plane_provider__id__delete from './api/ai/control-plane/provider/[id].delete';
import api_ai_control_plane_provider_list_get from './api/ai/control-plane/provider/list.get';
import api_ai_control_plane_provider_save_post from './api/ai/control-plane/provider/save.post';
import api_ai_control_plane_trace_list_get from './api/ai/control-plane/trace/list.get';
import api_ai_control_plane_trace_save_post from './api/ai/control-plane/trace/save.post';
import api_ai_flow__id__delete from './api/ai/flow/[id].delete';
import api_ai_flow_list_get from './api/ai/flow/list.get';
import api_ai_flow_save_post from './api/ai/flow/save.post';
import api_ai_knowledge__id__delete from './api/ai/knowledge/[id].delete';
import api_ai_knowledge_list_get from './api/ai/knowledge/list.get';
import api_ai_knowledge_save_post from './api/ai/knowledge/save.post';
import api_ai_model__id__delete from './api/ai/model/[id].delete';
import api_ai_model_list_get from './api/ai/model/list.get';
import api_ai_model_save_post from './api/ai/model/save.post';
import api_ai_overview_get from './api/ai/overview.get';
import api_ai_provider__id__delete from './api/ai/provider/[id].delete';
import api_ai_provider_list_get from './api/ai/provider/list.get';
import api_ai_provider_save_post from './api/ai/provider/save.post';
import api_approval_done_list_get from './api/approval/done/list.get';
import api_approval_group__id__delete from './api/approval/group/[id].delete';
import api_approval_group_list_get from './api/approval/group/list.get';
import api_approval_group_save_post from './api/approval/group/save.post';
import api_approval_level__id__delete from './api/approval/level/[id].delete';
import api_approval_level_list_get from './api/approval/level/list.get';
import api_approval_level_save_post from './api/approval/level/save.post';
import api_approval_mine__id__delete from './api/approval/mine/[id].delete';
import api_approval_mine__id__get from './api/approval/mine/[id].get';
import api_approval_mine_action_post from './api/approval/mine/action.post';
import api_approval_mine_extend_post from './api/approval/mine/extend.post';
import api_approval_mine_list_get from './api/approval/mine/list.get';
import api_approval_mine_resubmit_post from './api/approval/mine/resubmit.post';
import api_approval_mine_save_post from './api/approval/mine/save.post';
import api_approval_mine_withdraw_post from './api/approval/mine/withdraw.post';
import api_approval_monitor_list_get from './api/approval/monitor/list.get';
import api_approval_monitor_summary_get from './api/approval/monitor/summary.get';
import api_approval_template__id__delete from './api/approval/template/[id].delete';
import api_approval_template__id__get from './api/approval/template/[id].get';
import api_approval_template__id__put from './api/approval/template/[id].put';
import api_approval_template_index_post from './api/approval/template/index.post';
import api_approval_template_list_get from './api/approval/template/list.get';
import api_approval_template_options_get from './api/approval/template/options.get';
import api_approval_template_simulate_post from './api/approval/template/simulate.post';
import api_approval_timeout_scan_post from './api/approval/timeout/scan.post';
import api_approval_todo_list_get from './api/approval/todo/list.get';
import api_auth_login_post from './api/auth/login.post';
import api_auth_logout_post from './api/auth/logout.post';
import api_auth_user_info_get from './api/auth/user-info.get';
import api_dashboard_stats_get from './api/dashboard/stats.get';
import api_demo_task__id__delete from './api/demo/task/[id].delete';
import api_demo_task__id__get from './api/demo/task/[id].get';
import api_demo_task__id__put from './api/demo/task/[id].put';
import api_demo_task_index_post from './api/demo/task/index.post';
import api_demo_task_list_get from './api/demo/task/list.get';
import api_demo_task_options_get from './api/demo/task/options.get';
import api_enterprise_report_datasets_get from './api/enterprise/report/datasets.get';
import api_job__id__disable_post from './api/job/[id]/disable.post';
import api_job__id__enable_post from './api/job/[id]/enable.post';
import api_job__id__run_post from './api/job/[id]/run.post';
import api_job__id__runs_get from './api/job/[id]/runs.get';
import api_job__id__delete from './api/job/[id].delete';
import api_job__id__put from './api/job/[id].put';
import api_job_handlers_get from './api/job/handlers.get';
import api_job_index_get from './api/job/index.get';
import api_job_index_post from './api/job/index.post';
import api_job_metrics_get from './api/job/metrics.get';
import api_job_runs_get from './api/job/runs.get';
import api_menus_get from './api/menus.get';
import api_screen_monitor_get from './api/screen/monitor.get';
import api_security_ai_calls_list_get from './api/security/ai-calls/list.get';
import api_security_ai_policy__id__delete from './api/security/ai-policy/[id].delete';
import api_security_ai_policy_list_get from './api/security/ai-policy/list.get';
import api_security_ai_policy_save_post from './api/security/ai-policy/save.post';
import api_security_alerts__alertId__handle_post from './api/security/alerts/[alertId]/handle.post';
import api_security_alerts_list_get from './api/security/alerts/list.get';
import api_security_audit_list_get from './api/security/audit/list.get';
import api_security_audit_stats_get from './api/security/audit/stats.get';
import api_security_events_list_get from './api/security/events/list.get';
import api_security_guard_preview_post from './api/security/guard/preview.post';
import api_security_mask_policy__id__delete from './api/security/mask-policy/[id].delete';
import api_security_mask_policy_list_get from './api/security/mask-policy/list.get';
import api_security_mask_policy_save_post from './api/security/mask-policy/save.post';
import api_security_score_get from './api/security/score.get';
import api_security_stats_get from './api/security/stats.get';
import api_system_captcha_log_list_get from './api/system/captcha-log/list.get';
import api_system_client_log_list_get from './api/system/client-log/list.get';
import api_system_config_list_get from './api/system/config/list.get';
import api_system_config_reset_put from './api/system/config/reset.put';
import api_system_config_save_put from './api/system/config/save.put';
import api_system_dept__id__delete from './api/system/dept/[id].delete';
import api_system_dept__id__put from './api/system/dept/[id].put';
import api_system_dept_index_post from './api/system/dept/index.post';
import api_system_dept_list_get from './api/system/dept/list.get';
import api_system_dept_tree_get from './api/system/dept/tree.get';
import api_system_dict__id__delete from './api/system/dict/[id].delete';
import api_system_dict__id__put from './api/system/dict/[id].put';
import api_system_dict_index_post from './api/system/dict/index.post';
import api_system_dict_item__id__delete from './api/system/dict/item/[id].delete';
import api_system_dict_item__id__put from './api/system/dict/item/[id].put';
import api_system_dict_item_post from './api/system/dict/item.post';
import api_system_dict_items__typeId__get from './api/system/dict/items/[typeId].get';
import api_system_dict_list_get from './api/system/dict/list.get';
import api_system_error_log_list_get from './api/system/error-log/list.get';
import api_system_error_log_stats_get from './api/system/error-log/stats.get';
import api_system_file__id__download_get from './api/system/file/[id]/download.get';
import api_system_file__id__delete from './api/system/file/[id].delete';
import api_system_file__id__put from './api/system/file/[id].put';
import api_system_file_chunk_complete_post from './api/system/file/chunk/complete.post';
import api_system_file_chunk_init_post from './api/system/file/chunk/init.post';
import api_system_file_chunk_part_post from './api/system/file/chunk/part.post';
import api_system_file_folder_post from './api/system/file/folder.post';
import api_system_file_list_get from './api/system/file/list.get';
import api_system_file_storage_get from './api/system/file/storage.get';
import api_system_file_tree_get from './api/system/file/tree.get';
import api_system_file_upload_binary_post from './api/system/file/upload-binary.post';
import api_system_file_upload_post from './api/system/file/upload.post';
import api_system_foundation_alerts_get from './api/system/foundation/alerts.get';
import api_system_foundation_confirm_token_post from './api/system/foundation/confirm-token.post';
import api_system_foundation_dead_letters_get from './api/system/foundation/dead-letters.get';
import api_system_foundation_import_preview_post from './api/system/foundation/import-preview.post';
import api_system_foundation_import_template_get from './api/system/foundation/import-template.get';
import api_system_foundation_password_evaluate_post from './api/system/foundation/password-evaluate.post';
import api_system_foundation_quota_get from './api/system/foundation/quota.get';
import api_system_foundation_recycle_bin_restore_post from './api/system/foundation/recycle-bin-restore.post';
import api_system_foundation_recycle_bin_get from './api/system/foundation/recycle-bin.get';
import api_system_foundation_status_get from './api/system/foundation/status.get';
import api_system_log__id__delete from './api/system/log/[id].delete';
import api_system_log_list_get from './api/system/log/list.get';
import api_system_log_search_get from './api/system/log/search.get';
import api_system_login_log_list_get from './api/system/login-log/list.get';
import api_system_login_log_stats_get from './api/system/login-log/stats.get';
import api_system_monitor_snapshot_get from './api/system/monitor/snapshot.get';
import api_system_notice__id__delete from './api/system/notice/[id].delete';
import api_system_notice_list_get from './api/system/notice/list.get';
import api_system_notice_read__id__put from './api/system/notice/read/[id].put';
import api_system_notice_read_all_put from './api/system/notice/read-all.put';
import api_system_notice_save_post from './api/system/notice/save.post';
import api_system_online__tokenId__delete from './api/system/online/[tokenId].delete';
import api_system_online_list_get from './api/system/online/list.get';
import api_system_permission__id__delete from './api/system/permission/[id].delete';
import api_system_permission__id__put from './api/system/permission/[id].put';
import api_system_permission_index_get from './api/system/permission/index.get';
import api_system_permission_index_post from './api/system/permission/index.post';
import api_system_permission_tree_get from './api/system/permission/tree.get';
import api_system_post__id__delete from './api/system/post/[id].delete';
import api_system_post__id__put from './api/system/post/[id].put';
import api_system_post_index_post from './api/system/post/index.post';
import api_system_post_list_get from './api/system/post/list.get';
import api_system_post_users__postId__get from './api/system/post/users/[postId].get';
import api_system_record__module___id__get from './api/system/record/[module]/[id].get';
import api_system_request_log_list_get from './api/system/request-log/list.get';
import api_system_request_log_stats_get from './api/system/request-log/stats.get';
import api_system_role__id__permissions_get from './api/system/role/[id]/permissions.get';
import api_system_role__id__permissions_put from './api/system/role/[id]/permissions.put';
import api_system_role__id__delete from './api/system/role/[id].delete';
import api_system_role__id__put from './api/system/role/[id].put';
import api_system_role_index_post from './api/system/role/index.post';
import api_system_role_list_get from './api/system/role/list.get';
import api_system_settings__id__delete from './api/system/settings/[id].delete';
import api_system_settings__id__put from './api/system/settings/[id].put';
import api_system_settings_index_post from './api/system/settings/index.post';
import api_system_settings_list_get from './api/system/settings/list.get';
import api_system_slow_sql_index_get from './api/system/slow-sql/index.get';
import api_system_slow_sql_stats_get from './api/system/slow-sql/stats.get';
import api_system_trace__traceId__get from './api/system/trace/[traceId].get';
import api_system_trace_index_get from './api/system/trace/index.get';
import api_system_trace_stats_get from './api/system/trace/stats.get';
import api_system_user__id__roles_get from './api/system/user/[id]/roles.get';
import api_system_user__id__roles_put from './api/system/user/[id]/roles.put';
import api_system_user__id__delete from './api/system/user/[id].delete';
import api_system_user__id__get from './api/system/user/[id].get';
import api_system_user__id__put from './api/system/user/[id].put';
import api_system_user_index_post from './api/system/user/index.post';
import api_system_user_list_get from './api/system/user/list.get';
import api_system_user_options_get from './api/system/user/options.get';
import api_table_list_get from './api/table/list.get';
import api_upload__variant__post from './api/upload/[variant].post';
import api_upload_post from './api/upload.post';

export function registerRoutes(app: Hono): void {
  registerAll(app, [
  api_ai_agent__id__delete,
  api_ai_agent_list_get,
  api_ai_agent_save_post,
  api_ai_chat_post,
  api_ai_control_plane_context__id__delete,
  api_ai_control_plane_context_list_get,
  api_ai_control_plane_context_save_post,
  api_ai_control_plane_prompt__id__delete,
  api_ai_control_plane_prompt_list_get,
  api_ai_control_plane_prompt_save_post,
  api_ai_control_plane_provider__id__delete,
  api_ai_control_plane_provider_list_get,
  api_ai_control_plane_provider_save_post,
  api_ai_control_plane_trace_list_get,
  api_ai_control_plane_trace_save_post,
  api_ai_flow__id__delete,
  api_ai_flow_list_get,
  api_ai_flow_save_post,
  api_ai_knowledge__id__delete,
  api_ai_knowledge_list_get,
  api_ai_knowledge_save_post,
  api_ai_model__id__delete,
  api_ai_model_list_get,
  api_ai_model_save_post,
  api_ai_overview_get,
  api_ai_provider__id__delete,
  api_ai_provider_list_get,
  api_ai_provider_save_post,
  api_approval_done_list_get,
  api_approval_group__id__delete,
  api_approval_group_list_get,
  api_approval_group_save_post,
  api_approval_level__id__delete,
  api_approval_level_list_get,
  api_approval_level_save_post,
  api_approval_mine__id__delete,
  api_approval_mine__id__get,
  api_approval_mine_action_post,
  api_approval_mine_extend_post,
  api_approval_mine_list_get,
  api_approval_mine_resubmit_post,
  api_approval_mine_save_post,
  api_approval_mine_withdraw_post,
  api_approval_monitor_list_get,
  api_approval_monitor_summary_get,
  api_approval_template__id__delete,
  api_approval_template__id__get,
  api_approval_template__id__put,
  api_approval_template_index_post,
  api_approval_template_list_get,
  api_approval_template_options_get,
  api_approval_template_simulate_post,
  api_approval_timeout_scan_post,
  api_approval_todo_list_get,
  api_auth_login_post,
  api_auth_logout_post,
  api_auth_user_info_get,
  api_dashboard_stats_get,
  api_demo_task__id__delete,
  api_demo_task__id__get,
  api_demo_task__id__put,
  api_demo_task_index_post,
  api_demo_task_list_get,
  api_demo_task_options_get,
  api_enterprise_report_datasets_get,
  api_job__id__disable_post,
  api_job__id__enable_post,
  api_job__id__run_post,
  api_job__id__runs_get,
  api_job__id__delete,
  api_job__id__put,
  api_job_handlers_get,
  api_job_index_get,
  api_job_index_post,
  api_job_metrics_get,
  api_job_runs_get,
  api_menus_get,
  api_screen_monitor_get,
  api_security_ai_calls_list_get,
  api_security_ai_policy__id__delete,
  api_security_ai_policy_list_get,
  api_security_ai_policy_save_post,
  api_security_alerts__alertId__handle_post,
  api_security_alerts_list_get,
  api_security_audit_list_get,
  api_security_audit_stats_get,
  api_security_events_list_get,
  api_security_guard_preview_post,
  api_security_mask_policy__id__delete,
  api_security_mask_policy_list_get,
  api_security_mask_policy_save_post,
  api_security_score_get,
  api_security_stats_get,
  api_system_captcha_log_list_get,
  api_system_client_log_list_get,
  api_system_config_list_get,
  api_system_config_reset_put,
  api_system_config_save_put,
  api_system_dept__id__delete,
  api_system_dept__id__put,
  api_system_dept_index_post,
  api_system_dept_list_get,
  api_system_dept_tree_get,
  api_system_dict__id__delete,
  api_system_dict__id__put,
  api_system_dict_index_post,
  api_system_dict_item__id__delete,
  api_system_dict_item__id__put,
  api_system_dict_item_post,
  api_system_dict_items__typeId__get,
  api_system_dict_list_get,
  api_system_error_log_list_get,
  api_system_error_log_stats_get,
  api_system_file__id__download_get,
  api_system_file__id__delete,
  api_system_file__id__put,
  api_system_file_chunk_complete_post,
  api_system_file_chunk_init_post,
  api_system_file_chunk_part_post,
  api_system_file_folder_post,
  api_system_file_list_get,
  api_system_file_storage_get,
  api_system_file_tree_get,
  api_system_file_upload_binary_post,
  api_system_file_upload_post,
  api_system_foundation_alerts_get,
  api_system_foundation_confirm_token_post,
  api_system_foundation_dead_letters_get,
  api_system_foundation_import_preview_post,
  api_system_foundation_import_template_get,
  api_system_foundation_password_evaluate_post,
  api_system_foundation_quota_get,
  api_system_foundation_recycle_bin_restore_post,
  api_system_foundation_recycle_bin_get,
  api_system_foundation_status_get,
  api_system_log__id__delete,
  api_system_log_list_get,
  api_system_log_search_get,
  api_system_login_log_list_get,
  api_system_login_log_stats_get,
  api_system_monitor_snapshot_get,
  api_system_notice__id__delete,
  api_system_notice_list_get,
  api_system_notice_read__id__put,
  api_system_notice_read_all_put,
  api_system_notice_save_post,
  api_system_online__tokenId__delete,
  api_system_online_list_get,
  api_system_permission__id__delete,
  api_system_permission__id__put,
  api_system_permission_index_get,
  api_system_permission_index_post,
  api_system_permission_tree_get,
  api_system_post__id__delete,
  api_system_post__id__put,
  api_system_post_index_post,
  api_system_post_list_get,
  api_system_post_users__postId__get,
  api_system_record__module___id__get,
  api_system_request_log_list_get,
  api_system_request_log_stats_get,
  api_system_role__id__permissions_get,
  api_system_role__id__permissions_put,
  api_system_role__id__delete,
  api_system_role__id__put,
  api_system_role_index_post,
  api_system_role_list_get,
  api_system_settings__id__delete,
  api_system_settings__id__put,
  api_system_settings_index_post,
  api_system_settings_list_get,
  api_system_slow_sql_index_get,
  api_system_slow_sql_stats_get,
  api_system_trace__traceId__get,
  api_system_trace_index_get,
  api_system_trace_stats_get,
  api_system_user__id__roles_get,
  api_system_user__id__roles_put,
  api_system_user__id__delete,
  api_system_user__id__get,
  api_system_user__id__put,
  api_system_user_index_post,
  api_system_user_list_get,
  api_system_user_options_get,
  api_table_list_get,
  api_upload__variant__post,
  api_upload_post,
  ]);
}
