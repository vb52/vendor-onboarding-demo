/**
 * 申請流程協調：把使用者操作、規則判斷與服務呼叫串在一起。
 * 判斷邏輯在 domain/，外部動作在 services/，這裡只負責順序與狀態保存。
 */
import { itemById } from '../config/items';
import { STATUS_LABEL, TRIGGER_LABEL } from '../config/labels';
import { PEOPLE } from '../config/people';
import { APPLICANT_DEFAULTS, scenarioById } from '../config/scenarios';
import type { FlowEvent, NotificationConfig, NotificationTrigger } from '../domain/configSchema';
import { evaluate, evaluationSignature, neededForms } from '../domain/rules';
import { buildTokens } from '../domain/template';
import type { Application, AppStatus, Attachment, Card, FaultType, FieldValues, ItemId, Message, SentNotification } from '../domain/types';
import { isFiles, valueText } from '../domain/values';
import { canCancel, canMove, collectStatus, isEditable } from '../domain/workflow';
import { services } from '../services';
import { backend, faults } from '../services/mock/backend';
import { getApp, initialState, log, patchApp, published, toast, useStore } from './store';

const { getState: get, setState: set } = useStore;
/** 由流程自動執行的動作，在操作紀錄中與本人操作分開 */
const AUTOMATION = 'Power Automate（模擬）';
const DOC_STATUS: Record<FlowEvent, string> = { draftSaved: '已暫存，待本人檢查', submitted: '已由本人送出，簽核中' };
/** 由 Agent 提示引導的狀態 */
const PROMPTED: AppStatus[] = ['needInfo', 'preApproval', 'readyConfirm', 'awaitLogin', 'manual'];

export const evalApp = (app: Application) => evaluate(published().config, app.values);
const context = (app: Application) => ({ app, config: published().config, evaluation: evalApp(app), configVersion: published().version });
const message = (from: Message['from'], text: string, card?: Card, prompt?: boolean): Message =>
  ({ id: crypto.randomUUID(), ts: new Date().toISOString(), from, text, card, prompt });
const say = (id: string, from: Message['from'], text: string, card?: Card) =>
  patchApp(id, (a) => { a.messages.push(message(from, text, card)); });
const audit = (id: string, entry: Parameters<typeof log>[0]) => log({ applicationNo: getApp(id)?.no, ...entry });

function moveTo(id: string, to: AppStatus): boolean {
  const app = getApp(id);
  if (!app || !canMove(app.status, to)) return false;
  if (app.status !== to) patchApp(id, (a) => { a.status = to; });
  return true;
}

/** 同一申請的同一動作不可並行，避免連點造成重複草稿或通知 */
const running = new Set<string>();
async function exclusive(id: string, action: string, fn: () => Promise<void>) {
  const key = `${id}:${action}`;
  if (running.has(key)) return;
  running.add(key);
  try {
    await fn();
  } catch (err) {
    console.error(err);
    audit(id, { action, result: 'failed', detail: '未預期的錯誤', error: String(err) });
    toast('這個步驟沒有完成，請再試一次。', 'error');
  } finally {
    running.delete(key);
  }
}
const isRunning = (id: string) => [...running].some((k) => k.startsWith(`${id}:`));

async function think<T>(id: string, work: Promise<T>): Promise<T> {
  const bump = (n: number) => set((s) => ({ thinking: { ...s.thinking, [id]: (s.thinking[id] ?? 0) + n } }));
  bump(1);
  try { return await work; } finally { bump(-1); }
}

// ───────── 對話提示 ─────────

const latestPrompt: Record<string, number> = {};
/** 依目前狀態請 Agent 提示下一步。對話尾端尚未回應的舊提示會被取代。 */
async function prompt(id: string) {
  const token = (latestPrompt[id] = (latestPrompt[id] ?? 0) + 1);
  const app = getApp(id);
  if (!app) return;
  const replies = await think(id, services.agent.nextPrompt(context(app)));
  if (latestPrompt[id] !== token) return;
  patchApp(id, (a) => {
    let cut = a.messages.length;
    while (cut > 0 && a.messages[cut - 1].prompt) cut--;
    const old = a.messages[cut];
    const next = replies[0]?.card;
    // 同一張補件表單只更新內容，保留使用者正在輸入的文字
    if (replies.length === 1 && a.messages.length - cut === 1 && next?.type === 'collect' && old?.card?.type === 'collect' && old.card.group === next.group) {
      old.text = replies[0].text;
      old.card.fieldIds = [...new Set([...old.card.fieldIds, ...next.fieldIds])];
      return;
    }
    a.messages.splice(cut, Infinity, ...replies.map((r) => message('agent', r.text, r.card, true)));
  });
}

