/** 規則引擎：純函式，不依賴 UI、儲存或服務。 */
import { ITEMS } from '../config/items';
import { OP_LABEL } from '../config/labels';
import type { AppConfig, Condition, FieldDef, FormConfig, Rule, SystemConfig } from './configSchema';
import type { Evaluation, FieldValues, ItemDecision, MissingEntry } from './types';
import { fieldOptions, valueText } from './values';

export function testCondition(c: Condition, text: string): boolean {
  switch (c.op) {
    case 'eq': return text === c.value;
    // 尚未填寫時無從判斷「不等於」，視為不成立，避免一開始就誤判
    case 'neq': return text !== '' && text !== c.value;
    case 'filled': return text !== '';
    case 'empty': return text === '';
  }
}

export function ruleMatches(rule: Rule, values: FieldValues): boolean {
  if (rule.match === 'always') return true;
  if (rule.conditions.length === 0) return false;
  const test = (c: Condition) => testCondition(c, valueText(values[c.fieldId]));
  return rule.match === 'all' ? rule.conditions.every(test) : rule.conditions.some(test);
}

/** 規則目前不成立，但補上某些未填欄位後仍可能成立時，回傳那些欄位 */
function undecidedFields(rule: Rule, values: FieldValues): string[] {
  const comparable = rule.conditions.filter((c) => c.op === 'eq' || c.op === 'neq');
  const open = comparable.filter((c) => !valueText(values[c.fieldId]));
  const alreadyFalse = comparable.some((c) => valueText(values[c.fieldId]) && !testCondition(c, valueText(values[c.fieldId])));
  return rule.match === 'all' && alreadyFalse ? [] : open.map((c) => c.fieldId);
}

export function describeCondition(c: Condition, fields: FieldDef[]): string {
  const label = fields.find((f) => f.id === c.fieldId)?.label ?? `未知欄位 ${c.fieldId || '（未選擇）'}`;
  if (c.op === 'eq') return `${label}＝${c.value || '（未填）'}`;
  if (c.op === 'neq') return `${label}≠${c.value || '（未填）'}`;
  return `${label}${OP_LABEL[c.op]}`;
}
export function describeRuleWhen(rule: Rule, fields: FieldDef[]): string {
  if (rule.match === 'always') return '每件申請';
  return rule.conditions.map((c) => describeCondition(c, fields)).join(rule.match === 'all' ? '，且 ' : '，或 ') || '（缺少條件）';
}

function validateFormat(f: FieldDef, text: string): string | null {
  if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return `${f.label}格式不正確`;
  if (f.type === 'phone' && !/^[\d\-+()#\s]{8,}$/.test(text)) return `${f.label}格式不正確`;
  if (f.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text)))) return `${f.label}不是有效日期`;
  const options = fieldOptions(f);
  if (options.length && !options.includes(text)) return `${f.label}的選項已變更，請重新選擇`;
  return null;
}

function findMissing(visible: FieldDef[], required: Set<string>, values: FieldValues): MissingEntry[] {
  const out: MissingEntry[] = [];
  for (const f of visible) {
    const text = valueText(values[f.id]);
    if (!text) {
      if (required.has(f.id)) out.push({ fieldId: f.id, kind: 'missing', message: f.type === 'file' ? `缺少附件「${f.label}」` : `尚未填寫${f.label}` });
      continue;
    }
    const err = validateFormat(f, text);
    if (err) out.push({ fieldId: f.id, kind: 'invalid', message: err });
    else if (f.id === 'endDate' && valueText(values.startDate) > text) out.push({ fieldId: f.id, kind: 'invalid', message: '進駐迄日不可早於起日' });
  }
  return out;
}

export function evaluate(config: AppConfig, values: FieldValues): Evaluation {
  const active = config.rules.filter((r) => r.enabled);
  const matched = active.filter((r) => ruleMatches(r, values));

  const ruleRequired = new Set(matched.flatMap((r) => r.actions.flatMap((a) => (a.type === 'requireField' ? [a.fieldId] : []))));
  const visible = config.fields.filter((f) => f.visibility === 'always' || ruleRequired.has(f.id));
  const required = new Set(visible.filter((f) => f.required || ruleRequired.has(f.id)).map((f) => f.id));
  const when = (rs: Rule[]) => rs.map((r) => describeRuleWhen(r, config.fields)).join('；');

  const items = ITEMS.map((item): ItemDecision => {
    const has = (r: Rule, type: 'addItem' | 'skipItem') => r.actions.some((a) => a.type === type && a.itemId === item.id);
    const skip = matched.filter((r) => has(r, 'skipItem'));
    const add = matched.filter((r) => has(r, 'addItem'));
    const base = { itemId: item.id };
    // 免辦優先於加入；兩者可能同時成立的設定會在發布檢查時被擋下
    if (skip.length) return { ...base, need: 'notNeeded', reason: `符合免辦條件：${when(skip)}`, ruleNames: skip.map((r) => r.name) };
    if (add.length) return { ...base, need: 'needed', reason: add.some((r) => r.match === 'always') ? '每件進駐申請都需要辦理' : `符合條件：${when(add)}`, ruleNames: add.map((r) => r.name) };
    const candidates = active.filter((r) => has(r, 'addItem'));
    if (!candidates.length) return { ...base, need: 'notNeeded', reason: '目前沒有規則要求辦理', ruleNames: [] };
    const open = [...new Set(candidates.flatMap((r) => undecidedFields(r, values)))].map((id) => config.fields.find((f) => f.id === id)?.label ?? id);
    const names = candidates.map((r) => r.name);
    if (open.length) return { ...base, need: 'undecided', reason: `填寫「${open.join('、')}」後即可判斷`, ruleNames: names };
    return { ...base, need: 'notNeeded', reason: `未符合條件：${when(candidates)}`, ruleNames: names };
  });

  const consentRules = matched.filter((r) => r.actions.some((a) => a.type === 'requireConsent'));
  return {
    items,
    visibleFieldIds: visible.map((f) => f.id),
    requiredFieldIds: [...required],
    missing: findMissing(visible, required, values),
    consentRequired: consentRules.length > 0,
    consentReason: consentRules.map((r) => `「${r.name}」：${describeRuleWhen(r, config.fields)}`).join('；'),
  };
}

/** 判斷結果指紋。兩次相同代表流程不需要重新提示。 */
export const evaluationSignature = (e: Evaluation) =>
  JSON.stringify([e.items.map((i) => i.need), e.missing.map((m) => m.fieldId + m.kind), e.consentRequired]);

export const applyUrl = (system: SystemConfig, form: FormConfig) => form.applyUrl || system.loginUrl;

/** 依判斷結果取得需要代填的表單 */
export function neededForms(config: AppConfig, e: Evaluation) {
  const needed = new Set<string>(e.items.filter((i) => i.need === 'needed').map((i) => i.itemId));
  return config.systems.flatMap((system) => system.forms.filter((f) => needed.has(f.itemId)).map((form) => ({ system, form })));
}
