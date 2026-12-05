import { Bell, FileText, GitBranch, ListChecks, MonitorCog, Rows3 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, Confirm, cx } from '../../components/ui';
import { type ConfigSection, checkConfig } from '../../domain/configCheck';
import { discardDraft, editingConfig, saveDraft } from '../../store/configActions';
import { published, setRole, useStore } from '../../store/store';
import { ConfluenceSection } from './ConfluenceSection';
import { FieldsSection } from './FieldsSection';
import { NotificationsSection } from './NotificationsSection';
import { RulesSection } from './RulesSection';
import { SystemsSection } from './SystemsSection';
import { VersionsSection } from './VersionsSection';

type Tab = ConfigSection | 'versions';
const TABS: { id: Tab; label: string; hint: string; icon: typeof Bell }[] = [
  { id: 'fields', label: '申請欄位', hint: '決定 Agent 要問哪些資料、哪些必填，以及附件要求。', icon: Rows3 },
  { id: 'rules', label: '條件規則', hint: '用「當……則……」決定要辦哪些項目。目前皆為示範規則，待確認後調整。', icon: ListChecks },
  { id: 'systems', label: '系統與表單', hint: '設定登入網址，以及資料要填到既有表單的哪個欄位。', icon: MonitorCog },
  { id: 'confluence', label: '文件更新', hint: '設定要更新的 Confluence 文件、欄位與時機。', icon: FileText },
  { id: 'notifications', label: '通知設定', hint: '設定通知的管道、收件人、時機與文字。', icon: Bell },
  { id: 'versions', label: '測試與版本', hint: '測試草稿、發布新版本，或回復先前的內容。', icon: GitBranch },
];

export function Maintenance() {
  const [tab, setTab] = useState<Tab>('rules');
  const [discarding, setDiscarding] = useState(false);
  const role = useStore((s) => s.role);
  const config = useStore(editingConfig);
  const version = useStore((s) => published(s).version);
  const working = useStore((s) => !!s.working);
  const draft = useStore((s) => s.draft);
  const issues = useMemo(() => checkConfig(config), [config]);
  const readOnly = role !== 'maintainer';
  const current = TABS.find((t) => t.id === tab)!;
  return (
    <div className="maint">
      <aside className="maint-side">
        <nav aria-label="設定分類"><ul>{TABS.map(({ id, label, icon: Icon }) => {
          const errors = issues.filter((i) => i.section === id && i.severity === 'error').length;
          return <li key={id}><button type="button" className={cx(tab === id && 'is-active')} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon size={16} />{label}{errors > 0 && <span className="count" title={`${errors} 項需修正`}>{errors}</span>}</button></li>;
        })}</ul></nav>
        <section className="duty" aria-label="權責說明">
          <h3>誰負責什麼</h3>
          <h4>業務維運人員</h4><p>調整欄位、條件、指引及通知範本。</p>
          <h4>技術維運人員</h4><p>處理網頁結構變更、畫面定位、登入方式及執行環境問題。</p>
        </section>
      </aside>
      <div className="maint-main">
        {readOnly && <div className="role-note"><span>目前是申請同仁角色，設定只能查看。</span><Button small onClick={() => setRole('maintainer')}>切換為流程維運人員</Button></div>}
        <div className="maint-bar">
          <p><strong>v{version} 生效中</strong><span>{working ? '有尚未儲存的修改' : draft ? '草稿已儲存，尚未發布' : '沒有待發布的修改'}</span></p>
          {!readOnly && <div className="maint-actions">
            {(working || draft) && <Button small variant="ghost" onClick={() => setDiscarding(true)}>放棄修改</Button>}
            <Button small variant={working ? 'primary' : 'secondary'} disabled={!working} onClick={saveDraft}>儲存草稿</Button>
            <Button small variant={draft && !working ? 'primary' : 'secondary'} disabled={!draft || working} onClick={() => setTab('versions')}>測試與發布</Button>
          </div>}
        </div>
        <header className="maint-head"><h2>{current.label}</h2><p>{current.hint}</p></header>
        <div>
          {tab === 'fields' && <FieldsSection config={config} issues={issues} />}
          {tab === 'rules' && <RulesSection config={config} issues={issues} />}
          {tab === 'systems' && <SystemsSection config={config} issues={issues} />}
          {tab === 'confluence' && <ConfluenceSection config={config} issues={issues} />}
          {tab === 'notifications' && <NotificationsSection config={config} issues={issues} />}
          {tab === 'versions' && <VersionsSection readOnly={readOnly} />}
        </div>
      </div>
      {discarding && <Confirm title="放棄修改？" confirmLabel="放棄修改" danger onClose={() => setDiscarding(false)} onConfirm={discardDraft}>未發布的草稿與修改都會刪除，回到目前生效的 v{version}。</Confirm>}
    </div>
  );
}
