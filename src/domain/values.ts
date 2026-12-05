import type { FieldDef } from './configSchema';
import type { Attachment, FieldValue, FieldValues } from './types';

export const fieldOptions = (f: FieldDef): string[] => (f.type === 'boolean' ? ['是', '否'] : f.type === 'select' ? f.options : []);
export const isFiles = (v: FieldValue | undefined): v is Attachment[] => Array.isArray(v);

/** 轉為可比較、可顯示的文字。附件僅計入已上傳完成的檔案。 */
export function valueText(v: FieldValue | undefined): string {
  if (isFiles(v)) return v.filter((a) => a.status === 'done').map((a) => a.name).join('、');
  return (v ?? '').trim();
}
export const isFilled = (values: FieldValues, fieldId: string) => valueText(values[fieldId]) !== '';
