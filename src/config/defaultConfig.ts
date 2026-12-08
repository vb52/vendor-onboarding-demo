/**
 * 預設維運設定（v1）。欄位、規則、映射與通知範本都集中在這裡。
 * 規則皆為「示範規則」，需由客戶確認後調整。
 */
import type { AppConfig, FieldDef } from '../domain/configSchema';

const field = (f: Pick<FieldDef, 'id' | 'label' | 'type' | 'group'> & Partial<FieldDef>): FieldDef => ({
  visibility: 'always', required: true, help: '', options: [], ...f,
});
const map = (fieldId: string, target: string, locator: string) => ({ fieldId, target, locator });

const person = [
  map('vendorName', '廠商名稱', '#txtVendorName'),
  map('vendorCode', '廠商代碼', '#txtVendorCode'),
  map('personName', '人員姓名', '#txtPersonName'),
];
const period = [map('startDate', '起始日', 'input[name="dateFrom"]'), map('endDate', '結束日', 'input[name="dateTo"]')];

/** 畫面與服務直接使用的欄位，不可刪除或更改代碼 */
export const CORE_FIELD_IDS = [
  'vendorName', 'vendorCode', 'personName', 'personEmail', 'startDate', 'endDate', 'desk', 'applicantName', 'applicantId', 'manager', 'managerEmail',
];

