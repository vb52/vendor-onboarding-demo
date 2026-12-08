/**
 * 維運設定的唯一格式定義。
 * 型別由 schema 推導，JSON 匯入也用同一份 schema 驗證，避免兩邊不一致。
 */
import { z } from 'zod';

export const fieldTypes = ['text', 'email', 'phone', 'date', 'select', 'boolean', 'file'] as const;
export const fieldGroups = ['vendor', 'period', 'needs', 'applicant', 'files'] as const;
export const conditionOps = ['eq', 'neq', 'filled', 'empty'] as const;
export const flowEvents = ['draftSaved', 'submitted'] as const;
export const notificationTriggers = ['preApprovalRequired', 'draftSaved', 'submitted', 'cancelled'] as const;
export const recipientTypes = ['applicant', 'manager', 'vendorPerson', 'fixed'] as const;
export const channels = ['teams', 'email'] as const;

const id = z.string().min(1);

export const fieldSchema = z.object({
  id: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, '欄位代碼須以英文字母開頭，僅能包含英數字與底線'),
  label: z.string(),
  type: z.enum(fieldTypes),
  group: z.enum(fieldGroups),
  /** always：一律顯示；byRule：只有規則要求時才顯示 */
  visibility: z.enum(['always', 'byRule']),
  required: z.boolean(),
  help: z.string(),
  options: z.array(z.string()),
  /** 附件要求，僅 type = file 時使用 */
  file: z.object({ extensions: z.array(z.string()), maxSizeMb: z.number().positive() }).optional(),
});

export const conditionSchema = z.object({
  fieldId: z.string(),
  op: z.enum(conditionOps),
  value: z.string(),
});

export const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('addItem'), itemId: z.string() }),
  z.object({ type: z.literal('skipItem'), itemId: z.string() }),
  z.object({ type: z.literal('requireField'), fieldId: z.string() }),
  z.object({ type: z.literal('requireConsent') }),
]);

export const ruleSchema = z.object({
  id,
  name: z.string(),
  enabled: z.boolean(),
  /** always：每件申請都成立；all：全部條件成立；any：任一條件成立 */
  match: z.enum(['always', 'all', 'any']),
  conditions: z.array(conditionSchema),
  actions: z.array(actionSchema),
});

export const formSchema = z.object({
  id,
  itemId: z.string(),
  name: z.string(),
  /** Power Automate 流程識別碼 */
  flowId: z.string(),
  /** 申請頁連結，未設定時使用系統登入網址 */
  applyUrl: z.string().optional(),
  mappings: z.array(z.object({
    fieldId: z.string(),
    target: z.string(),
    /** 畫面定位，由技術維運人員調整 */
    locator: z.string(),
  })),
});

export const systemSchema = z.object({
  id,
  name: z.string(),
  loginUrl: z.url('登入網址格式不正確'),
  technical: z.object({ loginMethod: z.string(), runtime: z.string(), timeoutSeconds: z.number() }),
  forms: z.array(formSchema),
});

export const confluenceSchema = z.object({
  space: z.string(),
  pageTitle: z.string(),
  pageUrl: z.url('文件網址格式不正確'),
  triggers: z.array(z.enum(flowEvents)),
  /** source 為欄位代碼，或以 $ 開頭的系統變數 */
  mappings: z.array(z.object({ column: z.string(), source: z.string() })),
  template: z.string(),
});

export const notificationSchema = z.object({
  id,
  name: z.string(),
  enabled: z.boolean(),
  channels: z.array(z.enum(channels)),
  recipient: z.object({ type: z.enum(recipientTypes), value: z.string() }),
  trigger: z.enum(notificationTriggers),
  subject: z.string(),
  body: z.string(),
});

export const configSchema = z.object({
  schemaVersion: z.literal(1),
  fields: z.array(fieldSchema).min(1),
  rules: z.array(ruleSchema),
  systems: z.array(systemSchema).min(1),
  confluence: confluenceSchema,
  notifications: z.array(notificationSchema),
});

export type FieldDef = z.infer<typeof fieldSchema>;
export type FieldType = FieldDef['type'];
export type FieldGroup = FieldDef['group'];
export type Condition = z.infer<typeof conditionSchema>;
export type RuleAction = z.infer<typeof actionSchema>;
export type Rule = z.infer<typeof ruleSchema>;
export type FormConfig = z.infer<typeof formSchema>;
export type SystemConfig = z.infer<typeof systemSchema>;
export type ConfluenceConfig = z.infer<typeof confluenceSchema>;
export type NotificationConfig = z.infer<typeof notificationSchema>;
export type NotificationTrigger = NotificationConfig['trigger'];
export type Channel = (typeof channels)[number];
export type FlowEvent = (typeof flowEvents)[number];
export type AppConfig = z.infer<typeof configSchema>;
