import { PEOPLE } from '../../config/people';
import type { FillFormProgress, PortalDraft, ServiceError } from '../../domain/types';
import { valueText } from '../../domain/values';
import type { FillRequest, FormFillService } from '../types';
import { backend, faults, wait } from './backend';

const keyOf = (appId: string, formId: string) => `${appId}:${formId}`;
/** 代填進行中被跳過的表單，依申請分組 */
const skipping = new Map<string, Set<string>>();
const isSkipped = (appId: string, formId: string) => !!skipping.get(appId)?.has(formId);

/** 申請系統自身的欄位檢查，與前端檢查分開 */
function portalReject(fieldId: string, target: string, value: string): string | null {
  if (!value) return `申請系統回覆：「${target}」為必填`;
  if (fieldId === 'desk' && !/^[A-Z]-\d{2}$/.test(value)) return `申請系統回覆：「${target}」需為「區域-編號」格式，例如 B-12`;
  return null;
}

function upsertDraft(req: FillRequest, index: number): { draft: PortalDraft; reused: boolean } {
  const { form, system } = req.forms[index];
  const key = keyOf(req.applicationId, form.id);
  const existing = backend.read().drafts[key];
  const draft: PortalDraft = {
    draftNo: existing?.draftNo ?? backend.nextNo('DRF'),
    applicationId: req.applicationId, formId: form.id, itemId: form.itemId, formName: form.name, systemName: system.name,
    fields: form.mappings.map((m) => ({ fieldId: m.fieldId, target: m.target, value: valueText(req.values[m.fieldId]) })),
    revision: (existing?.revision ?? 0) + 1, savedAt: new Date().toISOString(),
  };
  backend.write((d) => { d.drafts[key] = draft; });
  return { draft, reused: !!existing };
}

/** 條件變更後不再需要、或已跳過的草稿要作廢，避免一併送出 */
function dropUnneeded(req: FillRequest) {
  const skip = new Set(req.skipFormIds);
  const keep = new Set(req.forms.filter((f) => !skip.has(f.form.id)).map((f) => keyOf(req.applicationId, f.form.id)));
  backend.write((d) => {
    for (const k of Object.keys(d.drafts)) if (k.startsWith(`${req.applicationId}:`) && !keep.has(k)) delete d.drafts[k];
  });
}

export const mockFormFill: FormFillService = {
  async login(employeeId) {
    await wait(900);
    if (faults.consume('loginTimeout')) return { ok: false, error: { code: 'LOGIN_TIMEOUT', message: '登入逾時，申請系統未在時限內回應。' } };
    const me = PEOPLE.applicant;
    if (employeeId.trim().toUpperCase() !== me.employeeId) return { ok: false, error: { code: 'IDENTITY', message: `查無此示範員編，請使用 ${me.employeeId}。` } };
    return { ok: true, data: { employeeId: me.employeeId, name: me.name } };
  },

  async fill(req, onProgress) {
    const progress: FillFormProgress[] = req.forms.map(({ system, form }) => ({
      formId: form.id, itemId: form.itemId, formName: form.name, systemName: system.name, state: 'pending',
      fields: form.mappings.map((m) => ({ fieldId: m.fieldId, target: m.target, value: valueText(req.values[m.fieldId]), state: 'pending' })),
    }));
    const emit = () => onProgress(structuredClone(progress));
    const fail = (i: number, error: ServiceError) => {
      progress[i].state = 'failed'; emit();
      return { ok: false as const, error: { ...error, formId: progress[i].formId } };
    };
    skipping.set(req.applicationId, new Set(req.skipFormIds));
    const skipped = (i: number) => {
      if (!isSkipped(req.applicationId, progress[i].formId)) return false;
      progress[i].state = 'skipped';
      for (const f of progress[i].fields) if (f.state !== 'done') f.state = 'pending';
      emit();
      return true;
    };
    dropUnneeded(req);
    for (let i = 0; i < progress.length; i++) if (isSkipped(req.applicationId, progress[i].formId)) progress[i].state = 'skipped';
    emit();

    const drafts: PortalDraft[] = [];
    for (let i = 0; i < progress.length; i++) {
      const form = progress[i];
      if (skipped(i)) continue;
      form.state = 'filling';
      let stop = false;
      for (const f of form.fields) {
        if (skipped(i)) { stop = true; break; }
        f.state = 'filling'; emit(); await wait(170);
        if (skipped(i)) { stop = true; break; }
        const isLast = f === form.fields[form.fields.length - 1];
        const reason = portalReject(f.fieldId, f.target, f.value)
          ?? (isLast && faults.consume('validation') ? `申請系統回覆：「${f.target}」未通過必填檢查，請重新確認` : null);
        if (reason) { f.state = 'error'; return fail(i, { code: 'VALIDATION', message: reason, fieldId: f.fieldId }); }
        f.state = 'done'; emit();
      }
      if (stop) continue;
      form.state = 'saving'; emit(); await wait(500);
      if (skipped(i)) continue;
      // 在最後一張表單失敗，前面已存的草稿可用來展示重試不重複建立
      if (i === progress.length - 1 && faults.consume('saveFailure')) return fail(i, { code: 'SAVE_FAILED', message: '申請系統暫存失敗，伺服器未回覆草稿編號。' });
      const { draft, reused } = upsertDraft(req, i);
      drafts.push(draft);
      Object.assign(form, { state: 'saved', draftNo: draft.draftNo, reused });
      emit();
    }
    skipping.delete(req.applicationId);
    return { ok: true, data: drafts };
  },

  async cancel(applicationId) {
    await wait(700);
    const withdrawn = Object.values(backend.read().receipts[applicationId] ?? {});
    backend.write((d) => {
      for (const k of Object.keys(d.drafts)) if (k.startsWith(`${applicationId}:`)) delete d.drafts[k];
      delete d.receipts[applicationId];
    });
    return { ok: true, data: withdrawn };
  },

  skip(applicationId, formId) {
    skipping.get(applicationId)?.add(formId);
    backend.write((d) => { delete d.drafts[keyOf(applicationId, formId)]; });
  },

  async saveDraft(req) {
    await wait(500);
    const skip = new Set(req.skipFormIds);
    const forms = req.forms.filter((f) => !skip.has(f.form.id));
    for (const { form } of forms) for (const m of form.mappings) {
      const reason = portalReject(m.fieldId, m.target, valueText(req.values[m.fieldId]));
      if (reason) return { ok: false, error: { code: 'VALIDATION', message: reason, fieldId: m.fieldId, formId: form.id } };
    }
    return { ok: true, data: forms.map(({ form }) => upsertDraft(req, req.forms.findIndex((f) => f.form.id === form.id)).draft) };
  },

  async submit(applicationId) {
    await wait(900);
    const done = backend.read().receipts[applicationId];
    if (done) return { ok: true, data: done };
    const drafts = Object.values(backend.read().drafts).filter((d) => d.applicationId === applicationId);
    if (!drafts.length) return { ok: false, error: { code: 'NOT_FOUND', message: '申請系統找不到草稿，請重新代填。' } };
    const receipts = Object.fromEntries(drafts.map((d) => [d.formId, d.draftNo.replace('DRF', 'REQ')]));
    backend.write((d) => { d.receipts[applicationId] = receipts; });
    return { ok: true, data: receipts };
  },
};
