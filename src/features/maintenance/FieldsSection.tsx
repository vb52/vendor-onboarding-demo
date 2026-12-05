import { ArrowDown, ArrowUp, Lock, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Labeled, Switch, Tag } from '../../components/ui';
import { CORE_FIELD_IDS } from '../../config/defaultConfig';
import { FIELD_TYPE_LABEL, GROUP_LABEL } from '../../config/labels';
import type { FieldDef, FieldGroup, FieldType } from '../../domain/configSchema';
import { editConfig } from '../../store/configActions';
import { published, useStore } from '../../store/store';
import { Fold, IssueList, type SectionProps, moveItem, useReadOnly } from './shared';

export function FieldsSection({ config, issues }: SectionProps) {
  const readOnly = useReadOnly();
  const [open, setOpen] = useState<number | null>(null);
  const publishedIds = useStore((s) => published(s).config.fields).map((f) => f.id);
  const edit = (i: number, fn: (f: FieldDef) => void) => editConfig((c) => fn(c.fields[i]));
  const mine = issues.filter((i) => i.section === 'fields');

  const addField = (group: FieldGroup) => {
    let n = 1;
    while (config.fields.some((f) => f.id === `customField${n}`)) n++;
    const lastOfGroup = config.fields.findLastIndex((f) => f.group === group);
    const at = lastOfGroup < 0 ? config.fields.length : lastOfGroup + 1;
    const isFile = group === 'files';
    editConfig((c) => c.fields.splice(at, 0, { id: `customField${n}`, label: '新欄位', type: isFile ? 'file' : 'text', group, visibility: 'always', required: false, help: '', options: [], ...(isFile && { file: { extensions: ['pdf'], maxSizeMb: 10 } }) }));
    setOpen(at);
  };

  return (
    <div className="stack">
      <IssueList issues={mine.filter((i) => !config.fields.some((f) => f.id === i.refId))} />
      {(Object.keys(GROUP_LABEL) as FieldGroup[]).map((g) => {
        const rows = config.fields.map((f, i) => ({ f, i })).filter((x) => x.f.group === g);
        return (
          <section key={g} className="field-group">
            <div className="group-head"><h3>{GROUP_LABEL[g]}</h3><Button small variant="ghost" icon={<Plus size={15} />} disabled={readOnly} onClick={() => addField(g)}>新增欄位</Button></div>
            {rows.map(({ f, i }, n) => {
              const core = CORE_FIELD_IDS.includes(f.id) && publishedIds.includes(f.id);
              const move = (d: -1 | 1) => { const to = rows[n + d].i; editConfig((c) => moveItem(c.fields, i, to)); setOpen(open === i ? to : null); };
              return (
                <Fold key={i} open={open === i} onToggle={() => setOpen(open === i ? null : i)} issues={mine.filter((x) => x.refId === f.id)} title={f.label || '未命名'}
                  meta={<><code>{f.id}</code><Tag>{FIELD_TYPE_LABEL[f.type]}</Tag>{f.required && <Tag tone="navy">必填</Tag>}{f.visibility === 'byRule' && <Tag tone="outline">依規則顯示</Tag>}</>}
                  actions={<>
                    <button type="button" className="icon-btn" aria-label={`上移${f.label}`} disabled={n === 0} onClick={() => move(-1)}><ArrowUp size={16} /></button>
                    <button type="button" className="icon-btn" aria-label={`下移${f.label}`} disabled={n === rows.length - 1} onClick={() => move(1)}><ArrowDown size={16} /></button>
                  </>}>
                  <div className="form-grid">
                    <Labeled label="顯示名稱"><input value={f.label} onChange={(e) => edit(i, (x) => { x.label = e.target.value; })} /></Labeled>
                    <Labeled label="欄位代碼" help={publishedIds.includes(f.id) ? '已發布的代碼不能更改，避免規則與映射失效' : '英文字母開頭，僅能包含英數字與底線'}>
                      <input className="mono" value={f.id} readOnly={publishedIds.includes(f.id)} onChange={(e) => edit(i, (x) => { x.id = e.target.value.trim(); })} />
                    </Labeled>
                    <Labeled label="欄位類型" help={core ? '流程必要欄位，類型固定' : undefined}>
                      <select value={f.type} disabled={core} onChange={(e) => edit(i, (x) => {
                        x.type = e.target.value as FieldType;
                        if (x.type === 'file') x.file ??= { extensions: ['pdf'], maxSizeMb: 10 }; else delete x.file;
                        if (x.type === 'select' && !x.options.length) x.options = ['選項一', '選項二'];
                      })}>{Object.entries(FIELD_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    </Labeled>
                    <Labeled label="顯示時機"><select value={f.visibility} disabled={core} onChange={(e) => edit(i, (x) => { x.visibility = e.target.value as FieldDef['visibility']; })}><option value="always">一律顯示</option><option value="byRule">規則要求時才顯示</option></select></Labeled>
                    <Labeled label="說明文字" wide><input value={f.help} placeholder="顯示在欄位下方的填寫指引" onChange={(e) => edit(i, (x) => { x.help = e.target.value; })} /></Labeled>
                    {f.type === 'select' && <Labeled label="選項" help="每行一個選項。改名後，請一併確認使用它的規則。" wide><textarea rows={Math.max(3, f.options.length)} value={f.options.join('\n')} onChange={(e) => edit(i, (x) => { x.options = e.target.value.split('\n'); })} onBlur={() => { if (f.options.some((o) => o !== o.trim() || !o)) edit(i, (x) => { x.options = x.options.map((o) => o.trim()).filter(Boolean); }); }} /></Labeled>}
                    {f.file && <>
                      <Labeled label="可接受的格式" help="以逗號分隔，例如 pdf, docx"><input key={f.id} defaultValue={f.file.extensions.join(', ')} onBlur={(e) => { const list = e.target.value.split(/[,，、\s]+/).map((x) => x.trim().replace(/^\./, '').toLowerCase()).filter(Boolean); if (list.join() !== f.file!.extensions.join()) edit(i, (x) => { x.file!.extensions = list; }); }} /></Labeled>
                      <Labeled label="大小上限（MB）"><input type="number" min={1} max={100} value={f.file.maxSizeMb} onChange={(e) => edit(i, (x) => { x.file!.maxSizeMb = Math.max(1, Number(e.target.value) || 1); })} /></Labeled>
                    </>}
                  </div>
                  <div className="fold-foot">
                    <Switch label="必填" checked={f.required} onChange={(v) => edit(i, (x) => { x.required = v; })} />
                    {core ? <span className="muted inline"><Lock size={14} />流程必要欄位，不能刪除</span>
                      : <Button small variant="ghost" icon={<Trash2 size={15} />} onClick={() => { editConfig((c) => c.fields.splice(i, 1)); setOpen(null); }}>刪除欄位</Button>}
                  </div>
                </Fold>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
