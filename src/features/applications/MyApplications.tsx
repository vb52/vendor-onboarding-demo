import { ArrowRight, Ban } from 'lucide-react';
import { useState } from 'react';
import { StatusPill } from '../../components/StatusPill';
import { Button, Modal, Segmented, formatTime } from '../../components/ui';
import { STATUS_NEXT } from '../../config/labels';
import type { Application } from '../../domain/types';
import { valueText } from '../../domain/values';
import { canCancel } from '../../domain/workflow';
import { cancelApplication, openApp } from '../../store/flow';
import { go, useStore } from '../../store/store';

type Filter = 'all' | 'open' | 'submitted' | 'cancelled';
const matches = (a: Application, f: Filter) =>
  f === 'all' || (f === 'open' ? a.status !== 'submitted' && a.status !== 'cancelled' : a.status === f);

function CancelDialog({ app, onClose }: { app: Application; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submitted = app.status === 'submitted';
  const receipts = Object.values(app.submission?.receipts ?? {});
  const manager = valueText(app.values.manager) || '主管';
  const confirm = async () => {
    setBusy(true);
    const ok = await cancelApplication(app.id, reason);
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal title="取消這件申請？" size="sm" onClose={() => { if (!busy) onClose(); }} footer={<>
      <Button disabled={busy} onClick={onClose}>不取消</Button>
      <Button variant="danger" busy={busy} onClick={() => void confirm()}>{busy ? '取消中' : '確認取消申請'}</Button></>}>
      <p><strong>{valueText(app.values.personName) || '尚未填寫姓名'}</strong>（{app.no}）</p>
      <p>{submitted
        ? `已送出的 ${receipts.length} 張申請單（${receipts.join('、')}）會向申請系統撤回，並通知${manager}不需再簽核。`
        : app.drafts.length ? `已暫存的 ${app.drafts.length} 份草稿會作廢，不會送出。` : '這件申請尚未建立草稿，取消後不能再繼續辦理。'}</p>
      <p className="muted">取消後紀錄會保留，可在「已取消」查看，但不能再修改或送出。</p>
      <label className="labeled"><span className="labeled-name">取消原因（選填）</span>
        <textarea rows={2} value={reason} placeholder="例如：廠商延後進駐" onChange={(e) => setReason(e.target.value)} /></label>
    </Modal>
  );
}

export function MyApplications() {
  const apps = useStore((s) => s.apps);
  const [filter, setFilter] = useState<Filter>('all');
  const [cancelId, setCancelId] = useState<string | null>(null);
  const list = Object.values(apps)
    .filter((a) => matches(a, filter))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const cancelling = cancelId ? apps[cancelId] : undefined;
  if (!Object.keys(apps).length) return (
    <div className="page"><div className="empty">
      <h2>還沒有申請</h2><p>從示範情境開始，進行中的申請會自動保存在這裡。</p>
      <Button variant="primary" onClick={() => { useStore.setState({ activeId: null }); go('workspace'); }}>新增進駐申請</Button>
    </div></div>
  );
  return (
    <div className="page">
      <Segmented label="篩選申請" value={filter} onChange={setFilter} options={[{ value: 'all', label: '全部' }, { value: 'open', label: '進行中' }, { value: 'submitted', label: '已送出' }, { value: 'cancelled', label: '已取消' }]} />
      {!list.length && <p className="muted">這個分類目前沒有申請。</p>}
      <ul className="app-list">
        {list.map((a) => (
          <li key={a.id} className={a.status === 'cancelled' ? 'is-cancelled' : undefined}>
            <button type="button" className="app-open" onClick={() => openApp(a.id)}>
              <span className="mini-slot" aria-hidden />
              <span className="app-who"><strong>{valueText(a.values.personName) || '尚未填寫姓名'}</strong><span>{valueText(a.values.vendorName) || '供應商待填'}</span></span>
              <span className="app-next"><StatusPill status={a.status} /><span>{a.status === 'cancelled' ? `${formatTime(a.cancellation?.at ?? a.updatedAt)} 取消${a.cancellation?.reason ? `：${a.cancellation.reason}` : ''}` : `下一步：${STATUS_NEXT[a.status]}`}</span></span>
              <span className="app-when">{a.no}<small>{formatTime(a.updatedAt)} 更新</small></span>
              <ArrowRight size={18} aria-hidden />
            </button>
            {a.status !== 'cancelled' && (
              <Button small variant="ghost" className="app-cancel" icon={<Ban size={15} />} disabled={!canCancel(a.status)}
                title={canCancel(a.status) ? undefined : '代填進行中，完成後才能取消'} aria-label={`取消申請 ${a.no}`} onClick={() => setCancelId(a.id)}>取消申請</Button>
            )}
          </li>
        ))}
      </ul>
      {cancelling && <CancelDialog app={cancelling} onClose={() => setCancelId(null)} />}
    </div>
  );
}