/** 資料或規則改變後重新判斷。有草稿的申請會回到確認步驟，之後更新同一份草稿。 */
async function refresh(id: string, force = false) {
  const app = getApp(id);
  if (!app || !isEditable(app.status)) return;
  const e = evalApp(app);
  const signature = evaluationSignature(e);
  const next = app.status === 'manual' ? 'manual' : collectStatus(e, app.consent);
  const changed = next !== app.status || signature !== app.signature;
  patchApp(id, (a) => {
    a.status = next;
    a.signature = signature;
    if (next !== 'manual') for (const r of a.docRuns) if (r.phase === 'pending') r.phase = 'superseded';
  });
  if (changed || force) await prompt(id);
}

// ───────── 建立與開啟 ─────────

function createApp(values: FieldValues, scenarioId?: string): string {
  const id = crypto.randomUUID();
  const now = new Date();
  const seq = get().seq + 1;
  const app: Application = {
    id, scenarioId, values,
    no: `VA-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${String(seq).padStart(3, '0')}`,
    createdAt: now.toISOString(), updatedAt: now.toISOString(), status: 'needInfo', messages: [], consent: 'none',
    drafts: [], docRuns: [], notifications: [], manualDone: {}, signature: '',
  };
  set((s) => ({ apps: { ...s.apps, [id]: app }, activeId: id, seq, page: 'workspace' }));
  return id;
}

export async function startScenario(scenarioId: string) {
  const s = scenarioById(scenarioId);
  if (!s) return;
  const values = structuredClone(s.values);
  for (const f of s.leaveBlank) delete values[f];
  const id = createApp(values, scenarioId);
  audit(id, { action: '載入示範情境', result: 'success', detail: s.title });
  say(id, 'user', s.opening);
  say(id, 'agent', `了解。我從示範資料帶入了${s.person}的 ${Object.keys(values).length} 項資料，你可以在申請摘要查看或修改。`);
  await refresh(id, true);
}

export async function startBlank() {
  const id = createApp({ ...APPLICANT_DEFAULTS });
  audit(id, { action: '新增申請', result: 'success', detail: '從空白開始' });
  say(id, 'agent', `${PEOPLE.applicant.name}你好，申請人與主管已依你的身分帶入。`);
  await refresh(id, true);
}

/** 開啟既有申請，並接續被中斷的步驟 */
export function openApp(id: string) {
  set({ activeId: id, page: 'workspace' });
  void resume(id);
}
export async function resume(id: string) {
  const app = getApp(id);
  if (!app || isRunning(id) || get().thinking[id]) return;
  const last = app.messages[app.messages.length - 1];
  const has = (type: Card['type']) => app.messages.some((m) => m.card?.type === type);
  if (app.status === 'draftSaved') {
    if (!app.docRuns.some((r) => ['pending', 'failed'].includes(r.phase))) await exclusive(id, '接續流程', () => afterDraftSaved(id));
  } else if (app.status === 'awaitReview') {
    if (!has('review')) say(id, 'agent', '草稿已暫存，尚未送出。請檢查後開啟申請連結，在申請系統內確認送出。', { type: 'review' });
  } else if (app.status === 'submitted') {
    await exclusive(id, '接續流程', () => afterSubmitted(id));
  } else if (PROMPTED.includes(app.status) && (!last || last.from === 'user' || !last.card)) {
    await prompt(id);
  }
}

