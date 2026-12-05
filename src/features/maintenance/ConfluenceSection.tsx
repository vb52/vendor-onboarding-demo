import { Plus, X } from 'lucide-react';
import { Button, Labeled } from '../../components/ui';
import { EVENT_LABEL, SYSTEM_TOKENS } from '../../config/labels';
import type { FlowEvent } from '../../domain/configSchema';
import { render } from '../../domain/template';
import { editConfig } from '../../store/configActions';
import { IssueList, type SectionProps, TemplateEditor, sampleTokens, useReadOnly } from './shared';

export function ConfluenceSection({ config, issues }: SectionProps) {
  const readOnly = useReadOnly();
  const c = config.confluence;
  const tokens = sampleTokens(config, '已暫存，待本人檢查');
  return (
    <div className="split">
      <fieldset className="panel" disabled={readOnly}>
        <IssueList issues={issues.filter((i) => i.section === 'confluence')} />
        <div className="form-grid">
          <Labeled label="空間"><input value={c.space} onChange={(e) => editConfig((x) => { x.confluence.space = e.target.value; })} /></Labeled>
          <Labeled label="目標文件"><input value={c.pageTitle} onChange={(e) => editConfig((x) => { x.confluence.pageTitle = e.target.value; })} /></Labeled>
          <Labeled label="文件網址" wide><input className="mono" value={c.pageUrl} onChange={(e) => editConfig((x) => { x.confluence.pageUrl = e.target.value.trim(); })} /></Labeled>
        </div>
        <h4 className="sub">更新觸發條件</h4>
        <div className="checks">{(Object.keys(EVENT_LABEL) as FlowEvent[]).map((ev) => (
          <label key={ev} className="check"><input type="checkbox" checked={c.triggers.includes(ev)} onChange={(e) => editConfig((x) => { x.confluence.triggers = e.target.checked ? [...x.confluence.triggers, ev] : x.confluence.triggers.filter((t) => t !== ev); })} />{EVENT_LABEL[ev]}</label>
        ))}</div>
        <p className="help">每次更新前都會先顯示內容，由申請人確認。</p>
        <h4 className="sub">欄位映射</h4>
        <div className="map-list">
          <div className="map-head"><span>文件欄名</span><span>資料來源</span></div>
          {c.mappings.map((m, i) => (
            <div className="map-row" key={i}>
              <input aria-label="文件欄名" value={m.column} onChange={(e) => editConfig((x) => { x.confluence.mappings[i].column = e.target.value; })} />
              <select aria-label="資料來源" value={m.source} onChange={(e) => editConfig((x) => { x.confluence.mappings[i].source = e.target.value; })}>
                {!(m.source in SYSTEM_TOKENS) && !config.fields.some((f) => f.id === m.source) && <option value={m.source}>{m.source ? `（不存在）${m.source}` : '選擇來源'}</option>}
                <optgroup label="流程資訊">{Object.entries(SYSTEM_TOKENS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</optgroup>
                <optgroup label="申請欄位">{config.fields.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</optgroup>
              </select>
              <button type="button" className="icon-btn" aria-label={`移除${m.column}`} onClick={() => editConfig((x) => { x.confluence.mappings.splice(i, 1); })}><X size={16} /></button>
            </div>
          ))}
          <Button small variant="ghost" icon={<Plus size={15} />} onClick={() => editConfig((x) => { x.confluence.mappings.push({ column: '', source: '' }); })}>新增映射</Button>
        </div>
        <TemplateEditor label="內容範本" value={c.template} config={config} onChange={(v) => editConfig((x) => { x.confluence.template = v; })} />
      </fieldset>
      <aside className="preview"><h3>預覽</h3><p className="help">以「自備電腦且需要 ADO」案例產生</p>
        <div className="card"><h3>{c.pageTitle}</h3><dl className="facts">{c.mappings.map((m, i) => <div key={i}><dt>{m.column || '未命名'}</dt><dd>{tokens[m.source] || '—'}</dd></div>)}</dl><p className="doc-note">{render(c.template, tokens)}</p></div>
      </aside>
    </div>
  );
}
