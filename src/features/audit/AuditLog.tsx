import { useState } from 'react';
import { Segmented, formatTime } from '../../components/ui';
import { PEOPLE } from '../../config/people';
import { useStore } from '../../store/store';

const RESULT = { success: '成功', failed: '失敗', info: '紀錄' } as const;

export function AuditLog() {
  const logs = useStore((s) => s.logs);
  const [filter, setFilter] = useState<'all' | 'failed' | 'applicant' | 'maintainer'>('all');
  const list = logs.filter((l) => filter === 'all' || (filter === 'failed' ? l.result === 'failed' : l.role === filter));
  return (
    <div className="page">
      <Segmented label="篩選紀錄" value={filter} onChange={setFilter} options={[{ value: 'all', label: '全部' }, { value: 'failed', label: '只看失敗' }, { value: 'applicant', label: '申請同仁' }, { value: 'maintainer', label: '流程維運人員' }]} />
      {!list.length && <div className="empty"><h2>{logs.length ? '沒有符合的紀錄' : '還沒有操作紀錄'}</h2><p>申請與維運的每個動作，都會記下時間、操作者與結果。</p></div>}
      <ol className="audit">
        {list.map((l) => (
          <li key={l.id} className={`audit-${l.result}`}>
            <time dateTime={l.ts}>{formatTime(l.ts, true)}</time>
            <div><p className="audit-title"><strong>{l.action}</strong><span className="audit-result">{RESULT[l.result]}</span></p>
              <p>{l.detail}</p>
              {l.error && <p className="audit-error">原因：{l.error}</p>}
              <p className="audit-by">{l.actor}，{l.actor === PEOPLE[l.role].name ? PEOPLE[l.role].title : `由${PEOPLE[l.role].title}的操作觸發`}{l.applicationNo && `，${l.applicationNo}`}</p></div>
          </li>
        ))}
      </ol>
    </div>
  );
}