export function resetScenario(id: string) {
  const app = getApp(id);
  if (!app) return;
  backend.purge(id);
  faults.arm('none');
  set((s) => {
    const apps = { ...s.apps };
    delete apps[id];
    return { apps, activeId: null, fault: 'none' };
  });
  log({ action: '重設示範情境', result: 'success', detail: `${app.no} 已還原，草稿、通知與文件資料列一併清除` });
  void (app.scenarioId ? startScenario(app.scenarioId) : startBlank());
}
export function clearDemoData() {
  backend.reset();
  set(initialState());
  toast('展示資料已清除，設定回到 v1。');
}
export function armFault(f: FaultType) {
  faults.arm(f);
  set({ fault: f });
}
const syncFault = () => set({ fault: faults.current() });

// ───────── 資料蒐集 ─────────

const labelOf = (fieldId: string) => published().config.fields.find((f) => f.id === fieldId)?.label ?? fieldId;
const describe = (patch: FieldValues) => Object.entries(patch).map(([k, v]) => `${labelOf(k)}：${valueText(v) || '（清空）'}`).join('\n');
const oneLine = (patch: FieldValues) => describe(patch).replaceAll('\n', '；');
const onlyChanged = (app: Application, patch: FieldValues): FieldValues =>
  Object.fromEntries(Object.entries(patch).filter(([k, v]) => valueText(v) !== valueText(app.values[k])));

export async function updateValues(id: string, patch: FieldValues, source: 'card' | 'summary' | 'chat') {
  const app = getApp(id);
  if (!app) return;
  if (!isEditable(app.status)) return toast(app.status === 'submitted' ? '申請已送出，資料不能再修改。' : app.status === 'cancelled' ? '申請已取消，資料不能再修改。' : '代填進行中，完成後再修改。', 'error');
  const changed = onlyChanged(app, patch);
  if (!Object.keys(changed).length) return;
  patchApp(id, (a) => {
    Object.assign(a.values, changed);
    if (source === 'card') a.messages.push(message('user', describe(changed)));
    if (source === 'chat') a.messages.push(message('agent', `已更新。\n${describe(changed)}`));
  });
  audit(id, { action: '更新申請資料', result: 'success', detail: oneLine(changed) });
  await refresh(id, source !== 'summary');
}

export async function sendText(text: string) {
  let target = get().activeId;
  if (!target || !getApp(target)) {
    target = createApp({ ...APPLICANT_DEFAULTS });
    audit(target, { action: '新增申請', result: 'success', detail: '由對話建立' });
  }
  const id = target;
  say(id, 'user', text);
  const r = await think(id, services.agent.interpret(text, context(getApp(id)!)));
  const app = getApp(id);
  if (!app) return;
  const reprompt = async () => { if (PROMPTED.includes(app.status)) await prompt(id); };
  if (!Object.keys(r.updates).length) {
    say(id, 'agent', r.reply ?? '', r.card);
    return reprompt();
  }
  if (!isEditable(app.status)) {
    return say(id, 'agent', app.status === 'submitted' ? '這件申請已經送出，我不能再改內容。需要調整時，請依既有簽核流程辦理。' : app.status === 'cancelled' ? '這件申請已取消，不能再修改。' : '代填正在進行，完成後再告訴我要改什麼。');
  }
  if (!Object.keys(onlyChanged(app, r.updates)).length) {
    say(id, 'agent', '這些資料和目前的內容相同，不需要更新。');
    return reprompt();
  }
  await updateValues(id, r.updates, 'chat');
}

