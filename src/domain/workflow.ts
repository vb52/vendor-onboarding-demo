/** 申請狀態機：集中定義允許的狀態轉換，避免連點或過期操作造成錯誤狀態。 */
import { itemById } from '../config/items';
import type { Application, AppStatus, Evaluation, ItemDecision } from './types';

export const TRANSITIONS: Record<AppStatus, AppStatus[]> = {
  needInfo: ['preApproval', 'readyConfirm'],
  preApproval: ['needInfo', 'readyConfirm'],
  readyConfirm: ['needInfo', 'preApproval', 'awaitLogin'],
  awaitLogin: ['needInfo', 'preApproval', 'readyConfirm', 'filling', 'manual'],
  filling: ['draftSaved', 'fillFailed', 'awaitLogin'],
  fillFailed: ['filling', 'manual', 'needInfo', 'preApproval', 'readyConfirm'],
  draftSaved: ['awaitReview', 'needInfo', 'preApproval', 'readyConfirm'],
  awaitReview: ['submitted', 'needInfo', 'preApproval', 'readyConfirm'],
  manual: ['needInfo', 'preApproval', 'readyConfirm'],
  submitted: [],
  cancelled: [],
};
export const canMove = (from: AppStatus, to: AppStatus) => from === to || TRANSITIONS[from].includes(to);

/** 資料蒐集階段應處的狀態 */
export function collectStatus(e: Evaluation, consent: Application['consent']): AppStatus {
  if (e.missing.length) return 'needInfo';
  if (e.consentRequired && consent !== 'granted') return 'preApproval';
  return 'readyConfirm';
}
export const isEditable = (s: AppStatus) => s !== 'filling' && s !== 'submitted' && s !== 'cancelled';
/** 代填進行中不能取消，其他尚未取消的申請都可以（已送出時會撤回） */
export const canCancel = (s: AppStatus) => s !== 'filling' && s !== 'cancelled';

export const STEPS = ['蒐集資料', '確認項目', '本人登入', '代填暫存', '文件與通知', '檢查送出'] as const;
export function stepIndex(app: Application): number {
  switch (app.status) {
    case 'needInfo': return 0;
    case 'preApproval': case 'readyConfirm': return 1;
    case 'awaitLogin': return app.session ? 3 : 2;
    case 'filling': case 'fillFailed': case 'manual': return 3;
    case 'draftSaved': return 4;
    case 'awaitReview': return 5;
    case 'submitted': return 6;
    case 'cancelled': return -1;
  }
}

/** 單一申請項目的目前狀態與下一個動作 */
export function itemProgress(app: Application, d: ItemDecision): { status: string; next: string; done: boolean } {
  const p = (status: string, next: string, done = false) => ({ status, next, done });
  if (d.need === 'notNeeded') return p('免辦', '無');
  if (app.status === 'cancelled') return p('已取消', '無');
  if (d.need === 'undecided') return p('待判斷', '先補齊判斷所需資料');
  if (itemById(d.itemId)?.mode === 'manual') {
    if (app.manualDone[d.itemId]) return p('已完成', '無', true);
    if (d.itemId === 'onsite') return app.status === 'submitted' ? p('人工待辦', '進駐首日到場報到並測試門禁') : p('尚未開始', '申請送出後，於進駐首日辦理');
    return p('人工待辦', '請供應商同仁完成查核並回報');
  }
  const form = app.fill?.forms.find((f) => f.itemId === d.itemId);
  if (form?.state === 'skipped' && app.status !== 'needInfo' && app.status !== 'readyConfirm' && app.status !== 'preApproval') return p('已跳過代填', '由申請連結自行填寫並送出');
  switch (app.status) {
    case 'submitted': return p('已由本人送出', '等候既有簽核', true);
    case 'manual': return p(form?.state === 'saved' ? '已暫存' : '需要人工處理', '由維運窗口協助');
    case 'filling': return form?.state === 'saved' ? p('已暫存', '等待其他項目') : p(!form || form.state === 'pending' ? '排隊中' : '代填中', '等待代填完成');
    case 'fillFailed': return form?.state === 'saved' ? p('已暫存', '重試其他項目') : p('代填未完成', '重試或轉人工處理');
    case 'draftSaved': case 'awaitReview': return p('已暫存', '本人檢查後送出');
    case 'awaitLogin': return app.session ? p('待代填', '繼續代填') : p('待本人登入', '開啟申請系統登入');
    case 'needInfo': return p('待補資料', '補齊欄位與附件');
    case 'preApproval': return p('待主管同意', '取得主管同意');
    case 'readyConfirm': return p('待確認', '確認申請摘要');
  }
}
