/** 發布前檢查：缺少條件、無效欄位、衝突設定、範本變數錯誤。 */
import { CORE_FIELD_IDS } from '../config/defaultConfig';
import { ITEMS, itemById } from '../config/items';
import { SYSTEM_TOKENS } from '../config/labels';
import { type AppConfig, type Condition, type Rule, configSchema } from './configSchema';
import { testCondition } from './rules';
import { unknownTokens } from './template';
import { fieldOptions } from './values';

export type ConfigSection = 'fields' | 'rules' | 'systems' | 'confluence' | 'notifications';
export interface ConfigIssue { severity: 'error' | 'warning'; section: ConfigSection; refId: string; message: string }

const isUrl = (s: string) => /^https?:\/\/[^\s/]+\S*$/.test(s) && URL.canParse(s);
const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/** 這組條件是否可能同時成立：逐欄位嘗試所有可能值 */
function satisfiable(conditions: Condition[], config: AppConfig): boolean {
  const byField = Map.groupBy(conditions, (c) => c.fieldId);
  return [...byField].every(([fieldId, cs]) => {
    const f = config.fields.find((x) => x.id === fieldId);
    const options = f ? fieldOptions(f) : [];
    const domain = ['', ...(options.length ? options : [...cs.map((c) => c.value), '（其他任意值）'])];
    return domain.some((v) => cs.every((c) => testCondition(c, v)));
  });
}
const branches = (r: Rule): Condition[][] => (r.match === 'always' ? [[]] : r.match === 'all' ? [r.conditions] : r.conditions.map((c) => [c]));
const canOverlap = (a: Rule, b: Rule, config: AppConfig) =>
  branches(a).some((x) => branches(b).some((y) => satisfiable([...x, ...y], config)));
const acts = (r: Rule, type: 'addItem' | 'skipItem', itemId: string) => r.actions.some((a) => a.type === type && a.itemId === itemId);