export async function addAttachment(id: string, fieldId: string, file: { name: string; sizeKb: number }) {
  const rule = published().config.fields.find((f) => f.id === fieldId)?.file;
  const app = getApp(id);
  if (!rule || !app || !isEditable(app.status)) return;
  const att: Attachment = { id: crypto.randomUUID(), ...file, status: 'uploading' };
  patchApp(id, (a) => { const cur = a.values[fieldId]; a.values[fieldId] = [...(isFiles(cur) ? cur : []), att]; });
  const r = await services.upload.upload(file, rule);
  let present = false;
  patchApp(id, (a) => {
    const cur = a.values[fieldId];
    const t = isFiles(cur) ? cur.find((x) => x.id === att.id) : undefined;
    if (!t) return; // 上傳期間已被移除
    present = true;
    Object.assign(t, r.ok ? { status: 'done' } : { status: 'failed', error: r.error.message });
  });
  if (!present) return;
  audit(id, { action: '上傳附件', result: r.ok ? 'success' : 'failed', detail: `${labelOf(fieldId)}：${file.name}`, error: r.ok ? undefined : r.error.message });
  if (!r.ok) return;
  const now = getApp(id);
  // 最後一份缺件補齊時留下紀錄，再進到下一步
  if (now?.status === 'needInfo' && !evalApp(now).missing.length) say(id, 'user', `已補上附件：${file.name}`);
  await refresh(id);
}
export async function removeAttachment(id: string, fieldId: string, attachmentId: string) {
  const app = getApp(id);
  if (!app || !isEditable(app.status)) return;
  let name = '';
  patchApp(id, (a) => {
    const cur = a.values[fieldId];
    if (!isFiles(cur)) return;
    name = cur.find((x) => x.id === attachmentId)?.name ?? '';
    a.values[fieldId] = cur.filter((x) => x.id !== attachmentId);
  });
  audit(id, { action: '移除附件', result: 'success', detail: `${labelOf(fieldId)}：${name}` });
  // 移除上傳失敗的檔案不影響判斷，不應讓流程倒退
  if (evaluationSignature(evalApp(getApp(id)!)) !== app.signature) await refresh(id);
}

// ───────── 主管同意與確認 ─────────

export const requestConsent = (id: string) => exclusive(id, '徵詢主管同意', async () => {
  if (getApp(id)?.status !== 'preApproval') return;
  patchApp(id, (a) => { a.consent = 'requested'; });
  await dispatch(id, 'preApprovalRequired');
});
export async function grantConsent(id: string) {
  const app = getApp(id);
  if (app?.status !== 'preApproval' || app.consent !== 'requested') return;
  const manager = valueText(app.values.manager);
  patchApp(id, (a) => {
    a.consent = 'granted';
    a.messages.push(message('agent', `${manager}已同意這次進駐安排（模擬回覆）。`));
  });
  audit(id, { action: '主管同意', result: 'success', detail: `${manager}同意（由展示者模擬）` });
  await refresh(id, true);
}

export async function confirmSummary(id: string) {
  const app = getApp(id);
  if (!app || app.status !== 'readyConfirm') return;
  if (collectStatus(evalApp(app), app.consent) !== 'readyConfirm') return refresh(id, true);
  say(id, 'user', '摘要確認無誤，請繼續。');
  audit(id, { action: '確認申請摘要', result: 'success', detail: `依規則 v${published().version} 判斷` });
  if (moveTo(id, 'awaitLogin')) await prompt(id);
}

// ───────── 登入與代填 ─────────

export const login = (id: string, employeeId: string) => exclusive(id, '登入申請系統', async () => {
  if (getApp(id)?.status !== 'awaitLogin') return;
  patchApp(id, (a) => { a.loginError = undefined; });
  const r = await services.formFill.login(employeeId);
  syncFault();
  patchApp(id, (a) => {
    if (r.ok) a.session = { ...r.data, at: new Date().toISOString() };
    else a.loginError = r.error;
  });
  audit(id, {
    action: '登入申請系統', result: r.ok ? 'success' : 'failed',
    detail: r.ok ? `${r.data.name}（${r.data.employeeId}）本人登入` : '登入未完成，申請資料已保留', error: r.ok ? undefined : r.error.message,
  });
});

const fillRequest = (app: Application) => ({ applicationId: app.id, forms: neededForms(published().config, evalApp(app)), values: app.values, skipFormIds: app.skippedForms ?? [] });

