import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { StatusPill } from '../../components/StatusPill';
import { Button, Segmented, formatTime } from '../../components/ui';
import { STATUS_NEXT } from '../../config/labels';
import { valueText } from '../../domain/values';
import { openApp } from '../../store/flow';
import { go, useStore } from '../../store/store';

export function MyApplications() {
  const apps = useStore((s) => s.apps);
  const [filter, setFilter] = useState<'all' | 'open' | 'submitted'>('all');
  const list = Object.values(apps)
    .filter((a) => filter === 'all' || (a.status === 'submitted') === (filter === 'submitted'))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (!Object.keys(apps).length) return (
    <div className="page"><div className="empty">
      <h2>還沒有申請</h2><p>從示範情境開始，進行中的申請會自動保存在這裡。</p>
      <Button variant="primary" onClick={() => { useStore.setState({ activeId: null }); go('workspace'); }}>新增進駐申請</Button>
    </div></div>
  );
  return (
    <div className="page">
      <Segmented label="篩選申請" value={filter} onChange={setFilter} options={[{ value: 'all', label: '全部' }, { value: 'open', label: '進行中' }, { value: 'submitted', label: '已送出' }]} />
      {!list.length && <p className="muted">這個分類目前沒有申請。</p>}
      <ul className="app-list">
        {list.map((a) => (
          <li key={a.id}><button type="button" onClick={() => openApp(a.id)}>
            <span className="mini-slot" aria-hidden />
            <span className="app-who"><strong>{valueText(a.values.personName) || '尚未填寫姓名'}</strong><span>{valueText(a.values.vendorName) || '供應商待填'}</span></span>
            <span className="app-next"><StatusPill status={a.status} /><span>下一步：{STATUS_NEXT[a.status]}</span></span>
            <span className="app-when">{a.no}<small>{formatTime(a.updatedAt)} 更新</small></span>
            <ArrowRight size={18} aria-hidden />
          </button></li>
        ))}
      </ul>
    </div>
  );
}
