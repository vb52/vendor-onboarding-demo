import { Check } from 'lucide-react';
import { useState } from 'react';
import { Attachments } from '../../../components/Attachments';
import { Button, Segmented, cx } from '../../../components/ui';
import type { Application, Card, Evaluation, FieldValues } from '../../../domain/types';
import { fieldOptions, isFilled, valueText } from '../../../domain/values';
import { updateValues } from '../../../store/flow';
import { usePublished } from '../../../store/store';

/** 對話內的補件表單。只列出缺少或需要修正的欄位。 */
export function CollectCard({ app, card, live, evaluation }: { app: Application; card: Extract<Card, { type: 'collect' }>; live: boolean; evaluation: Evaluation }) {
  const { config } = usePublished();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const fields = config.fields.filter((f) => card.fieldIds.includes(f.id) && evaluation.visibleFieldIds.includes(f.id));
  if (!live || app.status !== 'needInfo') return <p className="card-past"><Check size={15} /> {card.group}</p>;

  const pending = Object.fromEntries(Object.entries(edits).filter(([k, v]) => v.trim() && v.trim() !== valueText(app.values[k]))) as FieldValues;
  const inputs = fields.filter((f) => f.type !== 'file');
  const remaining = inputs.filter((f) => !isFilled(app.values, f.id) && !edits[f.id]?.trim()).length;
  return (
    <form className="card collect" onSubmit={(e) => { e.preventDefault(); void updateValues(app.id, pending, 'card'); }}>
      <h3>{card.group}</h3>
      <div className="collect-grid">
        {fields.map((f) => {
          const value = edits[f.id] ?? valueText(app.values[f.id]);
          const options = fieldOptions(f);
          const issue = evaluation.missing.find((m) => m.fieldId === f.id && m.kind === 'invalid');
          const set = (v: string) => setEdits((s) => ({ ...s, [f.id]: v }));
          const id = `collect-${f.id}`;
          return (
            <div key={f.id} className={cx('collect-field', (f.type === 'file' || options.length > 2) && 'wide')}>
              {f.type === 'file' || options.length ? <span className="labeled-name">{f.label}</span> : <label className="labeled-name" htmlFor={id}>{f.label}</label>}
              {f.type === 'file' ? <Attachments app={app} field={f} />
                : options.length && options.length <= 4 ? <Segmented label={f.label} value={value} onChange={set} options={options.map((o) => ({ value: o, label: o }))} />
                : options.length ? <select id={id} aria-label={f.label} value={value} onChange={(e) => set(e.target.value)}><option value="">請選擇</option>{options.map((o) => <option key={o}>{o}</option>)}</select>
                : <input id={id} type={f.type === 'date' ? 'date' : 'text'} value={value} aria-invalid={!!issue} onChange={(e) => set(e.target.value)} />}
              {issue ? <span className="field-error">{issue.message}</span> : f.help && <span className="help">{f.help}</span>}
            </div>
          );
        })}
      </div>
      {inputs.length > 0 && <div className="card-actions">
        <Button type="submit" variant="primary" disabled={!Object.keys(pending).length}>填好了</Button>
        {remaining > 0 && <span className="muted">這裡還有 {remaining} 項未填，也可以先填一部分</span>}
      </div>}
    </form>
  );
}
