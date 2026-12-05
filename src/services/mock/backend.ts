/**
 * 模擬外部系統的資料庫與例外控制。
 * 與申請資料分開保存，才能呈現「重試時外部系統已有草稿」的情況。
 */
import { ROSTER_SEED } from '../../config/scenarios';
import type { FaultType, PortalDraft, SentNotification } from '../../domain/types';
import type { RosterPage } from '../types';

interface Backend {
  seq: number;
  /** key：申請 ID 與表單 ID，確保一份表單只有一份草稿 */
  drafts: Record<string, PortalDraft>;
  receipts: Record<string, Record<string, string>>;
  roster: RosterPage;
  /** key：申請、範本、管道，確保同一通知不重複發送 */
  sent: Record<string, SentNotification>;
}
const KEY = 'vendor-demo.backend';
const initial = (): Backend => ({ seq: 100, drafts: {}, receipts: {}, sent: {}, roster: { version: 7, rows: structuredClone(ROSTER_SEED) } });
const storage = typeof localStorage === 'undefined' ? null : localStorage;

let db: Backend = (() => {
  try { const raw = storage?.getItem(KEY); if (raw) return JSON.parse(raw) as Backend; } catch { /* 資料損毀時使用初始值 */ }
  return initial();
})();
let armed: FaultType = 'none';

export const backend = {
  read: () => db,
  write(fn: (d: Backend) => void) { fn(db); storage?.setItem(KEY, JSON.stringify(db)); },
  nextNo(prefix: string) { let n = 0; this.write((d) => { n = ++d.seq; }); return `${prefix}-${String(n).padStart(5, '0')}`; },
  /** 重設單一申請：移除該案草稿、通知與名冊資料，保留其他案件 */
  purge(applicationId: string) {
    this.write((d) => {
      for (const table of [d.drafts, d.sent]) for (const k of Object.keys(table)) if (k.startsWith(`${applicationId}:`)) delete table[k];
      delete d.receipts[applicationId];
      d.roster.rows = d.roster.rows.flatMap((r) => {
        if (r.applicationId !== applicationId) return [r];
        const seed = ROSTER_SEED.find((s) => s.key === r.key);
        return seed ? [structuredClone(seed)] : [];
      });
    });
  },
  reset() { db = initial(); storage?.removeItem(KEY); armed = 'none'; },
};

/** 例外只發生一次，觸發後自動恢復，方便接著示範重試 */
export const faults = {
  arm: (f: FaultType) => { armed = f; },
  current: () => armed,
  consume(f: FaultType) { if (armed !== f) return false; armed = 'none'; return true; },
};

/** 測試時設為 0 以略過等待 */
export const timing = { scale: 1 };
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms * timing.scale));
