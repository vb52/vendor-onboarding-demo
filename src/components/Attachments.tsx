import { FileCheck2, FileText, FileX2, Trash2, Upload } from 'lucide-react';
import { useRef } from 'react';
import type { FieldDef } from '../domain/configSchema';
import type { Application } from '../domain/types';
import { isFiles, valueText } from '../domain/values';
import { isEditable } from '../domain/workflow';
import { addAttachment, removeAttachment } from '../store/flow';
import { Button } from './ui';

export function Attachments({ app, field, compact }: { app: Application; field: FieldDef; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const value = app.values[field.id];
  const files = isFiles(value) ? value : [];
  const rule = field.file;
  const editable = isEditable(app.status);
  if (!rule) return null;
  const demoName = `示範_${field.label}_${valueText(app.values.personName) || '進駐人員'}.${rule.extensions[0]}`;
  return (
    <div className="attachments">
      {files.map((f) => (
        <div key={f.id} className={`file file-${f.status}`}>
          {f.status === 'failed' ? <FileX2 size={18} /> : f.status === 'done' ? <FileCheck2 size={18} /> : <FileText size={18} />}
          <div className="file-main">
            <span className="file-name">{f.name}</span>
            <span className="file-state" role="status">{f.status === 'uploading' ? '上傳中…' : f.status === 'failed' ? f.error : `已上傳，${f.sizeKb} KB`}</span>
            {f.status === 'uploading' && <span className="file-bar" aria-hidden />}
          </div>
          {editable && <button type="button" className="icon-btn" aria-label={`移除 ${f.name}`} onClick={() => void removeAttachment(app.id, field.id, f.id)}><Trash2 size={16} /></button>}
        </div>
      ))}
      {editable && (compact ? files.length === 0 : !files.some((f) => f.status !== 'failed')) && (
        <div className="file-drop">
          <div className="file-actions">
            <Button small variant="primary" onClick={() => void addAttachment(app.id, field.id, { name: demoName, sizeKb: 248 })}>使用示範檔案</Button>
            <Button small icon={<Upload size={14} />} onClick={() => input.current?.click()}>選擇檔案</Button>
          </div>
          <span className="help">{rule.extensions.join('、').toUpperCase()}，{rule.maxSizeMb} MB 以內。展示時請用示範檔案；檔案內容不會被讀取或上傳。</span>
          <input ref={input} type="file" hidden accept={rule.extensions.map((e) => `.${e}`).join(',')} aria-label={`選擇${field.label}`}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void addAttachment(app.id, field.id, { name: f.name, sizeKb: Math.max(1, Math.round(f.size / 1024)) }); e.target.value = ''; }} />
        </div>
      )}
    </div>
  );
}
