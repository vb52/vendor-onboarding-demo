/** 維運設定的編輯、草稿、測試、發布、回復與匯入匯出。 */
import { PEOPLE } from '../config/people';
import { SCENARIOS } from '../config/scenarios';
import { compareEvaluation } from '../domain/compare';
import { checkConfig, parseConfigJson } from '../domain/configCheck';
import type { AppConfig } from '../domain/configSchema';
import { reconcileAfterPublish } from './flow';
import { type State, log, published, toast, useStore } from './store';

const { getState: get, setState: set } = useStore;
const author = () => PEOPLE.maintainer.name;
const canEdit = () => get().role === 'maintainer';

/** 畫面上正在編輯的設定：未儲存的內容 > 草稿 > 已發布 */
export const editingConfig = (s: State) => s.working ?? s.draft?.config ?? published(s).config;

export function editConfig(fn: (c: AppConfig) => void) {
  if (!canEdit()) return;
  const next = structuredClone(editingConfig(get()));
  fn(next);
  set({ working: next, publishTest: null });
}
export function saveDraft() {
  const { working } = get();
  if (!canEdit() || !working) return;
  set({ draft: { config: working, savedAt: new Date().toISOString(), author: author() }, working: null, publishTest: null });
  log({ action: '儲存設定草稿', result: 'success', detail: '尚未發布，申請流程不受影響' });
  toast('草稿已儲存，測試通過後即可發布。');
}
export function discardDraft() {
  if (!canEdit()) return;
  set({ draft: null, working: null, publishTest: null });
  log({ action: '放棄設定草稿', result: 'info', detail: `回到 v${published().version}` });
  toast(`已放棄修改，回到 v${published().version}。`);
}

export function runPublishTest() {
  const { draft } = get();
  if (!canEdit() || !draft) return;
  const issues = checkConfig(draft.config);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const cases = SCENARIOS.map((s) => ({ title: s.title, changes: compareEvaluation(published().config, draft.config, s.values) }));
  set({ publishTest: { key: JSON.stringify(draft.config), issues, cases } });
  log({ action: '測試設定草稿', result: errors ? 'failed' : 'success', detail: `檢查設定並比對 ${cases.length} 個示範案例`, error: errors ? `${errors} 項需修正` : undefined });
}
export const isPublishable = (s: State) =>
  !!s.draft && !s.working && s.publishTest?.key === JSON.stringify(s.draft.config) && !s.publishTest.issues.some((i) => i.severity === 'error');

function appendVersion(config: AppConfig, note: string) {
  const version = published().version + 1;
  set((s) => ({
    versions: [...s.versions, { version, config: structuredClone(config), savedAt: new Date().toISOString(), author: author(), note }],
    draft: null, working: null, publishTest: null,
  }));
  void reconcileAfterPublish();
  return version;
}
export function publishDraft(note: string) {
  const s = get();
  if (!canEdit() || !s.draft || !isPublishable(s)) return;
  const text = note.trim() || '未填寫說明';
  const version = appendVersion(s.draft.config, text);
  log({ action: '發布設定', result: 'success', detail: `v${version}：${text}` });
  toast(`v${version} 已發布，新設定立即生效。`);
}
/** 回復會建立一個內容相同的新版本，保留完整歷程 */
export function rollbackTo(version: number) {
  const target = get().versions.find((v) => v.version === version);
  if (!canEdit() || !target) return;
  const next = appendVersion(target.config, `回復至 v${version} 的內容`);
  log({ action: '回復設定版本', result: 'success', detail: `以 v${version} 的內容建立 v${next}` });
  toast(`已回復 v${version} 的內容，目前為 v${next}。`);
}

export function importConfig(text: string, fileName: string): string[] {
  if (!canEdit()) return ['請先切換為流程維運人員。'];
  const r = parseConfigJson(text);
  log({ action: '匯入設定', result: r.ok ? 'success' : 'failed', detail: fileName, error: r.ok ? undefined : r.errors.join('；') });
  if (!r.ok) return r.errors;
  set({ working: r.config, publishTest: null });
  toast('格式驗證通過，內容已載入編輯區。');
  return [];
}
export function exportConfig(config: AppConfig, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: `${name}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  log({ action: '匯出設定', result: 'success', detail: `${name}.json` });
}