export function checkConfig(config: AppConfig): ConfigIssue[] {
  const issues: ConfigIssue[] = [];
  const add = (section: ConfigSection, refId: string, message: string, severity: ConfigIssue['severity'] = 'error') =>
    void issues.push({ section, refId, message, severity });
  const fieldIds = new Set(config.fields.map((f) => f.id));

  // 欄位
  const seen = new Set<string>();
  for (const f of config.fields) {
    if (seen.has(f.id)) add('fields', f.id, `欄位代碼「${f.id}」重複`);
    seen.add(f.id);
    if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(f.id)) add('fields', f.id, `欄位代碼「${f.id}」須以英文字母開頭，僅能包含英數字與底線`);
    if (!f.label.trim()) add('fields', f.id, `欄位「${f.id}」缺少顯示名稱`);
    if (f.type === 'select' && f.options.filter((o) => o.trim()).length < 2) add('fields', f.id, `「${f.label}」至少需要兩個選項`);
    if (f.type === 'select' && new Set(f.options).size !== f.options.length) add('fields', f.id, `「${f.label}」有重複的選項`);
    if (f.type === 'file' && !f.file?.extensions.length) add('fields', f.id, `「${f.label}」尚未設定可接受的檔案格式`);
    if (f.visibility === 'byRule' && !config.rules.some((r) => r.enabled && r.actions.some((a) => a.type === 'requireField' && a.fieldId === f.id)))
      add('fields', f.id, `「${f.label}」設為依規則顯示，但沒有啟用的規則使用它`, 'warning');
  }
  for (const id of CORE_FIELD_IDS) if (!fieldIds.has(id)) add('fields', id, `缺少流程必要欄位「${id}」`);

  // 規則
  const rules = config.rules.filter((r) => r.enabled);
  for (const r of rules) {
    const e = (m: string, s: ConfigIssue['severity'] = 'error') => add('rules', r.id, `「${r.name || '未命名規則'}」${m}`, s);
    if (!r.name.trim()) e('缺少規則名稱');
    if (r.match !== 'always' && !r.conditions.length) e('缺少條件');
    if (!r.actions.length) e('缺少執行動作');
    let valid = true;
    for (const c of r.conditions) {
      const f = config.fields.find((x) => x.id === c.fieldId);
      if (!f) { valid = false; e(c.fieldId ? `使用了不存在的欄位「${c.fieldId}」` : '有條件尚未選擇欄位'); continue; }
      if (c.op !== 'eq' && c.op !== 'neq') continue;
      const options = fieldOptions(f);
      if (!c.value.trim()) { valid = false; e(`的條件「${f.label}」缺少比對值`); }
      else if (options.length && !options.includes(c.value)) { valid = false; e(`的比對值「${c.value}」不在「${f.label}」的選項中`); }
    }
    if (valid && r.match === 'all' && r.conditions.length && !satisfiable(r.conditions, config)) e('的條件互相矛盾，永遠不會成立');
    for (const a of r.actions) {
      if (a.type === 'requireField' && !fieldIds.has(a.fieldId)) e(a.fieldId ? `要求了不存在的欄位「${a.fieldId}」` : '有動作尚未選擇欄位');
      if ((a.type === 'addItem' || a.type === 'skipItem') && !itemById(a.itemId)) e('有動作尚未選擇有效的申請項目');
    }
    for (const item of ITEMS) if (acts(r, 'addItem', item.id) && acts(r, 'skipItem', item.id)) e(`同時要求辦理與免辦「${item.name}」`);
  }
  rules.forEach((a, i) => rules.slice(i + 1).forEach((b) => {
    for (const item of ITEMS)
      if (((acts(a, 'addItem', item.id) && acts(b, 'skipItem', item.id)) || (acts(a, 'skipItem', item.id) && acts(b, 'addItem', item.id))) && canOverlap(a, b, config))
        add('rules', b.id, `「${a.name}」與「${b.name}」可能同時成立，但對「${item.name}」的判斷相反`);
    const body = (r: Rule) => JSON.stringify([r.match, r.conditions, r.actions]);
    if (body(a) === body(b)) add('rules', b.id, `「${b.name}」與「${a.name}」內容相同`, 'warning');
  }));

  // 系統與表單
  for (const s of config.systems) {
    if (!s.name.trim()) add('systems', s.id, '系統名稱不可空白');
    if (!isUrl(s.loginUrl)) add('systems', s.id, `「${s.name}」的登入網址格式不正確`);
    for (const f of s.forms) {
      if (f.applyUrl && !isUrl(f.applyUrl)) add('systems', f.id, `「${f.name}」的申請連結格式不正確`);
      if (!f.flowId.trim()) add('systems', f.id, `「${f.name}」缺少流程識別碼`);
      if (!f.mappings.length) add('systems', f.id, `「${f.name}」沒有任何欄位映射`);
      for (const m of f.mappings) {
        if (!fieldIds.has(m.fieldId)) add('systems', f.id, `「${f.name}」的「${m.target || '未命名'}」對應到不存在的欄位`);
        if (!m.target.trim()) add('systems', f.id, `「${f.name}」有映射缺少表單欄位名稱`);
        if (!m.locator.trim()) add('systems', f.id, `「${f.name}」的「${m.target || '未命名'}」尚無畫面定位，需技術維運人員補上`, 'warning');
      }
    }
  }
  for (const item of ITEMS.filter((i) => i.mode === 'auto'))
    if (!config.systems.some((s) => s.forms.some((f) => f.itemId === item.id))) add('systems', item.id, `「${item.name}」沒有對應的表單`);

  // 文件
  const c = config.confluence;
  if (!c.pageTitle.trim()) add('confluence', 'page', '缺少目標文件名稱');
  if (!isUrl(c.pageUrl)) add('confluence', 'page', '文件網址格式不正確');
  if (!c.mappings.length) add('confluence', 'mapping', '至少需要一個欄位映射');
  if (!c.triggers.length) add('confluence', 'trigger', '未設定觸發條件，文件將不會更新', 'warning');
  const columns = c.mappings.map((m) => m.column.trim());
  if (columns.some((x) => !x)) add('confluence', 'mapping', '有映射缺少文件欄名');
  if (new Set(columns).size !== columns.length) add('confluence', 'mapping', '文件欄名重複');
  for (const m of c.mappings) if (!fieldIds.has(m.source) && !(m.source in SYSTEM_TOKENS)) add('confluence', 'mapping', `「${m.column}」的資料來源不存在`);
  for (const t of unknownTokens(c.template, config)) add('confluence', 'template', `內容範本使用了不存在的變數「${t}」`);

  // 通知
  for (const n of config.notifications.filter((x) => x.enabled)) {
    if (!n.channels.length) add('notifications', n.id, `「${n.name}」尚未選擇發送管道`);
    if (!n.subject.trim() || !n.body.trim()) add('notifications', n.id, `「${n.name}」的主旨或內容空白`);
    if (n.recipient.type === 'fixed' && !isEmail(n.recipient.value)) add('notifications', n.id, `「${n.name}」的固定信箱格式不正確`);
    for (const t of unknownTokens(n.subject + n.body, config)) add('notifications', n.id, `「${n.name}」使用了不存在的變數「${t}」`);
  }
  return issues;
}

export type ParseResult = { ok: true; config: AppConfig } | { ok: false; errors: string[] };
/** 解析匯入的 JSON：先驗語法，再驗結構。邏輯問題留給 checkConfig 在草稿中呈現。 */
export function parseConfigJson(text: string): ParseResult {
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^﻿/, '')); } catch { return { ok: false, errors: ['檔案不是有效的 JSON，請確認內容完整。'] }; }
  const r = configSchema.safeParse(raw);
  if (r.success) return { ok: true, config: r.data };
  return { ok: false, errors: r.error.issues.slice(0, 8).map((i) => `${i.path.join('.') || '最外層'}：${i.message}`) };
}
