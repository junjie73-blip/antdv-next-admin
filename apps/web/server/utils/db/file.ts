/**
 * 文件管理内存库（基于 SQLite 的真实数据层）
 */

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

export const UPLOADERS = [
  { id: 1, name: '超级管理员' },
  { id: 2, name: '张三' },
  { id: 3, name: '李四' },
  { id: 6, name: '孙七' },
  { id: 9, name: '郑十' },
  { id: 12, name: '黄三' },
];
const EXTENSION_MAP: Record<string, { type: FileType; mimeType: string }> = {
  jpg: { type: 'image', mimeType: 'image/jpeg' },
  jpeg: { type: 'image', mimeType: 'image/jpeg' },
  png: { type: 'image', mimeType: 'image/png' },
  gif: { type: 'image', mimeType: 'image/gif' },
  svg: { type: 'image', mimeType: 'image/svg+xml' },
  webp: { type: 'image', mimeType: 'image/webp' },
  doc: { type: 'document', mimeType: 'application/msword' },
  docx: {
    type: 'document',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  pdf: { type: 'document', mimeType: 'application/pdf' },
  xls: { type: 'document', mimeType: 'application/vnd.ms-excel' },
  xlsx: {
    type: 'document',
    mimeType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  ppt: { type: 'document', mimeType: 'application/vnd.ms-powerpoint' },
  pptx: {
    type: 'document',
    mimeType:
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  txt: { type: 'document', mimeType: 'text/plain' },
  md: { type: 'document', mimeType: 'text/markdown' },
  mp4: { type: 'video', mimeType: 'video/mp4' },
  avi: { type: 'video', mimeType: 'video/x-msvideo' },
  mov: { type: 'video', mimeType: 'video/quicktime' },
  mkv: { type: 'video', mimeType: 'video/x-matroska' },
  mp3: { type: 'audio', mimeType: 'audio/mpeg' },
  wav: { type: 'audio', mimeType: 'audio/wav' },
  flac: { type: 'audio', mimeType: 'audio/flac' },
  zip: { type: 'archive', mimeType: 'application/zip' },
  rar: { type: 'archive', mimeType: 'application/x-rar-compressed' },
  '7z': { type: 'archive', mimeType: 'application/x-7z-compressed' },
  tar: { type: 'archive', mimeType: 'application/x-tar' },
  gz: { type: 'archive', mimeType: 'application/gzip' },
};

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
