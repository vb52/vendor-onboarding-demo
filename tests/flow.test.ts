import { beforeEach, describe, expect, it } from 'vitest';
import { services } from '../src/services';
import { backend, timing } from '../src/services/mock/backend';
import { editConfig, isPublishable, publishDraft, rollbackTo, runPublishTest, saveDraft } from '../src/store/configActions';
import * as flow from '../src/store/flow';
import { getApp, initialState, published, setRole, useStore } from '../src/store/store';
import { SCENARIOS } from '../src/config/scenarios';

timing.scale = 0;
const id = () => useStore.getState().activeId!;
const app = () => getApp(id())!;
const settle = () => new Promise((r) => setTimeout(r, 30));
const draftCount = () => Object.keys(backend.read().drafts).length;
const sentCount = () => Object.keys(backend.read().sent).length;

async function toLogin(scenario = 0) {
  const s = SCENARIOS[scenario];
  await flow.startScenario(s.id);
  await flow.updateValues(id(), Object.fromEntries(s.leaveBlank.map((k) => [k, s.values[k]])), 'card');
  await flow.confirmSummary(id());
}
async function toReview(scenario = 0) {
  await toLogin(scenario);
  await flow.login(id(), 'E10234');
  await flow.startFill(id());
  await flow.confirmDocUpdate(id(), app().docRuns.at(-1)!.id);
}

beforeEach(() => { backend.reset(); useStore.setState(initialState()); });

