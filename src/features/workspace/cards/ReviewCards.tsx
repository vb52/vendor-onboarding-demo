import { Check, CircleAlert, FileCheck2, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { BrowserFrame } from '../../../components/BrowserFrame';
import { ItemList } from '../../../components/ItemList';
import { Button, Modal, Segmented, formatTime } from '../../../components/ui';
import { itemById } from '../../../config/items';
import type { Application, Evaluation } from '../../../domain/types';
import { fieldOptions } from '../../../domain/values';
import { saveDraftEdits, submitApplication } from '../../../store/flow';
import { getApp, usePublished } from '../../../store/store';

function DraftWindow({ app, onClose }: { app: Application; onClose: () => void }) {
  const { config } = usePublished();
  const [formId, setFormId] = useState(app.drafts[0].formId);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draft = app.drafts.find((d) => d.formId === formId) ?? app.drafts[0];
  const dirty = app.drafts.some((d) => d.fields.some((f) => edits[f.fieldId] !== undefined && edits[f.fieldId] !== f.value));
  const system = config.systems.find((s) => s.name === draft.systemName) ?? config.systems[0];
  const save = async () => {
    setBusy(true);
    const err = await saveDraftEdits(app.id, edits);
    setBusy(false);
    setError(err);
    if (err) return;
    setEdits({});
    // 修改影響辦理項目時，流程會回到確認步驟
    if (getApp(app.id)?.status !== 'awaitReview') onClose();
  };
  return (
    <Modal title="檢查草稿" size="lg" onClose={onClose} bare>
      <BrowserFrame url={`${new URL(system.loginUrl).origin}/drafts/${draft.draftNo}`} system={draft.systemName} onClose={onClose}>
        <div className="portal-draft">
          <Segmented label="選擇表單" value={draft.formId} onChange={setFormId} options={app.drafts.map((d) => ({ value: d.formId, label: d.formName }))} />
          <p className="muted">草稿 {draft.draftNo}，第 {draft.revision} 次儲存，{formatTime(draft.savedAt)}</p>
          <div className="portal-grid">
            {draft.fields.map((f) => {
              const def = config.fields.find((x) => x.id === f.fieldId);
              const options = def ? fieldOptions(def) : [];
              const value = edits[f.fieldId] ?? f.value;
              const set = (v: string) => setEdits((s) => ({ ...s, [f.fieldId]: v }));
              return <label key={f.fieldId}><span>{f.target}</span>
                {options.length ? <select value={value} onChange={(e) => set(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select>
                  : <input type={def?.type === 'date' ? 'date' : 'text'} readOnly={def?.type === 'file'} value={value} onChange={(e) => set(e.target.value)} />}</label>;
            })}
          </div>
          {error && <p className="inline-error" role="alert"><CircleAlert size={16} />{error}</p>}
          <div className="card-actions">
            <Button variant="primary" disabled={!dirty} busy={busy} onClick={() => void save()}>儲存修改</Button>
            <Button onClick={onClose}>{dirty ? '不儲存並返回' : '檢查完畢，返回'}</Button>
          </div>
        </div>
      </BrowserFrame>
    </Modal>
  );
}

export function ReviewCard({ app, live }: { app: Application; live: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  // 草稿視窗開啟時，儲存修改會產生新的檢查卡；視窗留在原卡片上直到使用者關閉
  if ((!live && !open) || app.status !== 'awaitReview') return <p className="card-past"><Check size={15} /> 草稿檢查</p>;
  const submit = async () => {
    setBusy(true);
    await submitApplication(app.id);
    setBusy(false);
    setConfirming(false);
  };
  return (
    <div className="card card-strong">
      <h3>已暫存，待本人檢查</h3>
      <ul className="draft-list">{app.drafts.map((d) => <li key={d.formId}><FileCheck2 size={17} /><strong>{d.formName}</strong><span>{d.draftNo}</span></li>)}</ul>
      <div className="card-actions">
        <Button onClick={() => setOpen(true)}>開啟草稿</Button>
        <Button variant="primary" icon={<UserCheck size={17} />} onClick={() => { setChecked(false); setConfirming(true); }}>自行送出申請</Button>
      </div>
      {open && <DraftWindow app={app} onClose={() => setOpen(false)} />}
      {confirming && (
        <Modal title="確認送出申請？" size="sm" onClose={() => { if (!busy) setConfirming(false); }} footer={<>
          <Button disabled={busy} onClick={() => setConfirming(false)}>先不送出</Button>
          <Button variant="primary" disabled={!checked} busy={busy} onClick={() => void submit()}>{busy ? '送出中' : '確認送出'}</Button></>}>
          <p>將由你本人送出 {app.drafts.length} 張申請單。送出後進入既有簽核流程，這裡不能再修改。</p>
          <label className="check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />我已檢查草稿內容</label>
        </Modal>
      )}
    </div>
  );
}

export function SubmittedCard({ app, evaluation }: { app: Application; evaluation: Evaluation }) {
  const s = app.submission;
  if (!s) return null;
  return (
    <div className="card card-strong">
      <div className="card-title"><h3><Check size={19} /> 已由本人送出</h3><span className="muted">{s.by}，{formatTime(s.at)}</span></div>
      <p>申請單號 {Object.values(s.receipts).join('、')}。接下來由主管在既有系統簽核，以下事項仍需人員辦理。</p>
      <ItemList app={app} evaluation={{ ...evaluation, items: evaluation.items.filter((i) => i.need === 'needed' && itemById(i.itemId)?.mode === 'manual') }} />
    </div>
  );
}
