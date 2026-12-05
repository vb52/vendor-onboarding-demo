import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/config/defaultConfig';
import { SCENARIOS } from '../src/config/scenarios';
import { checkConfig, parseConfigJson } from '../src/domain/configCheck';
import type { AppConfig, Rule } from '../src/domain/configSchema';
import { evaluate } from '../src/domain/rules';
import { extractValues } from '../src/services/mock/agent';

const needed = (c: AppConfig, i: number) => evaluate(c, SCENARIOS[i].values).items.filter((x) => x.need === 'needed').map((x) => x.itemId);
const withRule = (r: Partial<Rule>): AppConfig => {
  const c = structuredClone(DEFAULT_CONFIG);
  c.rules.push({ id: 'x', name: '測試規則', enabled: true, match: 'all', conditions: [], actions: [], ...r });
  return c;
};
const errors = (c: AppConfig) => checkConfig(c).filter((i) => i.severity === 'error').map((i) => i.message).join('|');

describe('條件判斷', () => {
  it('三組情境得到預期項目且資料完整', () => {
    expect(needed(DEFAULT_CONFIG, 0)).toEqual(['onboarding', 'account', 'access', 'securityCheck', 'onsite']);
    expect(needed(DEFAULT_CONFIG, 1)).toEqual(['onboarding', 'account', 'access', 'ado', 'securityCheck', 'onsite']);
    expect(needed(DEFAULT_CONFIG, 2)).toEqual(['onboarding', 'access', 'securityCheck', 'onsite']);
    for (const s of SCENARIOS) expect(evaluate(DEFAULT_CONFIG, s.values).missing).toEqual([]);
  });
  it('未填條件欄位時為待判斷，規則要求的欄位才會出現', () => {
    const e = evaluate(DEFAULT_CONFIG, {});
    expect(e.items.find((i) => i.itemId === 'ado')?.need).toBe('undecided');
    expect(e.visibleFieldIds).not.toContain('adoOrg');
    expect(evaluate(DEFAULT_CONFIG, { needAdo: '是' }).requiredFieldIds).toContain('adoOrg');
  });
  it('是否已有廠商帳號決定帳號申請與需求單', () => {
    const run = (hasAccount: string) => evaluate(DEFAULT_CONFIG, { ...SCENARIOS[0].values, hasAccount });
    expect(run('否').items.find((i) => i.itemId === 'account')?.need).toBe('needed');
    expect(run('否').requiredFieldIds).toContain('requestForm');
    expect(run('是').items.find((i) => i.itemId === 'account')?.need).toBe('notNeeded');
    expect(run('是').visibleFieldIds).not.toContain('requestForm');
  });
  it('各條件只要求對應的附件', () => {
    const files = (i: number) => evaluate(DEFAULT_CONFIG, SCENARIOS[i].values).requiredFieldIds.filter((id) => DEFAULT_CONFIG.fields.find((f) => f.id === id)?.type === 'file');
    expect(files(0)).toEqual(['consentLetter', 'requestForm', 'accessForm', 'accessFormV1', 'securityForm', 'trainingProof']);
    expect(files(1)).toEqual(['consentLetter', 'requestForm', 'accessForm', 'accessFormV1', 'adoForm', 'pcaCert', 'securityForm', 'trainingProof']);
    expect(files(2)).toEqual(['consentLetter', 'accessForm', 'accessFormV1', 'securityForm', 'trainingProof']);
  });
  it('擋下日期顛倒與格式錯誤', () => {
    const e = evaluate(DEFAULT_CONFIG, { ...SCENARIOS[0].values, startDate: '2030-01-02', endDate: '2030-01-01', personEmail: 'abc' });
    expect(e.missing.map((m) => m.fieldId)).toEqual(['personEmail', 'endDate']);
  });
});

describe('設定檢查', () => {
  it('預設設定沒有錯誤', () => expect(errors(DEFAULT_CONFIG)).toBe(''));
  it('缺少條件', () => expect(errors(withRule({ actions: [{ type: 'addItem', itemId: 'ado' }] }))).toContain('缺少條件'));
  it('無效欄位', () => expect(errors(withRule({ conditions: [{ fieldId: 'ghost', op: 'eq', value: '是' }], actions: [{ type: 'addItem', itemId: 'ado' }] }))).toContain('不存在的欄位'));
  it('永遠不成立', () => expect(errors(withRule({ conditions: [{ fieldId: 'needAdo', op: 'eq', value: '是' }, { fieldId: 'needAdo', op: 'eq', value: '否' }], actions: [{ type: 'requireConsent' }] }))).toContain('互相矛盾'));
  it('同時成立且判斷相反才算衝突', () => {
    const skip = (fieldId: string, value: string) => withRule({ conditions: [{ fieldId, op: 'eq', value }], actions: [{ type: 'skipItem', itemId: 'account' }] });
    expect(errors(skip('deviceType', '行內電腦'))).toContain('判斷相反');
    expect(errors(skip('hasAccount', '是'))).toBe('');
  });
  it('範本變數錯誤', () => { const c = structuredClone(DEFAULT_CONFIG); c.notifications[0].body = '{{nope}}'; expect(errors(c)).toContain('nope'); });
});

describe('JSON 匯入', () => {
  it('匯出內容可再匯入', () => expect(parseConfigJson(JSON.stringify(DEFAULT_CONFIG))).toEqual({ ok: true, config: DEFAULT_CONFIG }));
  it('拒絕語法與結構錯誤', () => {
    expect(parseConfigJson('{').ok).toBe(false);
    const r = parseConfigJson(JSON.stringify({ ...DEFAULT_CONFIG, rules: [{ id: 'a' }] }));
    expect(!r.ok && r.errors.join()).toContain('rules.0');
  });
});

describe('模擬 Agent 辨識', () => {
  const ex = (t: string, asking: string[] = []) => extractValues(t, DEFAULT_CONFIG.fields, asking);
  it('首頁範例句', () => expect(ex('晴川資訊的林予安要進駐，用行內電腦，需要門禁')).toEqual({ vendorName: '晴川資訊', personName: '林予安', deviceType: '行內電腦', needAccess: '是' }));
  it('否定說法', () => expect(ex('不需要門禁，不用 ADO')).toEqual({ needAccess: '否', needAdo: '否' }));
  it('修改與單一欄位回答', () => {
    expect(ex('桌次改為 B-15')).toEqual({ desk: 'B-15' });
    expect(ex('廠商區桌次：C-01')).toEqual({ desk: 'C-01' });
    expect(ex('digital-banking', ['adoOrg'])).toEqual({ adoOrg: 'digital-banking' });
    for (const t of ['沒有帳號', '沒有廠商帳號', '需要申請廠商帳號']) expect(ex(t)).toEqual({ hasAccount: '否' });
    for (const t of ['已有廠商帳號', '帳號還在', '不需要申請廠商帳號', '不用申請帳號']) expect(ex(t)).toEqual({ hasAccount: '是' });
  });
});
