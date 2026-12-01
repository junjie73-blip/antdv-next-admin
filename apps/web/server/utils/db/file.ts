/**
 * 文件管理内存库（基于 SQLite 的真实数据层）
 */

import { EXTENSION_MAP } from '../../constants/business';

import { USER_DB } from './user';

import { defineCollection, nextBizId } from './sqlite';

export type FileType =
  | 'archive'
  | 'audio'
  | 'document'
  | 'folder'
  | 'image'
  | 'other'
  | 'video';

export interface FileRecord {
  createdAt: string;
  extension: string;
  id: number;
  isFolder: boolean;
  mimeType: string;
  name: string;
  parentId: null | number;
  path: string;
  size: number;
  sizeDisplay: string;
  type: FileType;
  updatedAt: string;
  uploader: string;
  uploaderId: number;
}

/** 默认上传人：从 SQLite 的 tb_user 派生（管理员优先，退化取首个用户） */
export function getDefaultUploader(): { id: number; name: string } {
  const users = [...USER_DB].filter((user) => user.status !== 0);
  const admin =
    users.find((user) => user.roles?.includes('超级管理员') || user.username === 'admin') ??
    users[0];
  return { id: admin?.id ?? 0, name: admin?.nickname ?? '' };
}
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const k = 1024;
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / k ** i).toFixed(1)} ${units[i]}`;
}

export function getFileTypeFromExt(ext: string): {
  type: FileType;
  mimeType: string;
} {
  return (
    EXTENSION_MAP[ext.toLowerCase()] || {
      type: 'other',
      mimeType: 'application/octet-stream',
    }
  );
}

export const FILE_DB: FileRecord[] = defineCollection<FileRecord>({
  table: 'tb_file',
});
/** 新文件/文件夹自增 id（取库内 max+1，重启不撞号） */
export function nextFileId(): number {
  return nextBizId('tb_file');
}