/** 申請人跳過某張表單的代填，改由申請連結自行填寫。至少保留一張由代填處理。 */
export function skipForm(id: string, formId: string) {
  const app = getApp(id);
  if (!app?.fill || !['filling', 'fillFailed'].includes(app.status)) return;
  const form = app.fill.forms.find((f) => f.formId === formId);
  if (!form || form.state === 'saved' || form.state === 'skipped') return;
  if (app.fill.forms.filter((f) => f.state !== 'skipped').length <= 1) return toast('至少要保留一張表單由代填處理。', 'error');
  patchApp(id, (a) => {
    a.skippedForms = [...new Set([...(a.skippedForms ?? []), formId])];
    const f = a.fill?.forms.find((x) => x.formId === formId);
    if (f) f.state = 'skipped';
    // 失敗的正是這張表單時，錯誤一併排除，重試即可繼續
    if (a.fill?.error?.formId === formId) a.fill.error = { code: 'UNEXPECTED', message: `已跳過「${form.formName}」，重試即可繼續代填其他表單。` };
  });
  services.formFill.skip(id, formId);
  audit(id, { action: '跳過代填', result: 'info', detail: `${form.formName}，改由申請人於申請系統自行填寫` });
}

export const startFill = (id: string) => exclusive(id, '代填與暫存', async () => {
  const app = getApp(id);
  if (!app?.session || !['awaitLogin', 'fillFailed'].includes(app.status)) return;
  // 代填前再次確認，避免規則在等待期間改版
  if (collectStatus(evalApp(app), app.consent) !== 'readyConfirm') return refresh(id, true);
  const attempt = (app.fill?.attempt ?? 0) + 1;
  const request = fillRequest(app);
  patchApp(id, (a) => {
    a.status = 'filling';
    a.fill = { attempt, forms: [] };
    if (a.messages[a.messages.length - 1]?.card?.type !== 'fill') a.messages.push(message('agent', '已交給 Power Automate 代填，你可以在這裡看到每個欄位的進度。', { type: 'fill' }));
  });
  audit(id, { action: attempt > 1 ? '再次代填' : '開始代填', result: 'info', detail: `第 ${attempt} 次執行，共 ${request.forms.length} 張表單` });
  let r: Awaited<ReturnType<typeof services.formFill.fill>>;
  try {
    r = await services.formFill.fill(request, (forms) => patchApp(id, (a) => { if (a.fill) a.fill.forms = forms; }));
  } catch (err) {
    r = { ok: false, error: { code: 'UNEXPECTED', message: `代填服務沒有回應：${String(err)}` } };
  }
  syncFault();
  if (!getApp(id)) return;
  if (!r.ok) {
    const { error } = r;
    patchApp(id, (a) => { a.status = 'fillFailed'; if (a.fill) a.fill.error = error; });
    audit(id, { actor: AUTOMATION, action: '代填與暫存', result: 'failed', detail: '申請資料與已存草稿皆保留', error: error.message });
    return;
  }
  const drafts = r.data;
  const reused = getApp(id)!.fill?.forms.filter((f) => f.reused).length ?? 0;
  patchApp(id, (a) => { a.status = 'draftSaved'; a.drafts = drafts; });
  audit(id, { actor: AUTOMATION, action: '代填與暫存', result: 'success', detail: `${drafts.map((d) => d.draftNo).join('、')}${reused ? `，其中 ${reused} 份沿用既有草稿` : ''}` });
  // 代填期間規則若已改版，先回到確認步驟
  if (evaluationSignature(evalApp(getApp(id)!)) !== app.signature) return refresh(id, true);
  await afterDraftSaved(id);
});

/** 申請系統退回欄位時，就地修正並重試，不必重新確認整份摘要 */
export async function fixAndRetry(id: string, patch: FieldValues) {
  const app = getApp(id);
  if (app?.status !== 'fillFailed') return;
  const changed = onlyChanged(app, patch);
  if (Object.keys(changed).length) {
    const e = evaluate(published().config, { ...app.values, ...changed });
    if (e.missing.length || evaluationSignature(e) !== app.signature) return updateValues(id, changed, 'card');
    patchApp(id, (a) => { Object.assign(a.values, changed); });
    audit(id, { action: '修正退回欄位', result: 'success', detail: oneLine(changed) });
  }
  await startFill(id);
}

