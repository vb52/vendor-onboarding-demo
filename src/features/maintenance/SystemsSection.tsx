import { Plus, Wrench, X } from 'lucide-react';
import { useState } from 'react';
import { Button, Labeled, Tag } from '../../components/ui';
import { itemById } from '../../config/items';
import { editConfig } from '../../store/configActions';
import { log, toast } from '../../store/store';
import { Fold, IssueList, type SectionProps, useReadOnly } from './shared';

export function SystemsSection({ config, issues }: SectionProps) {
  const readOnly = useReadOnly();
  const [open, setOpen] = useState<string | null>(config.systems[0]?.forms[0]?.id ?? null);
  const of = (id: string) => issues.filter((i) => i.section === 'systems' && i.refId === id);
  const requestTech = (name: string) => {
    log({ action: '提出技術調整需求', result: 'success', detail: `${name}的畫面定位（模擬）` });
    toast('已記錄需求，由技術維運人員處理（模擬）。');
  };
  return (
    <div className="stack stack-lg">
      {config.systems.map((s, si) => (
        <section key={s.id} className="panel">
          <fieldset className="form-grid" disabled={readOnly}>
            <Labeled label="系統名稱"><input value={s.name} onChange={(e) => editConfig((c) => { c.systems[si].name = e.target.value; })} /></Labeled>
            <Labeled label="登入網址"><input className="mono" value={s.loginUrl} onChange={(e) => editConfig((c) => { c.systems[si].loginUrl = e.target.value.trim(); })} /></Labeled>
          </fieldset>
          <IssueList issues={of(s.id)} />
          <div className="stack">{s.forms.map((f, fi) => {
            const form = (c: typeof config) => c.systems[si].forms[fi];
            return (
              <Fold key={f.id} open={open === f.id} onToggle={() => setOpen(open === f.id ? null : f.id)} issues={of(f.id)} title={f.name} meta={<><code>{f.flowId}</code><Tag>{f.mappings.length} 個欄位</Tag></>}>
                <div className="form-grid">
                  <Labeled label="表單名稱"><input value={f.name} onChange={(e) => editConfig((c) => { form(c).name = e.target.value; })} /></Labeled>
                  <Labeled label="流程識別碼" help={`對應「${itemById(f.itemId)?.name}」的 Power Automate 流程`}><input className="mono" value={f.flowId} onChange={(e) => editConfig((c) => { form(c).flowId = e.target.value.trim(); })} /></Labeled>
                  <Labeled label="申請連結" help="Agent 在對話中提供給同仁，留空則使用登入網址" wide><input className="mono" value={f.applyUrl ?? ''} onChange={(e) => editConfig((c) => { form(c).applyUrl = e.target.value.trim(); })} /></Labeled>
                </div>
                <h4 className="sub">欄位映射</h4>
                <div className="map-list">
                  <div className="map-head"><span>申請欄位</span><span>表單上的欄位名稱</span></div>
                  {f.mappings.map((m, mi) => (
                    <div className="map-row" key={mi}>
                      <select aria-label="申請欄位" value={m.fieldId} onChange={(e) => editConfig((c) => { form(c).mappings[mi].fieldId = e.target.value; })}>
                        {!config.fields.some((x) => x.id === m.fieldId) && <option value={m.fieldId}>{m.fieldId ? `（不存在）${m.fieldId}` : '選擇欄位'}</option>}
                        {config.fields.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                      </select>
                      <input aria-label="表單欄位名稱" value={m.target} onChange={(e) => editConfig((c) => { form(c).mappings[mi].target = e.target.value; })} />
                      <button type="button" className="icon-btn" aria-label={`移除${m.target}`} onClick={() => editConfig((c) => { form(c).mappings.splice(mi, 1); })}><X size={16} /></button>
                    </div>
                  ))}
                  <Button small variant="ghost" icon={<Plus size={15} />} onClick={() => editConfig((c) => { form(c).mappings.push({ fieldId: '', target: '', locator: '' }); })}>新增映射</Button>
                </div>
                <div className="tech">
                  <div className="tech-head"><h4><Wrench size={15} />畫面定位</h4><Tag tone="navy">需技術維運人員</Tag><Button small onClick={() => requestTech(f.name)}>提出調整需求</Button></div>
                  <p className="help">既有網頁改版、欄位找不到時，需由技術人員重新定位並測試。這裡僅供查看。</p>
                  <dl>{f.mappings.map((m, mi) => <div key={mi}><dt>{m.target || '未命名'}</dt><dd className="mono">{m.locator || '尚未設定'}</dd></div>)}</dl>
                </div>
              </Fold>
            );
          })}</div>
          <dl className="tech tech-line">
            <div><dt>登入方式</dt><dd>{s.technical.loginMethod}</dd></div><div><dt>執行環境</dt><dd>{s.technical.runtime}</dd></div><div><dt>逾時</dt><dd>{s.technical.timeoutSeconds} 秒</dd></div>
            <div><dt>維護者</dt><dd>技術維運人員</dd></div>
          </dl>
        </section>
      ))}
    </div>
  );
}
