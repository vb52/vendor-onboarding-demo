/** 範本變數替換，供文件與通知共用。變數寫法：{{欄位代碼}} 或 {{$系統變數}} */
import { itemById } from '../config/items';
import { SYSTEM_TOKENS } from '../config/labels';
import type { AppConfig } from './configSchema';
import type { Application, Evaluation } from './types';
import { valueText } from './values';

const TOKEN = /\{\{\s*([$\w]+)\s*\}\}/g;
export type TokenContext = Record<string, string>;

export function buildTokens(app: Pick<Application, 'values' | 'no' | 'drafts'>, config: AppConfig, e: Evaluation, statusText: string): TokenContext {
  const ctx: TokenContext = {};
  for (const f of config.fields) ctx[f.id] = valueText(app.values[f.id]);
  return {
    ...ctx, $status: statusText, $applicationNo: app.no,
    $period: [ctx.startDate, ctx.endDate].filter(Boolean).join(' 至 '),
    $items: e.items.filter((i) => i.need === 'needed').map((i) => itemById(i.itemId)?.name).join('、'),
    $draftNos: app.drafts.map((d) => d.draftNo).join('、'),
    $today: new Date().toLocaleDateString('zh-TW'),
  };
}
export const render = (template: string, ctx: TokenContext) => template.replace(TOKEN, (_, k: string) => ctx[k] || '—');
export const unknownTokens = (template: string, config: AppConfig) =>
  [...template.matchAll(TOKEN)].map((m) => m[1]).filter((k) => !(k in SYSTEM_TOKENS) && !config.fields.some((f) => f.id === k));