describe('申請流程', () => {
  it.each([0, 1, 2])('情境 %i 可完成到本人送出', async (n) => {
    await toReview(n);
    expect(app().status).toBe('awaitReview');
    expect(app().notifications.filter((x) => x.trigger === 'submitted')).toEqual([]);
    await flow.submitApplication(id());
    expect(app().status).toBe('submitted');
    expect(app().notifications.filter((x) => x.trigger === 'submitted').every((x) => x.recipientName === '李承翰' && x.result === 'sent')).toBe(true);
    expect(app().docRuns.at(-1)).toMatchObject({ event: 'submitted', phase: 'pending' });
  });
  it('續駐情境呈現更新前後差異', async () => {
    await toLogin(2); await flow.login(id(), 'E10234'); await flow.startFill(id());
    const p = app().docRuns[0].preview;
    expect(p.isNew).toBe(false);
    expect(p.changes.find((c) => c.column === '桌次')).toMatchObject({ before: 'A-03', after: 'A-08', changed: true });
  });
  it('登入逾時保留資料並可重試', async () => {
    await toLogin();
    flow.armFault('loginTimeout');
    const values = app().values;
    await flow.login(id(), 'E10234');
    expect(app().loginError?.code).toBe('LOGIN_TIMEOUT');
    expect(app().values).toEqual(values);
    await flow.login(id(), 'E10234');
    expect(app().session?.name).toBe('王雅文');
  });
  it('暫存失敗後重試，草稿不重複', async () => {
    await toLogin(1); await flow.login(id(), 'E10234');
    flow.armFault('saveFailure');
    await flow.startFill(id());
    expect(app().status).toBe('fillFailed');
    expect(draftCount()).toBe(3);
    const before = Object.values(backend.read().drafts).map((d) => d.draftNo);
    await flow.startFill(id());
    expect(draftCount()).toBe(4);
    expect(app().drafts.map((d) => d.draftNo).slice(0, 3)).toEqual(before);
    expect(app().fill?.forms.filter((f) => f.reused)).toHaveLength(3);
  });
  it('代填中跳過表單：不建立草稿，其他表單照常暫存，送出不含跳過的表單', async () => {
    await toLogin(1); await flow.login(id(), 'E10234');
    const running = flow.startFill(id());
    const forms = app().fill!.forms;
    expect(forms).toHaveLength(4);
    const skipped = forms.at(-1)!;
    flow.skipForm(id(), skipped.formId);
    await running;
    expect(app().status).toBe('draftSaved');
    expect(app().fill!.forms.find((f) => f.formId === skipped.formId)?.state).toBe('skipped');
    expect(app().drafts.map((d) => d.formId)).not.toContain(skipped.formId);
    expect(draftCount()).toBe(3);
    await flow.confirmDocUpdate(id(), app().docRuns.at(-1)!.id);
    await flow.submitApplication(id());
    expect(Object.keys(app().submission!.receipts)).not.toContain(skipped.formId);
  });
  it('代填失敗後跳過該表單，重試會繼續且維持跳過；至少保留一張', async () => {
    await toLogin(1); await flow.login(id(), 'E10234');
    flow.armFault('saveFailure');
    await flow.startFill(id());
    expect(app().status).toBe('fillFailed');
    const failed = app().fill!.forms.find((f) => f.state === 'failed')!;
    flow.skipForm(id(), failed.formId);
    expect(app().fill!.error?.formId).toBeUndefined();
    await flow.startFill(id());
    expect(app().status).toBe('draftSaved');
    expect(app().fill!.forms.find((f) => f.formId === failed.formId)?.state).toBe('skipped');
    expect(app().drafts).toHaveLength(3);
    // 已暫存的表單不能跳過；最後一張不能跳過
    await toLogin(0); await flow.login(id(), 'E10234');
    const run = flow.startFill(id());
    for (const f of app().fill!.forms) flow.skipForm(id(), f.formId);
    await run;
    expect(app().drafts.length).toBeGreaterThanOrEqual(1);
  });
  it('送出前取消：草稿作廢、不通知主管、不能再修改', async () => {
    await toReview(1);
    expect(draftCount()).toBe(4);
    const sent = app().notifications.length;
    expect(await flow.cancelApplication(id(), '廠商延後進駐')).toBe(true);
    expect(app().status).toBe('cancelled');
    expect(app().cancellation).toMatchObject({ reason: '廠商延後進駐', fromStatus: 'awaitReview', withdrawn: [] });
    expect(draftCount()).toBe(0);
    expect(app().notifications).toHaveLength(sent);
    const values = app().values;
    await flow.updateValues(id(), { desk: 'Z-99' }, 'summary');
    expect(app().values).toEqual(values);
    await flow.submitApplication(id());
    expect(app().status).toBe('cancelled');
    expect(await flow.cancelApplication(id(), '')).toBe(false);
  });
  it('送出後取消：撤回申請單並通知主管', async () => {
    await toReview(); await flow.submitApplication(id());
    const receipts = Object.values(app().submission!.receipts);
    expect(await flow.cancelApplication(id(), '')).toBe(true);
    expect(app().cancellation?.withdrawn).toEqual(receipts);
    expect(backend.read().receipts[id()]).toBeUndefined();
    const notices = app().notifications.filter((n) => n.trigger === 'cancelled');
    expect(notices.map((n) => [n.channel, n.recipientName, n.result])).toEqual([['teams', '李承翰', 'sent'], ['email', '李承翰', 'sent']]);
  });
  it('代填進行中不能取消', async () => {
    await toLogin(); await flow.login(id(), 'E10234');
    const run = flow.startFill(id());
    expect(await flow.cancelApplication(id(), '')).toBe(false);
    await run;
    expect(app().status).not.toBe('cancelled');
  });
  it('欄位未通過可就地修正，轉人工後也能恢復', async () => {
    await toLogin(); await flow.login(id(), 'E10234');
    flow.armFault('validation');
    await flow.startFill(id());
    expect(app().fill?.error?.code).toBe('VALIDATION');
    await flow.escalate(id());
    expect(app().status).toBe('manual');
    await flow.returnFromManual(id());
    expect(app().status).toBe('readyConfirm');
    await flow.confirmSummary(id()); await flow.startFill(id());
    expect(app().status).toBe('draftSaved');
  });
  it('連點代填與送出只執行一次，再次代填不重複通知', async () => {
    await toLogin(); await flow.login(id(), 'E10234');
    await Promise.all([flow.startFill(id()), flow.startFill(id()), flow.startFill(id())]);
    expect(app().fill?.attempt).toBe(1);
    expect(draftCount()).toBe(3);
    await flow.confirmDocUpdate(id(), app().docRuns[0].id);
    expect(sentCount()).toBe(2);
    await flow.updateValues(id(), { desk: 'B-15' }, 'summary');
    expect(app().status).toBe('readyConfirm');
    await flow.confirmSummary(id()); await flow.startFill(id());
    await flow.confirmDocUpdate(id(), app().docRuns.at(-1)!.id);
    expect(sentCount()).toBe(2);
    expect(draftCount()).toBe(3);
    expect(app().notifications.at(-1)?.result).toBe('duplicate');
    await Promise.all([flow.submitApplication(id()), flow.submitApplication(id())]);
    expect(app().messages.filter((m) => m.card?.type === 'submitted')).toHaveLength(1);
  });
  it('修改草稿會同步其他表單，不再需要的草稿會作廢', async () => {
    await toReview(1);
    expect(await flow.saveDraftEdits(id(), { desk: 'C-09' })).toBeNull();
    expect(app().drafts.filter((d) => d.fields.some((f) => f.value === 'C-09'))).toHaveLength(2);
    expect(await flow.saveDraftEdits(id(), { desk: '九號' })).toContain('區域-編號');
    await flow.updateValues(id(), { needAdo: '否' }, 'summary');
    await flow.confirmSummary(id()); await flow.startFill(id());
    expect(draftCount()).toBe(3);
  });
  it('對話查詢不會讓流程倒退', async () => {
    await toReview();
    await flow.sendText('桌次 B-12');
    await flow.sendText('目前進度到哪');
    expect(app().status).toBe('awaitReview');
  });
  it('詢問時提供申請連結，需先取得同意時不提供', async () => {
    await toReview(2);
    await flow.sendText('給我申請連結');
    expect(app().messages.some((m) => m.card?.type === 'links')).toBe(true);
    expect(app().status).toBe('awaitReview');
    const ask = (status: 'preApproval') => services.agent.interpret('申請連結', { app: { ...app(), status }, config: published().config, evaluation: flow.evalApp(app()), configVersion: 1 });
    expect((await ask('preApproval')).card).toBeUndefined();
  });
  it('代填期間清除資料，延遲結果不會復活申請', async () => {
    await toLogin(); await flow.login(id(), 'E10234');
    const run = flow.startFill(id());
    flow.clearDemoData();
    await run;
    expect(useStore.getState().apps).toEqual({});
  });
  it('重設情境會還原外部模擬資料', async () => {
    await toReview(2);
    flow.resetScenario(id()); await settle();
    expect(draftCount()).toBe(0);
    expect((await services.document.getPage()).rows.find((r) => r.key.startsWith('V10935'))?.cells['桌次']).toBe('A-03');
    expect(app().status).toBe('needInfo');
  });
});