export async function escalate(id: string) {
  const app = getApp(id);
  if (!app || !canMove(app.status, 'manual') || app.status === 'manual') return;
  const reason = app.loginError?.message ?? app.fill?.error?.message ?? '申請人主動轉人工處理';
  patchApp(id, (a) => {
    a.manualTicket ??= `HD-${a.no.slice(3)}`;
    a.status = 'manual';
    a.messages.push(message('user', '請改由人工處理。'));
  });
  audit(id, { action: '轉人工處理', result: 'success', detail: `人工處理單 ${getApp(id)!.manualTicket}`, error: reason });
  await prompt(id);
}
export async function returnFromManual(id: string) {
  const app = getApp(id);
  if (app?.status !== 'manual') return;
  patchApp(id, (a) => {
    a.status = 'needInfo';
    a.loginError = undefined;
    a.messages.push(message('user', '問題已排除，改回自動代填。'));
  });
  audit(id, { action: '恢復自動代填', result: 'success', detail: '沿用原申請資料與既有草稿' });
  await refresh(id, true);
}

// ───────── 文件更新 ─────────

function docRequest(app: Application, event: FlowEvent) {
  const { config } = published();
  return {
    applicationId: app.id, rowKey: `${valueText(app.values.vendorCode)}|${valueText(app.values.personName)}`, config: config.confluence, event,
    tokens: buildTokens(app, config, app.submission?.evaluation ?? evalApp(app), DOC_STATUS[event]),
  };
}
const setRun = (id: string, runId: string, patch: Partial<Application['docRuns'][number]>) =>
  patchApp(id, (a) => { const r = a.docRuns.find((x) => x.id === runId); if (r) Object.assign(r, patch); });

/** 產生更新預覽並請使用者確認。未設定觸發或內容沒有差異時回傳 false。 */
async function openDocRun(id: string, event: FlowEvent): Promise<boolean> {
  const { pageTitle, triggers } = published().config.confluence;
  const app = getApp(id);
  if (!app || !triggers.includes(event)) return false;
  const preview = await think(id, services.document.preview(docRequest(app, event)));
  if (getApp(id)?.status !== app.status || !preview.changes.some((c) => c.changed)) return false;
  const runId = crypto.randomUUID();
  const text = event === 'draftSaved' ? `草稿存好了。接著要更新「${pageTitle}」，請先確認內容。` : `申請已送出，「${pageTitle}」的狀態也要跟著更新。`;
  patchApp(id, (a) => {
    for (const r of a.docRuns) if (r.phase === 'pending') r.phase = 'superseded';
    a.docRuns.push({ id: runId, event, phase: 'pending', pageTitle, preview });
    a.messages.push(message('agent', text, { type: 'doc', runId }));
  });
  return true;
}

export const confirmDocUpdate = (id: string, runId: string) => exclusive(id, '更新文件', async () => {
  const app = getApp(id);
  const run = app?.docRuns.find((r) => r.id === runId);
  if (!app || !run || !['pending', 'failed'].includes(run.phase)) return;
  setRun(id, runId, { phase: 'updating', error: undefined });
  const r = await services.document.update(docRequest(app, run.event));
  setRun(id, runId, r.ok ? { phase: 'done', result: r.data } : { phase: 'failed', error: r.error.message });
  audit(id, {
    action: '更新 Confluence 文件', result: r.ok ? 'success' : 'failed',
    detail: r.ok ? `${run.pageTitle}，頁面版本 ${r.data.pageVersion}` : run.pageTitle, error: r.ok ? undefined : r.error.message,
  });
  if (r.ok) await finishDraftStage(id);
});
export const skipDocUpdate = (id: string, runId: string) => exclusive(id, '略過文件更新', async () => {
  if (!getApp(id)?.docRuns.some((r) => r.id === runId && ['pending', 'failed'].includes(r.phase))) return;
  setRun(id, runId, { phase: 'skipped' });
  audit(id, { action: '略過文件更新', result: 'info', detail: '由申請人選擇略過' });
  await finishDraftStage(id);
});

async function afterDraftSaved(id: string) {
  if (!(await openDocRun(id, 'draftSaved'))) await finishDraftStage(id);
}
async function finishDraftStage(id: string) {
  if (getApp(id)?.status !== 'draftSaved') return;
  await dispatch(id, 'draftSaved');
  if (getApp(id)?.status !== 'draftSaved') return;
  moveTo(id, 'awaitReview');
  say(id, 'agent', '已暫存，待你本人檢查。我不會替你送出。', { type: 'review' });
}

