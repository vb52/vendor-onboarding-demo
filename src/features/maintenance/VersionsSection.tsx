import { Check, Download, FileUp, RotateCcw } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button, Confirm, Tag, cx, formatTime } from '../../components/ui';
import { describeConfigChanges } from '../../domain/compare';
import { editingConfig, exportConfig, importConfig, isPublishable, publishDraft, rollbackTo, runPublishTest } from '../../store/configActions';
import { published, useStore } from '../../store/store';
import { IssueList } from './shared';

export function VersionsSection({ readOnly }: { readOnly: boolean }) {
  const versions = useStore((s) => s.versions);
  const draft = useStore((s) => s.draft);
  const working = useStore((s) => s.working);
  const test = useStore((s) => s.publishTest);
  const ready = useStore(isPublishable);
  const config = useStore(editingConfig);
  const current = useStore((s) => published(s));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [target, setTarget] = useState<number | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const changes = draft ? describeConfigChanges(current.config, draft.config) : [];
  const failed = test?.issues.some((i) => i.severity === 'error');
  const previous = versions[versions.length - 2];

  return (
    <div className="stack stack-lg">
      <section className="panel publish" aria-label="發布草稿">
        <ol className="publish-steps">
          <li className={cx(draft && !working ? 'is-done' : 'is-now')}><h3>儲存草稿</h3>
            {working ? <p>有尚未儲存的修改，請先在上方儲存草稿。</p> : draft ? <><p>{draft.author}，{formatTime(draft.savedAt)}</p><ul>{changes.length ? changes.map((c) => <li key={c}>{c}</li>) : <li>內容與目前版本相同</li>}</ul></> : <p>目前沒有草稿。先到其他分類修改設定。</p>}</li>
          <li className={cx(ready ? 'is-done' : draft && !working && 'is-now')}><h3>預覽與測試</h3>
            <p>檢查設定是否完整、有無衝突，並用三個示範案例比對判斷結果。</p>
            {!readOnly && <Button small variant={draft && !working && !ready ? 'primary' : 'secondary'} disabled={!draft || !!working} onClick={runPublishTest}>執行測試</Button>}
            {test && <div className="test-result" role="status">
              <p className={failed ? 'inline-error' : 'inline-ok'}>{failed ? '有項目需要修正，修正後才能發布' : <><Check size={16} />設定檢查通過</>}</p>
              <IssueList issues={test.issues} />
              <ul className="cases">{test.cases.map((c) => <li key={c.title}><strong>{c.title}</strong>{c.changes.length ? c.changes.map((x) => <span key={x}>{x}</span>) : <span className="muted">判斷不變</span>}</li>)}</ul>
            </div>}</li>
          <li className={cx(ready && 'is-now')}><h3>發布</h3>
            <p>發布後立即生效，尚未送出的申請會重新判斷。</p>
            {!readOnly && <div className="publish-row"><input value={note} aria-label="版本說明" placeholder="這次改了什麼" disabled={!ready} onChange={(e) => setNote(e.target.value)} /><Button variant="primary" disabled={!ready} onClick={() => { publishDraft(note); setNote(''); }}>發布 v{current.version + 1}</Button></div>}</li>
        </ol>
      </section>

      <section className="panel" aria-label="版本紀錄">
        <div className="group-head"><h3>版本紀錄</h3>{!readOnly && previous && <Button small icon={<RotateCcw size={15} />} onClick={() => setTarget(previous.version)}>回復上一版</Button>}</div>
        <ol className="versions">{[...versions].reverse().map((v) => (
          <li key={v.version}><strong>v{v.version}</strong>
            <div><p>{v.note}{v.version === current.version && <Tag tone="navy">生效中</Tag>}</p><span>{v.author}，{formatTime(v.savedAt)}</span></div>
            <div className="version-actions"><Button small variant="ghost" onClick={() => exportConfig(v.config, `進駐設定_v${v.version}`)}>匯出</Button>
              {!readOnly && v.version !== current.version && <Button small variant="ghost" onClick={() => setTarget(v.version)}>回復此版</Button>}</div></li>
        ))}</ol>
      </section>

      <section className="panel" aria-label="匯入與匯出">
        <h3>JSON 匯入與匯出</h3><p className="help">匯入時會先驗證格式。通過後載入編輯區，仍需儲存、測試才能發布。</p>
        <div className="card-actions">
          <Button icon={<Download size={16} />} onClick={() => exportConfig(config, working || draft ? '進駐設定_草稿' : `進駐設定_v${current.version}`)}>匯出目前編輯內容</Button>
          {!readOnly && <Button icon={<FileUp size={16} />} onClick={() => file.current?.click()}>匯入 JSON</Button>}
          <input ref={file} type="file" hidden accept=".json,application/json" aria-label="選擇設定檔" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setErrors(importConfig(await f.text(), f.name)); }} />
        </div>
        {errors.length > 0 && <div className="import-errors" role="alert"><p className="inline-error">匯入失敗，目前設定沒有變動</p><ul>{errors.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      </section>
      {target !== null && <Confirm title={`回復 v${target} 的內容？`} confirmLabel={`回復 v${target}`} onClose={() => setTarget(null)} onConfirm={() => rollbackTo(target)}>
        系統會以 v{target} 的內容建立 v{current.version + 1} 並立即生效，原有版本都會保留。{(draft || working) && '目前未發布的草稿會一併捨棄。'}
      </Confirm>}
    </div>
  );
}
