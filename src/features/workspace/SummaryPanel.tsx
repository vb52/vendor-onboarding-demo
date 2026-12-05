import { X } from 'lucide-react';
import { useState } from 'react';
import { Attachments } from '../../components/Attachments';
import { ItemList } from '../../components/ItemList';
import { PassCard } from '../../components/PassCard';
import { Segmented, cx } from '../../components/ui';
import { GROUP_LABEL } from '../../config/labels';
import type { FieldDef, FieldGroup } from '../../domain/configSchema';
import type { Application, Evaluation } from '../../domain/types';
import { fieldOptions, valueText } from '../../domain/values';
import { isEditable } from '../../domain/workflow';
import { updateValues } from '../../store/flow';
import { usePublished, useStore } from '../../store/store';

function SummaryField({ app, field, issue, required }: { app: Application; field: FieldDef; issue?: string; required: boolean }) {
  const value = valueText(app.values[field.id]);
  const options = fieldOptions(field);
  const commit = (v: string) => void updateValues(app.id, { [field.id]: v.trim() }, 'summary');
  const inputId = `sum-${field.id}`;
  const common = { id: inputId, className: 'sum-input', disabled: !isEditable(app.status), 'aria-invalid': !!issue };
  return (
    <div className={cx('sum-row', issue && 'has-issue', field.type === 'file' && 'is-file')}>
      <label htmlFor={field.type === 'file' ? undefined : inputId}>{field.label}{!required && <small>選填</small>}</label>
      {field.type === 'file' ? <Attachments app={app} field={field} compact />
        : options.length ? (
          <select {...common} value={options.includes(value) ? value : ''} onChange={(e) => commit(e.target.value)}>
            <option value="">待填</option>{options.map((o) => <option key={o}>{o}</option>)}
          </select>
        ) : (
          // 以 key 重建輸入框，讓對話中更新的內容同步到這裡
          <input {...common} key={value} type={field.type === 'date' ? 'date' : 'text'} defaultValue={value} placeholder="待填"
            onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur(); }} />
        )}
      {issue && value && <span className="sum-issue">{issue}</span>}
    </div>
  );
}

export function SummaryPanel({ app, evaluation, readOnly }: { app: Application; evaluation: Evaluation; readOnly: boolean }) {
  const [tab, setTab] = useState<'data' | 'items'>('data');
  const { config, version } = usePublished();
  const visible = config.fields.filter((f) => evaluation.visibleFieldIds.includes(f.id));
  const need = evaluation.requiredFieldIds.length;
  const left = evaluation.missing.length;
  const neededCount = evaluation.items.filter((i) => i.need === 'needed').length;
  return (
    <aside className="summary" aria-label="申請摘要">
      <div className="summary-head"><h2>申請摘要</h2><button type="button" className="icon-btn" aria-label="關閉申請摘要" onClick={() => useStore.setState({ summaryOpen: false })}><X size={17} /></button></div>
      <PassCard app={app} />
      <div className="progress-line"><span>{left ? `還有 ${left} 項待補` : '必填資料已齊全'}</span><progress max={need || 1} value={Math.max(0, need - left)} aria-label="必填完成度" /></div>
      <Segmented label="摘要內容" value={tab} onChange={setTab} options={[{ value: 'data', label: '申請資料' }, { value: 'items', label: `辦理項目 ${neededCount}` }]} />
      <div inert={readOnly}>
        {tab === 'data' ? (Object.keys(GROUP_LABEL) as FieldGroup[]).map((g) => {
          const fields = visible.filter((f) => f.group === g);
          return fields.length > 0 && (
            <section key={g} className="sum-group"><h3>{GROUP_LABEL[g]}</h3>
              {fields.map((f) => <SummaryField key={f.id} app={app} field={f} required={evaluation.requiredFieldIds.includes(f.id)} issue={evaluation.missing.find((m) => m.fieldId === f.id)?.message} />)}
            </section>
          );
        }) : <>
          <p className="rule-note">依示範規則 v{app.submission?.configVersion ?? version} 判斷，實際條件待確認後調整。</p>
          <ItemList app={app} evaluation={evaluation} />
        </>}
      </div>
    </aside>
  );
}
