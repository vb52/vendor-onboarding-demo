import type { FieldValues } from '../domain/types';
import { PEOPLE } from './people';

export interface Scenario {
  id: string;
  title: string;
  person: string;
  vendor: string;
  tags: string[];
  opening: string;
  /** 完整案例，供規則測試與發布前比對使用 */
  values: FieldValues;
  /** 載入時刻意留空的欄位，用來展示缺件提醒 */
  leaveBlank: string[];
}

const pad = (n: number) => String(n).padStart(2, '0');
/** 以今天為基準推算日期，避免示範資料過期 */
export const dateFromToday = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const demoFile = (name: string) => [{ id: `demo-${name}`, name, sizeKb: 248, status: 'done' as const }];

const DOC_NAMES = {
  requestForm: '需求單.pdf', accessForm: '門禁權限申請表.pdf', accessFormV1: '門禁申請表_V1.0.pdf', adoForm: 'ADO組織人員申請表.xlsx',
  pcaCert: 'PCAcert憑證.cer', securityForm: '進駐(遠距)廠商查核檢核表.pdf', trainingProof: '社交工程演練教育訓練證明.pdf',
};
const demoDocs = (person: string, ids: (keyof typeof DOC_NAMES)[]): FieldValues =>
  Object.fromEntries(ids.map((id) => [id, demoFile(`示範_${person}_${DOC_NAMES[id]}`)]));

/** 由登入身分帶入的申請人資料 */
export const APPLICANT_DEFAULTS: FieldValues = {
  applicantName: PEOPLE.applicant.name,
  applicantId: PEOPLE.applicant.employeeId,
  department: PEOPLE.applicant.department,
  manager: '李承翰',
  managerEmail: 'chenghan.li@example.com',
};

export const SCENARIOS: Scenario[] = [
  {
    id: 's-first', title: '首次進駐，使用行內電腦', person: '林予安', vendor: '晴川資訊（示範）', tags: ['新帳號', '門禁'],
    opening: '晴川資訊的林予安下週第一次進駐，會用行內電腦，也需要門禁。',
    values: { ...APPLICANT_DEFAULTS, vendorName: '晴川資訊（示範）', vendorCode: 'V20418', personName: '林予安', personEmail: 'yuan.lin@example.com', personPhone: '0900-000-118', startDate: dateFromToday(7), endDate: dateFromToday(97), desk: 'B-12', deviceType: '行內電腦', hasAccount: '否', needAccess: '是', needAdo: '否', consentLetter: demoFile('示範_同意信_林予安.pdf'), ...demoDocs('林予安', ['requestForm', 'accessForm', 'accessFormV1', 'securityForm', 'trainingProof']) },
    leaveBlank: ['desk', 'consentLetter'],
  },
  {
    id: 's-ado', title: '首次進駐，自備電腦且需要 ADO', person: '陳柏睿', vendor: '禾序數位（示範）', tags: ['新帳號', '門禁', 'ADO', '資安查核'],
    opening: '禾序數位的陳柏睿要來支援行動銀行專案，自備電腦，需要 ADO 權限。',
    values: { ...APPLICANT_DEFAULTS, vendorName: '禾序數位（示範）', vendorCode: 'V30762', personName: '陳柏睿', personEmail: 'borui.chen@example.com', personPhone: '0900-000-276', startDate: dateFromToday(10), endDate: dateFromToday(190), desk: 'C-05', deviceType: '供應商自有設備', hasAccount: '否', needAccess: '是', needAdo: '是', adoOrg: 'corp-ado', adoProject: 'mobile-app', adoAccount: '新申請', consentLetter: demoFile('示範_同意信_陳柏睿.pdf'), ...demoDocs('陳柏睿', ['requestForm', 'accessForm', 'accessFormV1', 'adoForm', 'pcaCert', 'securityForm', 'trainingProof']) },
    leaveBlank: ['adoOrg', 'adoProject', 'securityForm'],
  },
  {
    id: 's-return', title: '已有帳號，僅需辦理進駐及門禁', person: '張書寧', vendor: '拓原系統（示範）', tags: ['續駐', '門禁'],
    opening: '拓原系統的張書寧要回來續駐，帳號還在，這次只要辦進駐和門禁。',
    values: { ...APPLICANT_DEFAULTS, vendorName: '拓原系統（示範）', vendorCode: 'V10935', personName: '張書寧', personEmail: 'shuning.chang@example.com', personPhone: '0900-000-359', startDate: dateFromToday(5), endDate: dateFromToday(65), desk: 'A-08', deviceType: '行內電腦', hasAccount: '是', needAccess: '是', needAdo: '否', consentLetter: demoFile('示範_同意信_張書寧.pdf'), ...demoDocs('張書寧', ['accessForm', 'accessFormV1', 'securityForm', 'trainingProof']) },
    leaveBlank: ['consentLetter'],
  },
];
export const scenarioById = (id?: string) => SCENARIOS.find((s) => s.id === id);

/** 名冊中既有的資料列，讓續駐情境能展示更新前後差異 */
export const ROSTER_SEED = [
  { key: 'V10935|張書寧', cells: { 供應商: '拓原系統（示範）', 進駐人員: '張書寧', 進駐期間: `${dateFromToday(-180)} 至 ${dateFromToday(-10)}`, 桌次: 'A-03', 申請狀態: '已離駐' } },
  { key: 'V10112|許雅筑', cells: { 供應商: '明湖顧問（示範）', 進駐人員: '許雅筑', 進駐期間: `${dateFromToday(-30)} 至 ${dateFromToday(60)}`, 桌次: 'A-11', 申請狀態: '進駐中' } },
];
