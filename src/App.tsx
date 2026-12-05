import { ClipboardList, History, MessageSquarePlus, PanelRight, Settings2, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Confirm, Segmented, cx } from './components/ui';
import { FAULT_LABEL } from './config/labels';
import { PEOPLE } from './config/people';
import type { FaultType, PageId } from './domain/types';
import { MyApplications } from './features/applications/MyApplications';
import { AuditLog } from './features/audit/AuditLog';
import { Maintenance } from './features/maintenance/Maintenance';
import { Workspace } from './features/workspace/Workspace';
import { armFault, clearDemoData, resetScenario, resume } from './store/flow';
import { go, setRole, useStore } from './store/store';

const NAV: { id: PageId; label: string; icon: typeof History }[] = [
  { id: 'workspace', label: '新增進駐申請', icon: MessageSquarePlus },
  { id: 'applications', label: '我的申請', icon: ClipboardList },
  { id: 'maintenance', label: '維運設定', icon: Settings2 },
  { id: 'audit', label: '操作紀錄', icon: History },
];
const TITLE: Record<PageId, string> = { workspace: '申請工作台', applications: '我的申請', maintenance: '維運設定', audit: '操作紀錄' };

function DemoControls() {
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState<'reset' | 'clear' | null>(null);
  const fault = useStore((s) => s.fault);
  const activeId = useStore((s) => (s.activeId && s.apps[s.activeId] ? s.activeId : null));
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest('.demo-controls')) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <div className="demo-controls">
      <Button small icon={<SlidersHorizontal size={15} />} aria-expanded={open} onClick={() => setOpen(!open)}>
        展示控制{fault !== 'none' && <span className="armed">{FAULT_LABEL[fault]}</span>}
      </Button>
      {open && (
        <div className="popover">
          <h3>下一次執行時發生</h3>
          <p className="help">例外只會發生一次，之後重試即可成功。</p>
          <div className="radio-list">
            {(Object.keys(FAULT_LABEL) as FaultType[]).map((f) => (
              <label key={f}><input type="radio" name="fault" checked={fault === f} onChange={() => armFault(f)} />{FAULT_LABEL[f]}</label>
            ))}
          </div>
          <hr />
          <Button small disabled={!activeId} onClick={() => { setOpen(false); setAsk('reset'); }}>重設示範情境</Button>
          <Button small variant="ghost" onClick={() => { setOpen(false); setAsk('clear'); }}>清除展示資料</Button>
        </div>
      )}
      {ask === 'reset' && activeId && (
        <Confirm title="重設這個示範情境？" confirmLabel="重設" onClose={() => setAsk(null)} onConfirm={() => resetScenario(activeId)}>
          目前這件申請會回到剛載入的樣子，它的草稿、通知與文件資料列也會還原。維運設定與其他申請不受影響。
        </Confirm>
      )}
      {ask === 'clear' && (
        <Confirm title="清除全部展示資料？" confirmLabel="清除" danger onClose={() => setAsk(null)} onConfirm={clearDemoData}>
          所有申請、操作紀錄與設定版本都會刪除，維運設定回到 v1。這個動作無法復原。
        </Confirm>
      )}
    </div>
  );
}

export function App() {
  const page = useStore((s) => s.page);
  const role = useStore((s) => s.role);
  const toasts = useStore((s) => s.toasts);
  const hasActive = useStore((s) => !!s.activeId && !!s.apps[s.activeId]);
  const summaryOpen = useStore((s) => s.summaryOpen);

  // 重新開啟頁面時，接續上次停下的步驟
  useEffect(() => { const { activeId } = useStore.getState(); if (activeId) void resume(activeId); }, []);

  const openNav = (id: PageId) => {
    if (id === 'workspace') useStore.setState({ activeId: null });
    go(id);
  };
  return (
    <div className="shell">
      <nav className="side" aria-label="主要導覽">
        <div className="brand"><span className="brand-mark" aria-hidden /><span>進駐申請輔助<small>供應商管理</small></span></div>
        <ul>
          {NAV.map(({ id, label, icon: Icon }) => (
            <li key={id}><button type="button" className={cx(page === id && 'is-active')} aria-current={page === id ? 'page' : undefined} onClick={() => openNav(id)}><Icon size={18} /><span>{label}</span></button></li>
          ))}
        </ul>
        <div className="side-user"><span className="avatar" aria-hidden>{PEOPLE[role].name[0]}</span><span>{PEOPLE[role].name}<small>{PEOPLE[role].department}</small></span></div>
      </nav>
      <div className="main">
        <header className="top">
          <h1>{TITLE[page]}</h1>
          <span className="env" title="系統、文件與通知皆為模擬執行，不會連線至正式服務"><i aria-hidden />展示環境<span>執行結果皆為模擬</span></span>
          <div className="top-right">
            <div className="role"><span>角色展示</span>
              <Segmented label="切換展示角色" value={role} onChange={setRole} options={[{ value: 'applicant', label: '申請同仁' }, { value: 'maintainer', label: '流程維運人員' }]} />
            </div>
            <DemoControls />
            {page === 'workspace' && hasActive && (
              <button type="button" className="icon-btn" aria-label={summaryOpen ? '收合申請摘要' : '展開申請摘要'} aria-expanded={summaryOpen} onClick={() => useStore.setState({ summaryOpen: !summaryOpen })}><PanelRight size={19} /></button>
            )}
          </div>
        </header>
        <main className="content">
          {page === 'workspace' && <Workspace />}
          {page === 'applications' && <MyApplications />}
          {page === 'maintenance' && <Maintenance />}
          {page === 'audit' && <AuditLog />}
        </main>
      </div>
      <div className="toasts" role="status">{toasts.map((t) => <div key={t.id} className={`toast toast-${t.tone}`}>{t.text}</div>)}</div>
    </div>
  );
}
