import type { UploadService } from '../types';
import { wait } from './backend';

/** 只處理檔名與大小，不讀取也不保存檔案內容。 */
export const mockUpload: UploadService = {
  async upload(file, rule) {
    await wait(700);
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!rule.extensions.includes(ext)) return { ok: false, error: { code: 'VALIDATION', message: `僅接受 ${rule.extensions.join('、')} 格式` } };
    if (file.sizeKb > rule.maxSizeMb * 1024) return { ok: false, error: { code: 'VALIDATION', message: `檔案超過 ${rule.maxSizeMb} MB` } };
    return { ok: true, data: file };
  },
};
