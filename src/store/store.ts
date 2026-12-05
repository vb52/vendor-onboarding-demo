import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_CONFIG } from '../config/defaultConfig';
import { PEOPLE } from '../config/people';
import type { ConfigIssue } from '../domain/configCheck';
import type { AppConfig } from '../domain/configSchema';
import type { Application, AuditEntry, FaultType, PageId, Role } from '../domain/types';

export interface ConfigVersion { version: number; config: AppConfig; savedAt: string; author: string; note: string }
export interface PublishTest { key: string; issues: ConfigIssue[]; cases: { title: string; changes: string[] }[] }
export interface Toast { id: string; text: string; tone: 'ok' | 'error' }

export interface State {
  page: PageId;
  role: Role;
  apps: Record<string, Application>;
  activeId: string | null;
  seq: number;
  logs: AuditEntry[];
  /** 已發布版本，最後一筆為目前生效版本 */
  versions: ConfigVersion[];
  /** 已儲存但未發布的草稿 */
  draft: { config: AppConfig; savedAt: string; author: string } | null;

  // 以下不保存
  /** 尚未儲存的編輯內容，切換頁面時保留 */
  working: AppConfig | null;
  publishTest: PublishTest | null;
  thinking: Record<string, number>;
  fault: FaultType;
  toasts: Toast[];
  summaryOpen: boolean;
}

export const initialState = (): State => ({
  page: 'workspace', role: 'applicant', apps: {}, activeId: null, seq: 0, logs: [],
  versions: [{ version: 1, config: structuredClone(DEFAULT_CONFIG), savedAt: new Date().toISOString(), author: '系統預設', note: '初始示範設定' }],
  draft: null, working: null, publishTest: null, thinking: {}, fault: 'none', toasts: [],
  summaryOpen: typeof innerWidth === 'undefined' || innerWidth > 1180,
});

/** 重新整理時，執行到一半的作業不會繼續，需還原成可重試的狀態 */
function recover(app: Application): Application {
  const next = structuredClone(app);
  if (next.status === 'filling') {
    next.status = 'fillFailed';
    next.fill ??= { attempt: 1, forms: [] };
    next.fill.error = { code: 'UNEXPECTED', message: '頁面重新整理，代填已中斷。已存的草稿會保留，可以直接重試。' };
  }
  for (const r of next.docRuns) if (r.phase === 'updating') r.phase = 'pending';
  for (const v of Object.values(next.values)) if (Array.isArray(v)) for (const a of v)
    if (a.status === 'uploading') Object.assign(a, { status: 'failed', error: '上傳中斷，請移除後重新選擇' });
  return next;
}

export const useStore = create<State>()(persist(initialState, {
  name: 'vendor-demo.state',
  version: 1,
  storage: createJSONStorage(() => localStorage),
  partialize: ({ page, role, apps, activeId, seq, logs, versions, draft }) => ({ page, role, apps, activeId, seq, logs, versions, draft }),
  merge: (saved, current) => {
    const s = { ...current, ...(saved as Partial<State>) };
    return { ...s, apps: Object.fromEntries(Object.entries(s.apps).map(([k, a]) => [k, recover(a)])) };
  },
}));

const { getState: get, setState: set } = useStore;

export const published = (s: State = get()) => s.versions[s.versions.length - 1];
export const usePublished = () => useStore((s) => published(s));
export const getApp = (id: string): Application | undefined => get().apps[id];

/** 以可變寫法更新單一申請。申請已被清除時不做任何事，讓延遲回來的結果安全落空。 */
export function patchApp(id: string, fn: (a: Application) => void) {
  const app = getApp(id);
  if (!app) return;
  const next = structuredClone(app);
  fn(next);
  next.updatedAt = new Date().toISOString();
  set((s) => ({ apps: { ...s.apps, [id]: next } }));
}

export function log(entry: Pick<AuditEntry, 'action' | 'result' | 'detail'> & Partial<AuditEntry>) {
  const role = entry.role ?? get().role;
  const full: AuditEntry = { id: crypto.randomUUID(), ts: new Date().toISOString(), role, actor: PEOPLE[role].name, ...entry };
  set((s) => ({ logs: [full, ...s.logs].slice(0, 500) }));
}

export function toast(text: string, tone: Toast['tone'] = 'ok') {
  const id = crypto.randomUUID();
  set((s) => ({ toasts: [...s.toasts.slice(-1), { id, text, tone }] }));
  setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4200);
}
export const go = (page: PageId) => set({ page });
export const setRole = (role: Role) => {
  if (get().role === role) return;
  set({ role });
  log({ action: '切換展示角色', result: 'info', detail: `切換為${PEOPLE[role].title}` });
};