describe('維運設定', () => {
  const enableConsent = () => editConfig((c) => { c.rules.find((r) => r.id === 'r-consent')!.enabled = true; });
  it('申請同仁不能修改設定', () => { enableConsent(); expect(useStore.getState().working).toBeNull(); });
  it('草稿需儲存並測試才可發布，發布後影響申請，回復後恢復', async () => {
    await toLogin();
    setRole('maintainer');
    enableConsent(); publishDraft('x'); expect(published().version).toBe(1);
    saveDraft(); publishDraft('x'); expect(published().version).toBe(1);
    runPublishTest();
    expect(useStore.getState().publishTest?.cases.map((c) => c.changes.length)).toEqual([1, 1, 0]);
    expect(isPublishable(useStore.getState())).toBe(true);
    expect(app().status).toBe('awaitLogin');
    publishDraft('啟用主管同意'); await settle();
    expect(published().version).toBe(2);
    expect(app().status).toBe('preApproval');
    await flow.requestConsent(id());
    expect(app().notifications.filter((n) => n.trigger === 'preApprovalRequired').map((n) => [n.channel, n.recipientName])).toEqual([['teams', '李承翰'], ['email', '李承翰']]);
    await flow.grantConsent(id());
    expect(app().status).toBe('readyConfirm');
    rollbackTo(1);
    expect(published()).toMatchObject({ version: 3, config: useStore.getState().versions[0].config });
  });
  it('有錯誤的草稿不能發布', () => {
    setRole('maintainer');
    editConfig((c) => { c.rules[1].conditions = []; });
    saveDraft(); runPublishTest(); publishDraft('x');
    expect(published().version).toBe(1);
  });
  it('已送出的申請不受新規則影響', async () => {
    await toReview(); await flow.submitApplication(id());
    setRole('maintainer'); enableConsent(); saveDraft(); runPublishTest(); publishDraft('x'); await settle();
    expect(app().status).toBe('submitted');
    expect(app().submission?.configVersion).toBe(1);
  });
});
