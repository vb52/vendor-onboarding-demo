/**
 * 模擬 Agent：以關鍵字與格式辨識取代語言模型。
 * 正式版本由 Copilot Agent 提供相同介面。
 */
import { itemById } from '../../config/items';
import { GROUP_LABEL, STATUS_LABEL, STATUS_NEXT } from '../../config/labels';
import type { FieldDef, FieldGroup } from '../../domain/configSchema';
import type { FieldValues } from '../../domain/types';
import { fieldOptions, isFilled, valueText } from '../../domain/values';
import type { AgentContext, AgentService } from '../types';
import { wait } from './backend';

/** 常見說法對應的欄位值。否定說法排在前面，先比對到就採用。 */
const PHRASES: { pattern: RegExp; fieldId: string; value: string }[] = [
  { pattern: /(自備|自有|自己的)(電腦|筆電|設備)/, fieldId: 'deviceType', value: '供應商自有設備' },
  { pattern: /(行內|公司)(電腦|筆電|設備)/, fieldId: 'deviceType', value: '行內電腦' },
  { pattern: /(?<!沒)(已有|有)(廠商|電腦)?帳號|(不需要|不用|不需|免)(再)?(申請|辦)?(廠商|電腦)?帳號|帳號還在/, fieldId: 'hasAccount', value: '是' },
  { pattern: /(沒有|沒|尚無)(廠商|電腦)?帳號|(?<!不)(需要|要|申請)(新)?(申請|辦)?(廠商|電腦)帳號|首次進駐|第一次進駐/, fieldId: 'hasAccount', value: '否' },
  { pattern: /(不需要|不用|不需|免)(辦|申請)?\s*門禁/, fieldId: 'needAccess', value: '否' },
  { pattern: /(需要|要|加上?|申請)(辦)?\s*門禁/, fieldId: 'needAccess', value: '是' },
  { pattern: /(不需要|不用|不需|免)(辦|申請)?\s*ADO/i, fieldId: 'needAdo', value: '否' },
  { pattern: /(需要|要|加上?|申請)(辦)?\s*ADO/i, fieldId: 'needAdo', value: '是' },
];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const toIso = (m: RegExpMatchArray) => `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
const DATE = /(\d{4})[/-](\d{1,2})[/-](\d{1,2})/;

export function extractValues(text: string, fields: FieldDef[], asking: string[]): FieldValues {
  const out: FieldValues = {};
  const known = new Set(fields.map((f) => f.id));
  const set = (id: string, v: string) => { if (known.has(id) && out[id] === undefined && v) out[id] = v; };

  // 1. 「欄位名稱：內容」的說法，自訂欄位也適用
  for (const f of fields.filter((x) => x.type !== 'file' && x.label)) {
    const m = text.match(new RegExp(`${escapeRe(f.label)}\\s*(?:是|為|：|:|改成|改為|＝|=)\\s*([^，,。；;\\n]+)`, 'i'));
    if (!m) continue;
    const raw = m[1].trim();
    const options = fieldOptions(f);
    const date = raw.match(DATE);
    if (f.type === 'date') set(f.id, date ? toIso(date) : '');
    else set(f.id, options.length ? options.find((o) => raw.includes(o)) ?? '' : raw);
  }
  // 2. 常見說法與固定格式
  for (const p of PHRASES) if (p.pattern.test(text)) set(p.fieldId, p.value);
  set('vendorCode', text.match(/\bV\d{5}\b/i)?.[0].toUpperCase() ?? '');
  set('personEmail', text.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? '');
  set('personPhone', text.match(/\b09\d{2}-?\d{3}-?\d{3}\b/)?.[0] ?? '');
  set('desk', text.match(/\b[A-Za-z]-\d{2}\b/)?.[0].toUpperCase() ?? '');
  const dates = [...text.matchAll(new RegExp(DATE, 'g'))].map(toIso);
  if (dates.length >= 2) { set('startDate', dates[0]); set('endDate', dates[1]); }
  const person = text.match(/([一-龥]{2,12})的([一-龥]{3})(?=要|會|下|來|第|，|,|。|\s|$)/);
  if (person) { set('vendorName', person[1].replace(/^(我要|我想|想要|想|要|幫忙|幫|請|協助|替)+/, '')); set('personName', person[2]); }

  // 3. 只問一個欄位時，短句視為直接回答
  const only = asking.length === 1 ? fields.find((f) => f.id === asking[0]) : undefined;
  if (only && only.type !== 'file' && !Object.keys(out).length && text.length <= 40 && !/[?？]/.test(text)) {
    const options = fieldOptions(only);
    set(only.id, options.length ? options.find((o) => text.includes(o)) ?? '' : text.trim());
  }
  return out;
}

const missingLabels = ({ config, evaluation }: AgentContext) =>
  evaluation.missing.map((m) => config.fields.find((f) => f.id === m.fieldId)?.label).join('、');

export const mockAgent: AgentService = {
  async interpret(text, ctx) {
    await wait(500);
    const { app, config, evaluation } = ctx;
    if (app.status === 'cancelled') return { updates: {}, reply: '這件申請已取消，不能再修改或送出。需要時請新增一件進駐申請。' };
    if (/(還?缺|少)(什麼|哪些|了什麼)|要補/.test(text)) return { updates: {}, reply: evaluation.missing.length ? `目前還缺：${missingLabels(ctx)}。` : '資料都齊了，沒有缺件。' };
    if (/連結|網址/.test(text) && !/[：:]/.test(text)) {
      if (app.status === 'preApproval') return { updates: {}, reply: '這件要先取得主管同意，同意後我就把申請連結給你。' };
      if (app.status === 'awaitLogin') return { updates: {}, reply: '申請連結都在下面。' };
      if (!evaluation.items.some((i) => i.need === 'needed' && itemById(i.itemId)?.mode === 'auto')) return { updates: {}, reply: '目前還沒有需要線上申請的項目。' };
      return { updates: {}, reply: evaluation.missing.length ? '依目前的資料，會用到這些申請連結。資料補齊後可能會再調整。' : '這次要辦的申請連結如下。', card: { type: 'links' } };
    }
    if (/進度|到哪|目前狀態/.test(text)) return { updates: {}, reply: `目前是「${STATUS_LABEL[app.status]}」，下一步是${STATUS_NEXT[app.status]}。` };
    if (/為什麼|原因|哪些項目|要辦什麼/.test(text)) {
      const lines = evaluation.items.filter((i) => i.need === 'needed').map((i) => `${itemById(i.itemId)?.name}：${i.reason}`);
      return { updates: {}, reply: `依目前的示範規則，需要辦理：\n${lines.join('\n')}` };
    }
    const last = app.messages.findLast((m) => m.card?.type === 'collect')?.card;
    const asking = last?.type === 'collect' ? last.fieldIds.filter((id) => !isFilled(app.values, id)) : [];
    const updates = extractValues(text, config.fields, asking);
    if (Object.keys(updates).length) return { updates };
    return { updates: {}, reply: '這句話我還沒對應到申請欄位。可以換成「廠商區桌次：B-12」這樣的說法，或直接在申請摘要修改。' };
  },

  async nextPrompt(ctx) {
    await wait(450);
    const { app, config, evaluation, configVersion } = ctx;
    const who = valueText(app.values.personName) || '這位同仁';
    switch (app.status) {
      case 'needInfo': {
        const total = evaluation.missing.length;
        const ids = (list: typeof evaluation.missing) => list.map((m) => m.fieldId);
        // 缺件不多時一次補完，較多時分組詢問
        if (total <= 4) return [{ text: `我檢查過了，還缺 ${total} 項：${missingLabels(ctx)}。補上就能繼續。`, card: { type: 'collect', group: '補齊缺件', fieldIds: ids(evaluation.missing) } }];
        const groups = Map.groupBy(evaluation.missing, (m) => config.fields.find((f) => f.id === m.fieldId)!.group);
        const order = (Object.keys(GROUP_LABEL) as FieldGroup[]).filter((g) => groups.has(g));
        const rest = order.slice(1).map((g) => GROUP_LABEL[g]);
        return [{ text: `先填「${GROUP_LABEL[order[0]]}」。${rest.length ? `接著還有${rest.join('、')}。` : ''}`, card: { type: 'collect', group: GROUP_LABEL[order[0]], fieldIds: ids(groups.get(order[0])!) } }];
      }
      case 'preApproval':
        return [{ text: '資料齊了。依目前設定，這件申請要先取得主管同意，才能進入申請系統。', card: { type: 'consent' } }];
      case 'readyConfirm': {
        const needed = evaluation.items.filter((i) => i.need === 'needed');
        const auto = needed.filter((i) => itemById(i.itemId)?.mode === 'auto').length;
        return [
          { text: `資料齊了。依示範規則 v${configVersion}，${who}要辦 ${needed.length} 項：${auto} 項可以代填，${needed.length - auto} 項由人員辦理。`, card: { type: 'items' } },
          { text: app.drafts.length ? '資料有變更。確認後會更新原本的草稿，不會另外建立一份。' : '開始代填前，請確認這份摘要。', card: { type: 'confirm' } },
        ];
      }
      case 'awaitLogin':
        return [app.session
          ? { text: '你已登入申請系統，可以讓 Power Automate 繼續代填。', card: { type: 'login' } }
          : { text: '這次要辦的申請連結都在這裡。接下來由 Power Automate 開啟登入畫面，請你本人登入。登入資訊由你自行輸入，我和 Power Automate 都不會經手。', card: { type: 'login' } }];
      case 'manual': return [{ text: '這件已轉由人工處理，你填的資料都還在。', card: { type: 'manual' } }];
      default: return [];
    }
  },
};
