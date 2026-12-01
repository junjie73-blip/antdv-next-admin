/** 预览源：本地 File（聊天附件 / 文件选择）或远程 URL（已上传文件） */
export type FilePreviewSource = File | string;

/** FilePreview 属性 */
export interface FilePreviewProps {
  source: FilePreviewSource;
  /** 文件名为空时从 File.name / URL 末段推断 */
  name?: string;
}

/** FilePreview 实例方法：外层下载按钮复用同一个 Object URL 口径 */
export interface FilePreviewExpose {
  getUrl: () => string;
}

/** FilePreviewDialog 属性 */
export interface FilePreviewDialogProps {
  open: boolean;
  source: FilePreviewSource | null;
  name?: string;
}

/** FilePreviewDialog 事件 */
export interface FilePreviewDialogEmits {
  'update:open': [value: boolean];
}
