import { ArrowRight, Check, CircleAlert, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrowserFrame } from '../../../components/BrowserFrame';
import { Button, Modal, Tag, cx } from '../../../components/ui';
import { EVENT_LABEL } from '../../../config/labels';
import type { Application } from '../../../domain/types';
import { services } from '../../../services';
import type { RosterPage } from '../../../services/types';
import { confirmDocUpdate, skipDocUpdate } from '../../../store/flow';
import { usePublished } from '../../../store/store';

function RosterWindow({ app, onClose }: { app: Application; onClose: () => void }) {
  const { confluence } = usePublished().config;
  const [page, setPage] = useState<RosterPage | null>(null);
  useEffect(() => { void services.document.getPage().then(setPage); }, []);
  const columns = confluence.mappings.map((m) => m.column);
  return (
    <Modal title={confluence.pageTitle} size="lg" onClose={onClose} bare>
      <BrowserFrame url={confluence.pageUrl} system={`Confluence（模擬）／${confluence.space}`} onClose={onClose}>
        <div className="wiki">
          <h3>{confluence.pageTitle}</h3><p className="muted">頁面版本 {page?.version ?? '…'}</p>
          <div className="scroll-x"><table><thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{page?.rows.map((r) => <tr key={r.key} className={cx(r.applicationId === app.id && 'is-new')}>{columns.map((c) => <td key={c}>{r.cells[c] ?? '—'}</td>)}</tr>)}</tbody></table></div>
          {page?.rows.filter((r) => r.applicationId === app.id && r.note).map((r) => <p key={r.key} className="wiki-note">{r.note}</p>)}
        </div>
      </BrowserFrame>
    </Modal>
  );
}

export function DocCard({ app, runId }: { app: Application; runId: string }) {
  const [open, setOpen] = useState(false);
  const run = app.docRuns.find((r) => r.id === runId);
  if (!run) return null;
  if (run.phase === 'superseded') return <p className="card-past"><FileText size={15} /> 這份文件預覽已由較新的內容取代</p>;
  if (run.phase === 'skipped') return <p className="card-past"><FileText size={15} /> 已略過這次文件更新</p>;
  const { preview } = run;
  const active = run.phase === 'pending' || run.phase === 'updating' || run.phase === 'failed';
  return (
    <div className="card">
      <div className="card-title"><h3><FileText size={18} /> {run.pageTitle}</h3><Tag tone={preview.isNew ? 'navy' : 'blue'}>{preview.isNew ? '新增一列' : `更新 ${preview.changes.filter((c) => c.changed).length} 欄`}</Tag></div>
      <dl className="diff">
        {preview.changes.map((c) => (
          <div key={c.column} className={cx(c.changed && 'is-changed')}><dt>{c.column}</dt>
            <dd>{c.changed ? <>{c.before && <><del>{c.before}</del><ArrowRight size={14} aria-label="改為" /></>}<ins>{c.after}</ins></> : <><span>{c.after}</span><small>沒有變更</small></>}</dd></div>
        ))}
      </dl>
      <p className="doc-note">{preview.summary}</p>
      {run.error && <p className="inline-error" role="alert"><CircleAlert size={16} />{run.error}</p>}
      {active ? <div className="card-actions">
        <Button variant="primary" busy={run.phase === 'updating'} onClick={() => void confirmDocUpdate(app.id, run.id)}>{run.phase === 'updating' ? '更新中' : '確認更新文件'}</Button>
        <Button variant="ghost" disabled={run.phase === 'updating'} onClick={() => void skipDocUpdate(app.id, run.id)}>這次略過</Button>
        <span className="muted">觸發：{EVENT_LABEL[run.event]}</span>
      </div> : run.result && <div className="card-actions">
        <span className="inline-ok"><Check size={16} />已更新，頁面版本 {run.result.pageVersion}</span>
        <button type="button" className="link-btn" onClick={() => setOpen(true)}>開啟文件（模擬）</button>
      </div>}
      {open && <RosterWindow app={app} onClose={() => setOpen(false)} />}
    </div>
  );
}
