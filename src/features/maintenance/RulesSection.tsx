import { Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { ItemList } from '../../components/ItemList';
import { Button, Labeled, Switch, Tag } from '../../components/ui';
import { ITEMS, itemById } from '../../config/items';
import { OP_LABEL } from '../../config/labels';
import { SCENARIOS } from '../../config/scenarios';
import { compareEvaluation } from '../../domain/compare';
import type { AppConfig, Condition, Rule, RuleAction } from '../../domain/configSchema';
import { describeRuleWhen, evaluate, ruleMatches } from '../../domain/rules';
import type { Application, FieldValues } from '../../domain/types';
import { fieldOptions, valueText } from '../../domain/values';
import { editConfig } from '../../store/configActions';
import { usePublished } from '../../store/store';
import { Fold, type SectionProps, newId, useReadOnly } from './shared';

const ACTION_LABEL: Record<RuleAction['type'], string> = { addItem: '加入申請項目', skipItem: '免辦申請項目', requireField: '要求填寫欄位', requireConsent: '申請前先取得主管同意' };
const describeAction = (a: RuleAction, config: AppConfig) => {
  if (a.type === 'requireConsent') return '先取得主管同意';
  if (a.type === 'requireField') return `必填「${config.fields.find((f) => f.id === a.fieldId)?.label ?? '未選擇欄位'}」`;
  return `${a.type === 'addItem' ? '加入' : '免辦'}「${itemById(a.itemId)?.name ?? '未選擇項目'}」`;
};
const makeAction = (type: RuleAction['type']): RuleAction =>
  type === 'requireConsent' ? { type } : type === 'requireField' ? { type, fieldId: '' } : { type, itemId: '' };

function RuleEditor({ rule, index, config }: { rule: Rule; index: number; config: AppConfig }) {
  const edit = (fn: (r: Rule) => void) => editConfig((c) => fn(c.rules[index]));
  const setCondition = (n: number, patch: Partial<Condition>) => edit((r) => { Object.assign(r.conditions[n], patch); });
  return (
    <div className="rule-editor">
      <Labeled label="規則名稱"><input value={rule.name} onChange={(e) => edit((r) => { r.name = e.target.value; })} /></Labeled>
      <div className="clause"><span className="clause-word">當</span>
        <div className="clause-body">
          <select aria-label="成立方式" value={rule.match} onChange={(e) => edit((r) => { r.match = e.target.value as Rule['match']; if (r.match === 'always') r.conditions = []; })}>
            <option value="all">以下條件全部成立</option><option value="any">以下任一條件成立</option><option value="always">每件申請（不設條件）</option>
          </select>
          {rule.conditions.map((c, n) => {
            const field = config.fields.find((f) => f.id === c.fieldId);
            const options = field ? fieldOptions(field) : [];
            const needsValue = c.op === 'eq' || c.op === 'neq';
            return (
              <div className="clause-row" key={n}>
                <select aria-label="條件欄位" value={c.fieldId} onChange={(e) => setCondition(n, { fieldId: e.target.value, value: '' })}>
                  <option value="">選擇欄位</option>{!field && c.fieldId && <option value={c.fieldId}>（不存在）{c.fieldId}</option>}
                  {config.fields.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
                <select aria-label="比對方式" value={c.op} onChange={(e) => setCondition(n, { op: e.target.value as Condition['op'] })}>{Object.entries(OP_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                {needsValue && (options.length
                  ? <select aria-label="比對值" value={c.value} onChange={(e) => setCondition(n, { value: e.target.value })}><option value="">選擇內容</option>{c.value && !options.includes(c.value) && <option value={c.value}>（已失效）{c.value}</option>}{options.map((o) => <option key={o}>{o}</option>)}</select>
                  : <input aria-label="比對值" value={c.value} onChange={(e) => setCondition(n, { value: e.target.value })} />)}
                <button type="button" className="icon-btn" aria-label="移除條件" onClick={() => edit((r) => { r.conditions.splice(n, 1); })}><X size={16} /></button>
              </div>
            );
          })}
          {rule.match !== 'always' && <Button small variant="ghost" icon={<Plus size={15} />} onClick={() => edit((r) => { r.conditions.push({ fieldId: '', op: 'eq', value: '' }); })}>新增條件</Button>}
        </div>
      </div>
      <div className="clause"><span className="clause-word">則</span>
        <div className="clause-body">
          {rule.actions.map((a, n) => (
            <div className="clause-row" key={n}>
              <select aria-label="執行動作" value={a.type} onChange={(e) => edit((r) => { r.actions[n] = makeAction(e.target.value as RuleAction['type']); })}>{Object.entries(ACTION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              {(a.type === 'addItem' || a.type === 'skipItem') && <select aria-label="申請項目" value={a.itemId} onChange={(e) => edit((r) => { r.actions[n] = { type: a.type, itemId: e.target.value }; })}><option value="">選擇項目</option>{ITEMS.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>}
              {a.type === 'requireField' && <select aria-label="必填欄位" value={a.fieldId} onChange={(e) => edit((r) => { r.actions[n] = { type: 'requireField', fieldId: e.target.value }; })}><option value="">選擇欄位</option>{config.fields.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>}
              <button type="button" className="icon-btn" aria-label="移除動作" onClick={() => edit((r) => { r.actions.splice(n, 1); })}><X size={16} /></button>
            </div>
          ))}
          <Button small variant="ghost" icon={<Plus size={15} />} onClick={() => edit((r) => { r.actions.push({ type: 'addItem', itemId: '' }); })}>新增動作</Button>
        </div>
      </div>
    </div>
  );
}

/** 規則測試：直接使用編輯中的設定，不需先發布 */
function RuleTester({ config }: { config: AppConfig }) {
  const { config: live, version } = usePublished();
  const [values, setValues] = useState<FieldValues>(SCENARIOS[0].values);
  const [scenario, setScenario] = useState(SCENARIOS[0].id);
  const used = new Set(config.rules.filter((r) => r.enabled).flatMap((r) => r.conditions.map((c) => c.fieldId)));
  const fields = config.fields.filter((f) => used.has(f.id) && f.type !== 'file');
  const e = evaluate(config, values);
  const matched = config.rules.filter((r) => r.enabled && ruleMatches(r, values));
  const changes = compareEvaluation(live, config, values);
  const needed = { ...e, items: e.items.filter((i) => i.need !== 'notNeeded') };
  return (
    <aside className="tester" aria-label="規則測試">
      <h3>規則測試</h3><p className="help">輸入案例，立即查看編輯中的規則會怎麼判斷。</p>
      <Labeled label="從案例開始"><select value={scenario} onChange={(ev) => { setScenario(ev.target.value); setValues(SCENARIOS.find((s) => s.id === ev.target.value)!.values); }}>{SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></Labeled>
      <div className="tester-fields">{fields.map((f) => {
        const options = fieldOptions(f);
        const set = (v: string) => setValues((s) => ({ ...s, [f.id]: v }));
        return <Labeled key={f.id} label={f.label}>{options.length
          ? <select value={valueText(values[f.id])} onChange={(ev) => set(ev.target.value)}><option value="">未填寫</option>{options.map((o) => <option key={o}>{o}</option>)}</select>
          : <input type={f.type === 'date' ? 'date' : 'text'} value={valueText(values[f.id])} onChange={(ev) => set(ev.target.value)} />}</Labeled>;
      })}</div>
      <div className="tester-result">
        <h4>判斷結果</h4>
        {e.consentRequired && <p className="tester-consent">申請前需先取得主管同意</p>}
        <ItemList app={{ status: 'needInfo', manualDone: {}, drafts: [] } as unknown as Application} evaluation={needed} compact />
        <p className="help">成立的規則：{matched.map((r) => r.name).join('、') || '無'}</p>
        <div className="tester-diff"><strong>與 v{version} 相比</strong>{changes.length ? <ul>{changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p>這個案例的判斷沒有改變。</p>}</div>
      </div>
    </aside>
  );
}

export function RulesSection({ config, issues }: SectionProps) {
  const readOnly = useReadOnly();
  const [open, setOpen] = useState<string | null>(null);
  const add = () => {
    const rule: Rule = { id: newId('r'), name: '新規則', enabled: true, match: 'all', conditions: [{ fieldId: '', op: 'eq', value: '' }], actions: [{ type: 'addItem', itemId: '' }] };
    editConfig((c) => c.rules.push(rule));
    setOpen(rule.id);
  };
  return (
    <div className="rules-layout">
      <div className="stack">
        {config.rules.map((r, i) => (
          <Fold key={r.id} open={open === r.id} dim={!r.enabled} onToggle={() => setOpen(open === r.id ? null : r.id)} issues={issues.filter((x) => x.section === 'rules' && x.refId === r.id)}
            title={<>{r.name || '未命名規則'}{!r.enabled && <Tag tone="outline">未啟用</Tag>}</>}
            meta={<span className="rule-text"><b>當</b>{describeRuleWhen(r, config.fields)}<b>則</b>{r.actions.map((a) => describeAction(a, config)).join('、') || '（缺少動作）'}</span>}
            actions={<Switch label="啟用" checked={r.enabled} onChange={(v) => editConfig((c) => { c.rules[i].enabled = v; })} />}>
            <RuleEditor rule={r} index={i} config={config} />
            <div className="fold-foot"><Button small variant="ghost" icon={<Trash2 size={15} />} onClick={() => editConfig((c) => c.rules.splice(i, 1))}>刪除規則</Button></div>
          </Fold>
        ))}
        <Button icon={<Plus size={16} />} disabled={readOnly} onClick={add}>新增規則</Button>
      </div>
      <RuleTester config={config} />
    </div>
  );
}
