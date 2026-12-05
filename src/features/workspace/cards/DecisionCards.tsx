import { Check, LifeBuoy } from 'lucide-react';
import { ItemList } from '../../../components/ItemList';
import { Button } from '../../../components/ui';
import { itemById } from '../../../config/items';
import type { Application, Evaluation } from '../../../domain/types';
import { valueText } from '../../../domain/values';
import { confirmSummary, grantConsent, requestConsent, returnFromManual } from '../../../store/flow';
import { usePublished, useStore } from '../../../store/store';

export const ItemsCard = ({ app, evaluation, latest }: { app: Application; evaluation: Evaluation; latest: boolean }) => !latest ? <p className="card-past"><Check size={15} /> 先前的判斷結果</p> : (
  <div className="card"><div className="card-title"><h3>辦理項目</h3><span className="rule-chip">示範規則</span></div><ItemList app={app} evaluation={evaluation} compact /></div>
);

/** 已合併顯示在摘要前幾列的欄位，其餘欄位（含自訂欄位）逐列列出 */
const MERGED = ['vendorName', 'vendorCode', 'personName', 'startDate', 'endDate', 'desk', 'applicantName', 'applicantId', 'manager', 'personEmail', 'personPhone', 'managerEmail', 'department'];

export function ConfirmCard({ app, evaluation, live }: { app: Application; evaluation: Evaluation; live: boolean }) {
  const { config } = usePublished();
  if (!live || app.status !== 'readyConfirm') return <p className="card-past"><Check size={15} /> 申請摘要</p>;
  const v = (id: string) => valueText(app.values[id]);
  const shown = config.fields.filter((f) => evaluation.visibleFieldIds.includes(f.id) && v(f.id));
  const rows: [string, string][] = [
    ['進駐人員', `${v('personName')}，${v('vendorName')}（${v('vendorCode')}）`],
    ['聯絡方式', [v('personEmail'), v('personPhone')].filter(Boolean).join('，')],
    ['期間與桌次', `${v('startDate')} 至 ${v('endDate')}，${v('desk')}`],
    ...shown.filter((f) => f.type !== 'file' && !MERGED.includes(f.id)).map((f): [string, string] => [f.label, v(f.id)]),
    ['申請人', `${v('applicantName')}（${v('applicantId')}），${v('department')}`],
    ['核准主管', `${v('manager')}，${v('managerEmail')}`],
    ['附件', shown.filter((f) => f.type === 'file').map((f) => v(f.id)).join('、') || '無'],
  ];
  return (
    <div className="card">
      <h3>申請摘要</h3>
      <dl className="facts">{rows.map(([k, t]) => <div key={k}><dt>{k}</dt><dd>{t}</dd></div>)}</dl>
      <div className="card-actions">
        <Button variant="primary" onClick={() => void confirmSummary(app.id)}>資料無誤，繼續</Button>
        <Button variant="ghost" onClick={() => { useStore.setState({ summaryOpen: true }); setTimeout(() => document.getElementById('sum-vendorName')?.focus(), 60); }}>修改資料</Button>
      </div>
    </div>
  );
}

export function ConsentCard({ app, evaluation, live }: { app: Application; evaluation: Evaluation; live: boolean }) {
  const manager = valueText(app.values.manager);
  if (!live || app.status !== 'preApproval') return <p className="card-past"><Check size={15} /> 申請前主管同意</p>;
  const asked = app.consent === 'requested';
  return (
    <div className="card">
      <div className="card-title"><h3>待辦：取得{manager}同意</h3><span className="rule-chip">示範規則</span></div>
      <p>{evaluation.consentReason}</p>
      <ol className="mini-steps">
        <li className={asked ? 'is-done' : 'is-now'}>通知主管</li>
        <li className={asked ? 'is-now' : ''}>主管回覆同意</li>
        <li>開啟申請系統</li>
      </ol>
      <div className="card-actions">
        {asked ? <><Button variant="primary" onClick={() => void grantConsent(app.id)}>模擬主管同意</Button><span className="muted">已通知，等候回覆</span></>
          : <Button variant="primary" onClick={() => void requestConsent(app.id)}>通知主管</Button>}
      </div>
    </div>
  );
}

export function ManualCard({ app, live }: { app: Application; live: boolean }) {
  if (!live || app.status !== 'manual') return <p className="card-past"><Check size={15} /> 人工處理單 {app.manualTicket}</p>;
  const saved = app.fill?.forms.filter((f) => f.state === 'saved') ?? [];
  const reason = app.loginError?.message ?? app.fill?.error?.message ?? '申請人主動轉人工處理';
  return (
    <div className="card">
      <div className="card-title"><h3><LifeBuoy size={18} /> 人工處理單 {app.manualTicket}</h3></div>
      <dl className="facts">
        <div><dt>處理窗口</dt><dd>技術維運人員（示範）</dd></div>
        <div><dt>原因</dt><dd>{reason}</dd></div>
        <div><dt>已存草稿</dt><dd>{saved.length ? saved.map((f) => `${itemById(f.itemId)?.name} ${f.draftNo}`).join('、') : '尚無草稿'}</dd></div>
      </dl>
      <div className="card-actions"><Button variant="primary" onClick={() => void returnFromManual(app.id)}>問題已排除，改回自動代填</Button></div>
    </div>
  );
}