export const DEFAULT_CONFIG: AppConfig = {
  schemaVersion: 1,
  fields: [
    field({ id: 'vendorName', label: '供應商名稱', type: 'text', group: 'vendor' }),
    field({ id: 'vendorCode', label: 'Vendor Code', type: 'text', group: 'vendor', help: '例如 V20418，可在合約首頁找到' }),
    field({ id: 'personName', label: '進駐人員姓名', type: 'text', group: 'vendor' }),
    field({ id: 'personEmail', label: '進駐人員 Email', type: 'email', group: 'vendor' }),
    field({ id: 'personPhone', label: '進駐人員電話', type: 'phone', group: 'vendor' }),
    field({ id: 'startDate', label: '進駐起日', type: 'date', group: 'period' }),
    field({ id: 'endDate', label: '進駐迄日', type: 'date', group: 'period' }),
    field({ id: 'desk', label: '廠商區桌次', type: 'text', group: 'period', help: '格式為「區域-編號」，例如 B-12' }),
    field({ id: 'deviceType', label: '設備類型', type: 'select', group: 'needs', options: ['行內電腦', '供應商自有設備'] }),
    field({ id: 'hasAccount', label: '是否已有廠商帳號', type: 'boolean', group: 'needs', help: '選「否」會加入電腦帳號申請與需求單' }),
    field({ id: 'needAccess', label: '是否需要門禁', type: 'boolean', group: 'needs' }),
    field({ id: 'needAdo', label: '是否需要 ADO', type: 'boolean', group: 'needs' }),
    field({ id: 'adoOrg', label: 'ADO 組織', type: 'text', group: 'needs', visibility: 'byRule', required: false, help: '例如 corp-ado' }),
    field({ id: 'adoProject', label: 'ADO 專案', type: 'text', group: 'needs', visibility: 'byRule', required: false, help: '例如 mobile-app' }),
    field({ id: 'adoAccount', label: 'ADO 帳號', type: 'text', group: 'needs', visibility: 'byRule', required: false, help: '尚無帳號時填「新申請」' }),
    field({ id: 'applicantName', label: '內部申請人姓名', type: 'text', group: 'applicant' }),
    field({ id: 'applicantId', label: '申請人員編', type: 'text', group: 'applicant' }),
    field({ id: 'department', label: '申請部門', type: 'select', group: 'applicant', options: ['數位金融處', '資訊處', '作業管理處', '風險管理處'] }),
    field({ id: 'manager', label: '核准主管', type: 'text', group: 'applicant' }),
    field({ id: 'managerEmail', label: '主管 Email', type: 'email', group: 'applicant' }),
    field({ id: 'consentLetter', label: '同意信', type: 'file', group: 'files', help: '供應商已簽署的進駐同意信', file: { extensions: ['pdf', 'docx'], maxSizeMb: 10 } }),
    field({ id: 'requestForm', label: '需求單', type: 'file', group: 'files', visibility: 'byRule', required: false, help: '需要新申請廠商帳號時檢附', file: { extensions: ['pdf', 'docx', 'xlsx'], maxSizeMb: 10 } }),
    field({ id: 'accessForm', label: '門禁權限申請表', type: 'file', group: 'files', visibility: 'byRule', required: false, help: '需要門禁時檢附', file: { extensions: ['pdf', 'docx', 'xlsx'], maxSizeMb: 10 } }),
    field({ id: 'accessFormV1', label: '門禁申請表_V1.0', type: 'file', group: 'files', visibility: 'byRule', required: false, help: '需要門禁時檢附，請使用最新版', file: { extensions: ['pdf', 'docx', 'xlsx'], maxSizeMb: 10 } }),
    field({ id: 'adoForm', label: 'ADO組織人員申請表', type: 'file', group: 'files', visibility: 'byRule', required: false, help: '需要 ADO 時檢附', file: { extensions: ['pdf', 'docx', 'xlsx'], maxSizeMb: 10 } }),
    field({ id: 'pcaCert', label: 'PCAcert 憑證', type: 'file', group: 'files', visibility: 'byRule', required: false, help: '使用供應商自有設備時檢附，請勿提供私鑰', file: { extensions: ['cer', 'crt', 'pdf'], maxSizeMb: 10 } }),
    field({ id: 'securityForm', label: '進駐(遠距)廠商查核檢核表', type: 'file', group: 'files', visibility: 'byRule', required: false, help: '資安自行查核使用，由供應商同仁填寫', file: { extensions: ['pdf', 'xlsx'], maxSizeMb: 10 } }),
    field({ id: 'trainingProof', label: '社交工程演練教育訓練證明', type: 'file', group: 'files', visibility: 'byRule', required: false, help: '資安自行查核使用', file: { extensions: ['pdf', 'png', 'jpg'], maxSizeMb: 10 } }),
  ],
  rules: [
    { id: 'r-base', name: '基本進駐項目', enabled: true, match: 'always', conditions: [], actions: [{ type: 'addItem', itemId: 'onboarding' }, { type: 'addItem', itemId: 'onsite' }] },
    { id: 'r-account', name: '沒有廠商帳號時需申請', enabled: true, match: 'all', conditions: [{ fieldId: 'hasAccount', op: 'eq', value: '否' }], actions: [{ type: 'addItem', itemId: 'account' }, { type: 'requireField', fieldId: 'requestForm' }] },
    { id: 'r-access', name: '需要門禁權限', enabled: true, match: 'all', conditions: [{ fieldId: 'needAccess', op: 'eq', value: '是' }], actions: [{ type: 'addItem', itemId: 'access' }, { type: 'requireField', fieldId: 'accessForm' }, { type: 'requireField', fieldId: 'accessFormV1' }] },
    { id: 'r-ado', name: '需要 ADO 權限', enabled: true, match: 'all', conditions: [{ fieldId: 'needAdo', op: 'eq', value: '是' }], actions: [{ type: 'addItem', itemId: 'ado' }, { type: 'requireField', fieldId: 'adoOrg' }, { type: 'requireField', fieldId: 'adoProject' }, { type: 'requireField', fieldId: 'adoAccount' }, { type: 'requireField', fieldId: 'adoForm' }] },
    { id: 'r-device', name: '自有設備需檢附憑證', enabled: true, match: 'all', conditions: [{ fieldId: 'deviceType', op: 'eq', value: '供應商自有設備' }], actions: [{ type: 'requireField', fieldId: 'pcaCert' }] },
    { id: 'r-security', name: '資安自行查核', enabled: true, match: 'always', conditions: [], actions: [{ type: 'addItem', itemId: 'securityCheck' }, { type: 'requireField', fieldId: 'securityForm' }, { type: 'requireField', fieldId: 'trainingProof' }] },
    { id: 'r-consent', name: '申請前需先取得主管同意', enabled: false, match: 'all', conditions: [{ fieldId: 'hasAccount', op: 'eq', value: '否' }], actions: [{ type: 'requireConsent' }] },
  ],
  systems: [
    {
      id: 'portal', name: '行政申請平台', loginUrl: 'https://portal.example.com/login',
      technical: { loginMethod: '員編登入，驗證由本人完成', runtime: '申請人電腦上的 Power Automate 桌面流程（示範）', timeoutSeconds: 120 },
      forms: [
        { id: 'f-onboarding', itemId: 'onboarding', name: 'ISO 單（進駐申請）', flowId: 'PA-VENDOR-001', applyUrl: 'https://portal.example.com/apply/iso', mappings: [...person, map('personPhone', '聯絡電話', '#txtMobile'), ...period, map('desk', '座位編號', '#ddlSeat'), map('consentLetter', '同意信', '#fileConsent'), map('department', '申請單位', '#ddlDept'), map('manager', '核准主管', '#txtApprover')] },
        { id: 'f-account', itemId: 'account', name: '電腦帳號申請單', flowId: 'PA-VENDOR-002', applyUrl: 'https://portal.example.com/apply/account', mappings: [map('personName', '使用者姓名', '#userName'), map('personEmail', '通知信箱', '#userMail'), map('deviceType', '使用設備', '#deviceType'), map('requestForm', '需求單', '#fileRequest'), map('endDate', '帳號到期日', '#expireOn')] },
        { id: 'f-access', itemId: 'access', name: '門禁權限申請單', flowId: 'PA-VENDOR-003', applyUrl: 'https://portal.example.com/apply/access', mappings: [map('personName', '持卡人', '#holder'), ...period, map('accessForm', '門禁權限申請表', '#fileAccess'), map('accessFormV1', '門禁申請表_V1.0', '#fileAccessV1'), map('desk', '通行區域座位', '#zoneSeat')] },
      ],
    },
    {
      id: 'devportal', name: '開發平台權限系統', loginUrl: 'https://dev-access.example.com/login',
      technical: { loginMethod: '沿用行政申請平台的登入狀態', runtime: '申請人電腦上的 Power Automate 桌面流程（示範）', timeoutSeconds: 120 },
      forms: [
        { id: 'f-ado', itemId: 'ado', name: 'ADO 權限申請單', flowId: 'PA-VENDOR-004', applyUrl: 'https://dev-access.example.com/apply/corp-ado', mappings: [map('personName', '成員姓名', '[data-field="member"]'), map('personEmail', '成員信箱', '[data-field="mail"]'), map('adoOrg', '組織', '[data-field="org"]'), map('adoProject', '專案', '[data-field="project"]'), map('adoAccount', 'ADO 帳號', '[data-field="account"]'), map('adoForm', 'ADO組織人員申請表', '[data-field="file"]'), map('endDate', '權限到期日', '[data-field="until"]')] },
      ],
    },
  ],
  confluence: {
    space: '供應商管理', pageTitle: '供應商進駐人員名冊', pageUrl: 'https://wiki.example.com/vendor/roster',
    triggers: ['draftSaved', 'submitted'],
    mappings: [
      { column: '供應商', source: 'vendorName' }, { column: '進駐人員', source: 'personName' }, { column: '進駐期間', source: '$period' },
      { column: '桌次', source: 'desk' }, { column: '申請狀態', source: '$status' },
    ],
    template: '{{vendorName}} {{personName}} 預定於 {{$period}} 進駐，座位 {{desk}}。辦理項目：{{$items}}。目前狀態：{{$status}}。',
  },
  notifications: [
    { id: 'n-draft', name: '暫存完成，提醒申請人檢查', enabled: true, channels: ['teams', 'email'], recipient: { type: 'applicant', value: '' }, trigger: 'draftSaved', subject: '{{personName}} 的進駐申請已暫存，請檢查後送出', body: '{{applicantName}} 您好：\n\n{{vendorName}} {{personName}} 的申請資料已代填並暫存，草稿編號 {{$draftNos}}。\n\n請開啟草稿確認內容，需要時可直接修改，確認後由您本人送出。' },
    { id: 'n-approve', name: '提醒主管依既有流程核准', enabled: true, channels: ['email', 'teams'], recipient: { type: 'manager', value: '' }, trigger: 'submitted', subject: '請核准 {{vendorName}} {{personName}} 的進駐申請', body: '{{manager}} 您好：\n\n{{applicantName}} 已送出 {{vendorName}} {{personName}} 的進駐申請。\n進駐期間：{{$period}}\n辦理項目：{{$items}}\n\n請依既有簽核流程登入申請系統審閱。\n\n本通知由 Power Automate 代 {{applicantName}} 發送。' },
    { id: 'n-cancel', name: '申請取消，通知主管', enabled: true, channels: ['teams', 'email'], recipient: { type: 'manager', value: '' }, trigger: 'cancelled', subject: '{{vendorName}} {{personName}} 的進駐申請已取消', body: '{{manager}} 您好：\n\n{{applicantName}} 已取消 {{vendorName}} {{personName}} 的進駐申請（{{$applicationNo}}），送出的申請單已向申請系統撤回，不需再簽核。\n\n本通知由 Power Automate 代 {{applicantName}} 發送。' },
    { id: 'n-consent', name: '申請前徵詢主管同意', enabled: true, channels: ['teams', 'email'], recipient: { type: 'manager', value: '' }, trigger: 'preApprovalRequired', subject: '想先請您同意 {{personName}} 的進駐安排', body: '{{manager}} 您好：\n\n{{applicantName}} 準備為 {{vendorName}} {{personName}} 辦理進駐，期間為 {{$period}}。\n\n依規定需先取得您的同意，再進入申請系統填寫。\n\n本通知由 Power Automate 代 {{applicantName}} 發送。' },
  ],
};
