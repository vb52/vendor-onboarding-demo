import type { AppStatus, FaultType, ItemNeed } from '../domain/types';
import type { Channel, Condition, FieldGroup, FieldType, FlowEvent, NotificationTrigger } from '../domain/configSchema';

export const STATUS_LABEL: Record<AppStatus, string> = {
  needInfo: '待補資料', preApproval: '待主管同意', readyConfirm: '待確認摘要', awaitLogin: '待本人登入',
  filling: '代填中', fillFailed: '代填未完成', draftSaved: '已暫存', awaitReview: '待本人檢查',
  submitted: '已由本人送出', manual: '需要人工處理', cancelled: '已取消',
};
export const STATUS_NEXT: Record<AppStatus, string> = {
  needInfo: '補齊缺少的欄位或附件', preApproval: '取得主管同意', readyConfirm: '確認申請摘要', awaitLogin: '登入申請系統',
  filling: '等待代填完成', fillFailed: '重試或轉人工處理', draftSaved: '確認文件更新內容', awaitReview: '檢查草稿後到申請系統送出',
  submitted: '等候既有簽核流程', manual: '由維運窗口協助處理', cancelled: '無',
};
export const NEED_LABEL: Record<ItemNeed, string> = { needed: '需要辦理', notNeeded: '不需辦理', undecided: '待判斷' };
export const GROUP_LABEL: Record<FieldGroup, string> = {
  vendor: '供應商與進駐人員', period: '期間與座位', needs: '設備與權限', applicant: '申請人與主管', files: '附件',
};
export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: '文字', email: 'Email', phone: '電話', date: '日期', select: '選項', boolean: '是／否', file: '附件',
};
export const OP_LABEL: Record<Condition['op'], string> = { eq: '等於', neq: '不等於', filled: '已填寫', empty: '尚未填寫' };
export const CHANNEL_LABEL: Record<Channel, string> = { teams: 'Teams', email: 'Email' };
export const TRIGGER_LABEL: Record<NotificationTrigger, string> = {
  preApprovalRequired: '申請前需先取得主管同意時',
  draftSaved: '暫存完成後（文件步驟處理完畢）',
  submitted: '申請人自行送出後',
  cancelled: '已送出的申請被取消後',
};
export const EVENT_LABEL: Record<FlowEvent, string> = { draftSaved: '暫存完成後', submitted: '申請人自行送出後' };
export const RECIPIENT_LABEL = { applicant: '申請人本人', manager: '申請人填寫的主管', vendorPerson: '供應商進駐人員', fixed: '固定信箱' } as const;
export const FAULT_LABEL: Record<FaultType, string> = {
  none: '正常執行', loginTimeout: '登入逾時', validation: '必填欄位未通過', saveFailure: '暫存失敗',
};
/** 可用於文件與通知範本的系統變數 */
export const SYSTEM_TOKENS: Record<string, string> = {
  $status: '申請狀態', $period: '進駐期間', $items: '辦理項目', $applicationNo: '申請編號', $draftNos: '草稿編號', $today: '今天日期',
};