// ───────── 通知 ─────────

// ───────── 取消 ─────────

/** 申請人取消申請。尚未送出：作廢草稿；已送出：向申請系統撤回並通知主管。 */
export async function cancelApplication(id: string, reason: string): Promise<boolean> {
  const app = getApp(id);
  if (!app || !canCancel(app.status)) return false;
  if (isRunning(id) || get().thinking[id]) { toast('目前有步驟正在執行，完成後再取消。', 'error'); return false; }
  let done = false;
  await exclusive(id, '取消申請', async () => {
    const fromStatus = getApp(id)!.status;
    const r = await services.formFill.cancel(id);
    if (!r.ok) {
      audit(id, { action: '取消申請', result: 'failed', detail: '申請維持原狀', error: r.error.message });
      return toast(r.error.message, 'error');
    }
    const withdrawn = r.data;
    const why = reason.trim();
    patchApp(id, (a) => {
      a.cancellation = { at: new Date().toISOString(), by: PEOPLE.applicant.name, reason: why, fromStatus, withdrawn };
      a.status = 'cancelled';
      for (const d of a.docRuns) if (d.phase === 'pending' || d.phase === 'failed') d.phase = 'superseded';
      a.messages.push(
        message('user', why ? `取消這件申請。原因：${why}` : '取消這件申請。'),
        message('agent', withdrawn.length ? `已向申請系統撤回 ${withdrawn.join('、')}，這件申請已取消。` : '這件申請已取消，暫存的草稿已作廢。', { type: 'cancelled' }),
      );
    });
    audit(id, {
      action: '取消申請', result: 'success',
      detail: `${withdrawn.length ? `撤回 ${withdrawn.join('、')}` : '作廢暫存草稿'}${why ? `；原因：${why}` : ''}`,
    });
    done = true;
    // 主管只有在送出後才會收到簽核通知，因此只在撤回時通知取消
    if (fromStatus === 'submitted') await dispatch(id, 'cancelled');
  });
  if (done) toast('申請已取消。');
  return done;
}

function resolveRecipient(app: Application, n: NotificationConfig) {
  const v = (k: string) => valueText(app.values[k]);
  switch (n.recipient.type) {
    case 'applicant': return { name: v('applicantName'), address: v('applicantId') === PEOPLE.applicant.employeeId ? PEOPLE.applicant.email : `${v('applicantId').toLowerCase()}@example.com` };
    case 'manager': return { name: v('manager'), address: v('managerEmail') };
    case 'vendorPerson': return { name: v('personName'), address: v('personEmail') };
    case 'fixed': return { name: n.recipient.value, address: n.recipient.value };
  }
}
async function dispatch(id: string, trigger: NotificationTrigger) {
  const app = getApp(id);
  if (!app) return;
  const { config } = published();
  const templates = config.notifications.filter((n) => n.enabled && n.trigger === trigger);
  if (!templates.length) return audit(id, { action: '發送通知', result: 'info', detail: `「${TRIGGER_LABEL[trigger]}」沒有啟用的通知` });
  const tokens = buildTokens(app, config, app.submission?.evaluation ?? evalApp(app), STATUS_LABEL[app.status]);
  const sent = await think(id, (async () => {
    const out: SentNotification[] = [];
    for (const template of templates) for (const channel of template.channels)
      out.push(await services.notification.send({ applicationId: id, template, channel, recipient: resolveRecipient(app, template), tokens, reason: TRIGGER_LABEL[trigger] }));
    return out;
  })());
  for (const n of sent) audit(id, {
    actor: AUTOMATION,
    action: `發送 ${n.channel === 'teams' ? 'Teams' : 'Email'} 通知`,
    result: n.result === 'failed' ? 'failed' : n.result === 'duplicate' ? 'info' : 'success',
    detail: n.result === 'duplicate' ? `${n.templateName}：先前已發送，未重複發送` : `${n.templateName}，收件人 ${n.recipientName}`, error: n.error,
  });
  const names = [...new Set(sent.filter((n) => n.result === 'sent').map((n) => n.recipientName))];
  const text = names.length ? `已模擬通知${names.join('、')}。`
    : sent.some((n) => n.result === 'failed') ? '通知沒有發送成功，請查看原因。' : '這些通知先前已發送過，這次沒有重複發送。';
  patchApp(id, (a) => {
    a.notifications.push(...sent);
    a.messages.push(message('agent', text, { type: 'notify', ids: sent.map((n) => n.id) }));
  });
}

