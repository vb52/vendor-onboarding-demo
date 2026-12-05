import type { ItemDef } from '../domain/types';

/** 申請項目目錄。是否需要辦理由「條件規則」決定，不在這裡寫死。 */
export const ITEMS: ItemDef[] = [
  { id: 'onboarding', name: '供應商進駐申請', mode: 'auto', description: '登記進駐人員、期間與桌次', owner: 'Power Automate' },
  { id: 'account', name: '電腦帳號申請', mode: 'auto', description: '沒有廠商帳號時，建立電腦帳號', owner: 'Power Automate' },
  { id: 'access', name: '門禁申請', mode: 'auto', description: '申請辦公區門禁權限', owner: 'Power Automate' },
  { id: 'ado', name: 'ADO（corp-ado）申請', mode: 'auto', description: '加入指定的 ADO 組織與專案', owner: 'Power Automate' },
  { id: 'securityCheck', name: '資安自行查核', mode: 'manual', description: '由供應商同仁依檢核表逐項查核', owner: '供應商同仁與申請人' },
  { id: 'onsite', name: '現場報到及門禁驗證', mode: 'manual', description: '進駐首日到場報到，現場測試門禁', owner: '供應商同仁與申請人' },
];
export const itemById = (id: string) => ITEMS.find((i) => i.id === id);
