/**
 * 服務介面。正式導入時以相同介面實作 Copilot、Power Automate、Confluence 與通知連接器，
 * 再於 services/index.ts 替換，畫面與流程程式不需要修改。
 */
import type { AppConfig, Channel, ConfluenceConfig, FlowEvent, FormConfig, NotificationConfig, SystemConfig } from '../domain/configSchema';
import type { TokenContext } from '../domain/template';
import type { Application, Attachment, Card, DocPreview, Evaluation, FieldValues, FillFormProgress, PortalDraft, SentNotification, ServiceError } from '../domain/types';

export type Result<T> = { ok: true; data: T } | { ok: false; error: ServiceError };

export interface AgentContext { app: Application; config: AppConfig; evaluation: Evaluation; configVersion: number }
export interface AgentReply {
  /** 從文字中辨識出的欄位值 */
  updates: FieldValues;
  /** 不涉及欄位更新時的回覆 */
  reply?: string;
  /** 隨回覆附上的操作卡 */
  card?: Card;
}
export interface AgentService {
  interpret(text: string, ctx: AgentContext): Promise<AgentReply>;
  /** 依目前狀態決定要說的話與要顯示的操作卡 */
  nextPrompt(ctx: AgentContext): Promise<{ text: string; card?: Card }[]>;
}

export interface UploadService {
  upload(file: { name: string; sizeKb: number }, rule: { extensions: string[]; maxSizeMb: number }): Promise<Result<Pick<Attachment, 'name' | 'sizeKb'>>>;
}

export interface FillRequest {
  applicationId: string;
  forms: { system: SystemConfig; form: FormConfig }[];
  values: FieldValues;
  /** 申請人選擇跳過的表單：不代填、不建立草稿 */
  skipFormIds?: string[];
}
export interface FormFillService {
  /** 本人於申請系統登入。只接收員編，不處理密碼。 */
  login(employeeId: string): Promise<Result<{ employeeId: string; name: string }>>;
  /** 代填並暫存。相同申請與表單只會有一份草稿，重試時沿用。 */
  fill(req: FillRequest, onProgress: (forms: FillFormProgress[]) => void): Promise<Result<PortalDraft[]>>;
  /** 本人在草稿視窗修改後儲存 */
  saveDraft(req: FillRequest): Promise<Result<PortalDraft[]>>;
  /** 僅由申請人的明確操作觸發 */
  submit(applicationId: string): Promise<Result<Record<string, string>>>;
  /** 代填進行中跳過某張表單。尚未開始或正在填寫的表單停止處理，不建立草稿。 */
  skip(applicationId: string, formId: string): void;
  /** 申請人取消申請：作廢暫存草稿；已送出的申請單向申請系統撤回。回傳撤回的申請單號。 */
  cancel(applicationId: string): Promise<Result<string[]>>;
}

export interface DocumentRequest { applicationId: string; rowKey: string; config: ConfluenceConfig; tokens: TokenContext; event: FlowEvent }
export interface RosterRow { key: string; applicationId?: string; cells: Record<string, string>; note?: string }
export interface RosterPage { version: number; rows: RosterRow[] }
export interface DocumentService {
  preview(req: DocumentRequest): Promise<DocPreview>;
  update(req: DocumentRequest): Promise<Result<{ pageVersion: number; url: string; updatedAt: string }>>;
  getPage(): Promise<RosterPage>;
}

export interface NotificationRequest {
  applicationId: string;
  template: NotificationConfig;
  channel: Channel;
  recipient: { name: string; address: string };
  tokens: TokenContext;
  reason: string;
}
export interface NotificationService { send(req: NotificationRequest): Promise<SentNotification> }

export interface Services {
  agent: AgentService;
  upload: UploadService;
  formFill: FormFillService;
  document: DocumentService;
  notification: NotificationService;
}
