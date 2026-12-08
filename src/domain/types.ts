import type { Channel, FlowEvent, NotificationTrigger } from './configSchema';

export type Role = 'applicant' | 'maintainer';
export type PageId = 'workspace' | 'applications' | 'maintenance' | 'audit';

export interface Attachment {
  id: string;
  name: string;
  sizeKb: number;
  status: 'uploading' | 'done' | 'failed';
  error?: string;
}
export type FieldValue = string | Attachment[];
export type FieldValues = Record<string, FieldValue | undefined>;

export type ItemId = 'onboarding' | 'account' | 'access' | 'ado' | 'securityCheck' | 'onsite';
export interface ItemDef {
  id: ItemId;
  name: string;
  /** auto：由代填流程處理；manual：需人員辦理，只提供待辦提醒 */
  mode: 'auto' | 'manual';
  description: string;
  owner: string;
}

export type ItemNeed = 'needed' | 'notNeeded' | 'undecided';
export interface ItemDecision {
  itemId: ItemId;
  need: ItemNeed;
  reason: string;
  ruleNames: string[];
}

export interface MissingEntry {
  fieldId: string;
  kind: 'missing' | 'invalid';
  message: string;
}

export interface Evaluation {
  items: ItemDecision[];
  /** 依欄位設定順序排列，目前應顯示的欄位 */
  visibleFieldIds: string[];
  requiredFieldIds: string[];
  missing: MissingEntry[];
  consentRequired: boolean;
  consentReason: string;
}

export type AppStatus =
  | 'needInfo' | 'preApproval' | 'readyConfirm' | 'awaitLogin' | 'filling' | 'fillFailed'
  | 'draftSaved' | 'awaitReview' | 'submitted' | 'manual' | 'cancelled';

export type FaultType = 'none' | 'loginTimeout' | 'validation' | 'saveFailure';
export interface ServiceError {
  code: 'LOGIN_TIMEOUT' | 'IDENTITY' | 'VALIDATION' | 'SAVE_FAILED' | 'NOT_FOUND' | 'UNEXPECTED';
  message: string;
  fieldId?: string;
  formId?: string;
}

export interface FillFormProgress {
  formId: string;
  itemId: string;
  formName: string;
  systemName: string;
  fields: { fieldId: string; target: string; value: string; state: 'pending' | 'filling' | 'done' | 'error' }[];
  state: 'pending' | 'filling' | 'saving' | 'saved' | 'failed' | 'skipped';
  draftNo?: string;
  /** 重試時沿用既有草稿 */
  reused?: boolean;
}
export interface FillRun { attempt: number; forms: FillFormProgress[]; error?: ServiceError }

export interface PortalDraft {
  draftNo: string;
  applicationId: string;
  formId: string;
  itemId: string;
  formName: string;
  systemName: string;
  fields: { fieldId: string; target: string; value: string }[];
  revision: number;
  savedAt: string;
}

export interface DocChange { column: string; before: string; after: string; changed: boolean }
export interface DocPreview { isNew: boolean; pageVersion: number; changes: DocChange[]; summary: string }
export interface DocRun {
  id: string;
  event: FlowEvent;
  phase: 'pending' | 'updating' | 'done' | 'failed' | 'skipped' | 'superseded' | 'unchanged';
  pageTitle: string;
  preview: DocPreview;
  result?: { pageVersion: number; url: string; updatedAt: string };
  error?: string;
}

export interface SentNotification {
  id: string;
  templateId: string;
  templateName: string;
  trigger: NotificationTrigger;
  channel: Channel;
  recipientName: string;
  recipientAddress: string;
  subject: string;
  body: string;
  reason: string;
  result: 'sent' | 'duplicate' | 'failed';
  sentAt: string;
  error?: string;
}

export type Card =
  | { type: 'collect'; group: string; fieldIds: string[] }
  | { type: 'items' }
  | { type: 'consent' }
  | { type: 'confirm' }
  | { type: 'links' }
  | { type: 'login' }
  | { type: 'fill' }
  | { type: 'doc'; runId: string }
  | { type: 'notify'; ids: string[] }
  | { type: 'review' }
  | { type: 'submitted' }
  | { type: 'manual' }
  | { type: 'cancelled' };

export interface Message {
  id: string;
  ts: string;
  from: 'agent' | 'user';
  text: string;
  card?: Card;
  /** 依目前資料自動產生的提示。資料再變更時可被新提示取代，避免對話洗版。 */
  prompt?: boolean;
}

export interface Application {
  id: string;
  no: string;
  scenarioId?: string;
  createdAt: string;
  updatedAt: string;
  status: AppStatus;
  values: FieldValues;
  messages: Message[];
  consent: 'none' | 'requested' | 'granted';
  session?: { employeeId: string; name: string; at: string };
  loginError?: ServiceError;
  fill?: FillRun;
  /** 申請人選擇跳過代填、改由申請系統自行填寫的表單 */
  skippedForms?: string[];
  drafts: PortalDraft[];
  docRuns: DocRun[];
  notifications: SentNotification[];
  manualDone: Partial<Record<ItemId, boolean>>;
  manualTicket?: string;
  /** 上次判斷結果指紋，用來偵測規則或資料改變 */
  signature: string;
  /** 送出當下的判斷結果。送出後即使規則改版也不變動。 */
  submission?: { at: string; by: string; configVersion: number; receipts: Record<string, string>; evaluation: Evaluation };
  /** 申請人取消申請。已送出時一併撤回申請單。 */
  cancellation?: { at: string; by: string; reason: string; fromStatus: AppStatus; withdrawn: string[] };
}

export interface AuditEntry {
  id: string;
  ts: string;
  actor: string;
  role: Role;
  action: string;
  result: 'success' | 'failed' | 'info';
  detail: string;
  error?: string;
  applicationNo?: string;
}