// ───────── 檢查與送出 ─────────

/** 儲存草稿視窗中的修改，回傳錯誤訊息。若影響申請項目，改走重新確認流程。 */
export async function saveDraftEdits(id: string, patch: FieldValues): Promise<string | null> {
  const app = getApp(id);
  if (app?.status !== 'awaitReview') return '目前狀態不能修改草稿。';
  const changed = onlyChanged(app, patch);
  if (!Object.keys(changed).length) return null;
  const values = { ...app.values, ...changed };
  const e = evaluate(published().config, values);
  if (e.missing.length) return e.missing[0].message;
  if (evaluationSignature(e) !== app.signature) {
    void updateValues(id, changed, 'card');
    return null;
  }
  let error: string | null = null;
  await exclusive(id, '修改草稿', async () => {
    const r = await services.formFill.saveDraft(fillRequest({ ...app, values }));
    if (!r.ok) {
      error = r.error.message;
      return audit(id, { action: '修改草稿', result: 'failed', detail: oneLine(changed), error });
    }
    patchApp(id, (a) => { a.values = values; a.drafts = r.data; });
    audit(id, { action: '修改草稿', result: 'success', detail: oneLine(changed) });
    await openDocRun(id, 'draftSaved');
    if (getApp(id)?.status === 'awaitReview') say(id, 'agent', '草稿已更新，其他表單的相同欄位也一併同步。', { type: 'review' });
  });
  return error;
}

export const submitApplication = (id: string) => exclusive(id, '本人送出申請', async () => {
  if (getApp(id)?.status !== 'awaitReview') return;
  const r = await services.formFill.submit(id);
  if (getApp(id)?.status !== 'awaitReview') return;
  if (!r.ok) {
    audit(id, { action: '本人送出申請', result: 'failed', detail: '草稿保留', error: r.error.message });
    return toast(r.error.message, 'error');
  }
  const receipts = r.data;
  patchApp(id, (a) => {
    a.submission = { at: new Date().toISOString(), by: PEOPLE.applicant.name, configVersion: published().version, receipts, evaluation: evalApp(a) };
    a.status = 'submitted';
    for (const d of a.docRuns) if (d.phase === 'pending') d.phase = 'superseded';
    a.messages.push(message('user', '我已檢查草稿，確認送出。'), message('agent', '已由你本人送出，後續沿用既有簽核流程。', { type: 'submitted' }));
  });
  audit(id, { action: '本人送出申請', result: 'success', detail: Object.values(receipts).join('、') });
  await afterSubmitted(id);
});
async function afterSubmitted(id: string) {
  if (!getApp(id)?.notifications.some((n) => n.trigger === 'submitted')) await dispatch(id, 'submitted');
  if (!getApp(id)?.docRuns.some((r) => r.event === 'submitted')) await openDocRun(id, 'submitted');
}

export function toggleManualItem(id: string, itemId: ItemId) {
  let done = false;
  patchApp(id, (a) => { done = a.manualDone[itemId] = !a.manualDone[itemId]; });
  audit(id, { action: '更新人工待辦', result: 'success', detail: `${itemById(itemId)?.name}：${done ? '標示已完成' : '恢復待辦'}` });
}

/** 新設定發布後，重新判斷尚未送出的申請 */
export async function reconcileAfterPublish() {
  const { version } = published();
  for (const app of Object.values(get().apps)) {
    if (!isEditable(app.status) || evaluationSignature(evalApp(app)) === app.signature) continue;
    say(app.id, 'agent', `維運設定已更新到 v${version}，我重新判斷了這件申請。`);
    await refresh(app.id, true);
  }
}
