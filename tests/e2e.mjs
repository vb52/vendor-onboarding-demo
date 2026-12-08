// 以真實瀏覽器走完展示流程。執行前先啟動 npm run dev。截圖存於 tests/shots。
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const URL_BASE = process.env.DEMO_URL ?? 'http://localhost:5180';
const SHOTS = new URL('./shots/', import.meta.url);
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-TW' });
const page = await context.newPage();
page.setDefaultTimeout(20000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(String(e)));

const btn = (name, exact = true) => page.getByRole('button', { name, exact });
const see = (text) => page.getByText(text, { exact: false }).last().waitFor();
const shot = async (name) => { await page.waitForTimeout(450); await page.screenshot({ path: decodeURI(new URL(`${name}.png`, SHOTS).pathname).slice(1) }); };
const overflow = async (where) => {
  const bad = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  if (bad) problems.push(`${where} 出現橫向捲動`);
};
const step = async (name, fn) => { await fn(); console.log('OK ', name); };
const arm = async (label) => { await btn('展示控制', false).click(); await page.getByRole('radio', { name: label }).check(); await page.keyboard.press('Escape'); };
const signIn = async () => { await page.getByLabel('員編', { exact: true }).last().fill('E10234'); await page.locator('.portal-login button').click(); };

try {
  await page.goto(URL_BASE);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await step('首頁', async () => { await see('今天要協助哪位供應商'); await shot('01-home'); });

  await step('情境與缺件提醒', async () => {
    await btn('首次進駐，自備電腦且需要 ADO', false).click();
    await see('還缺 3 項');
    await shot('02-missing');
    await page.locator('.collect').getByLabel('ADO 組織').fill('corp-ado');
    await page.locator('.collect').getByLabel('ADO 專案').fill('mobile-app');
    await btn('填好了').click();
    await see('還缺 1 項');
    await page.locator('.collect').getByRole('button', { name: '使用示範檔案' }).click();
    await see('開始代填前，請確認這份摘要');
    await shot('03-items-confirm');
  });
  await step('資料修改後重新判斷', async () => {
    await page.getByLabel('申請摘要', { exact: true }).getByLabel('是否需要門禁').selectOption('否');
    await page.waitForFunction(() => document.querySelector('.chat')?.textContent?.includes('要辦 5 項'));
    await page.getByLabel('輸入訊息').fill('需要門禁');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => [...document.querySelectorAll('.bubble')].pop()?.textContent?.includes('確認這份摘要') && document.querySelector('.chat').textContent.includes('要辦 6 項'));
    await btn('資料無誤，繼續').click();
  });
  await step('登入逾時與重試', async () => {
    await see('請你本人登入');
    await arm('登入逾時');
    const links = page.locator('.apply-links a');
    if (await links.count() !== 4) throw new Error('應提供 4 個申請連結');
    await shot('03b-links');
    await links.last().click(); // 由申請連結也能開啟登入畫面
    await signIn();
    await see('登入逾時，申請系統未在時限內回應');
    await shot('04-login-timeout');
    await btn('重試登入').click();
    await btn('繼續代填').waitFor();
    await shot('05-logged-in');
  });
  await step('暫存失敗與重試沿用草稿', async () => {
    await arm('暫存失敗');
    await btn('繼續代填').click();
    await page.waitForTimeout(1200);
    await shot('06-filling');
    await see('已存好的 3 份草稿會沿用');
    await shot('07-save-failed');
    await btn('重試').click();
    await btn('確認更新文件').waitFor();
    if (await page.getByText('沿用草稿').count() !== 3) throw new Error('應沿用 3 份草稿');
    await shot('08-doc');
  });
  await step('重新整理後仍可接續', async () => { await page.reload(); await btn('確認更新文件').waitFor(); });
  await step('文件更新與通知', async () => {
    await btn('確認更新文件').click();
    await see('只是暫存，尚未送出');
    await btn('開啟文件（模擬）').click();
    await page.locator('.wiki .is-new').waitFor();
    await shot('09-wiki');
    await btn('關閉視窗').click();
    await shot('10-notify-review');
  });
  await step('檢查、修改草稿', async () => {
    await btn('開啟草稿').click();
    await page.getByLabel('座位編號').fill('C-09');
    await shot('11-draft');
    await btn('儲存修改').click();
    await page.getByText('第 2 次儲存').waitFor().catch(() => page.getByText('第 3 次儲存').waitFor());
    await btn('檢查完畢，返回').click();
    await btn('確認更新文件').click();
    await see('已更新，頁面版本');
  });
  await step('本人送出與主管通知', async () => {
    await page.getByLabel('輸入訊息').fill('給我申請連結'); await page.keyboard.press('Enter');
    await page.locator('.apply-links a').last().click(); await see('目前為暫存，尚未送出'); await shot('11b-links');
    if (await btn('確認送出').isEnabled()) throw new Error('未勾選前不應可送出');
    await page.getByLabel('我已檢查草稿內容').check();
    await shot('12-submit-confirm');
    await btn('確認送出').click();
    await see('已模擬通知李承翰');
    await shot('13a-notify');
    await see('的狀態也要跟著更新');
    await shot('13-submitted');
  });
  await step('我的申請與操作紀錄', async () => {
    await btn('我的申請').click(); await shot('14-apps');
    await page.getByRole('button', { name: /^取消申請/ }).first().click();
    await see('會向申請系統撤回'); await page.getByLabel('取消原因（選填）').fill('廠商延後進駐'); await shot('14b-cancel');
    await btn('確認取消申請').click(); await see('取消：廠商延後進駐');
    await btn('已取消').click(); await shot('14c-cancelled');
    await btn('操作紀錄').click(); await see('本人送出申請'); await see('取消申請'); await shot('15-audit');
  });

  await step('欄位未通過與轉人工', async () => {
    await btn('新增進駐申請').click();
    await btn('已有帳號，僅需辦理進駐及門禁', false).click();
    await see('還缺 1 項');
    await page.locator('.collect').getByRole('button', { name: '使用示範檔案' }).click();
    await btn('資料無誤，繼續').click();
    await btn('開啟申請系統').click(); await signIn();
    await btn('繼續代填').waitFor();
    await arm('必填欄位未通過');
    await btn('繼續代填').click();
    await see('未通過必填檢查');
    await shot('16-validation');
    await btn('轉人工處理').click();
    await see('人工處理單');
    await shot('17-manual');
    await btn('問題已排除，改回自動代填').click();
    await btn('資料無誤，繼續').click();
    await btn('繼續代填').click();
    await btn('確認更新文件').waitFor();
    await shot('18-doc-diff');
  });

  await step('維運：修改規則、測試、發布', async () => {
    await btn('新增進駐申請').click();
    await btn('首次進駐，使用行內電腦', false).click();
    await see('還缺 2 項');
    await btn('維運設定').click();
    await page.locator('.fold-toggle').nth(3).click();
    if (await page.getByLabel('規則名稱').isEnabled()) throw new Error('申請同仁不應可編輯');
    await shot('19-readonly');
    await btn('流程維運人員').click();
    await page.locator('.fold-toggle').nth(3).click();
    const rule = page.locator('.fold', { hasText: '申請前需先取得主管同意' });
    await rule.locator('.fold-toggle').click();
    await rule.getByText('啟用', { exact: true }).click();
    await page.locator('.tester-consent').waitFor();
    await shot('20-rule-edit');
    await btn('儲存草稿').click();
    await btn('測試與發布').click();
    if (await btn('發布 v2').isEnabled()) throw new Error('測試前不應可發布');
    await btn('執行測試').click();
    await see('設定檢查通過');
    await page.getByLabel('版本說明').fill('首次進駐需先取得主管同意');
    await shot('21-publish');
    await btn('發布 v2').click();
    await see('v2 生效中');
  });
  await step('回申請畫面驗證新規則', async () => {
    await btn('申請同仁').click();
    await btn('我的申請').click();
    await btn('林予安', false).click();
    await see('維運設定已更新到 v2');
    await page.waitForTimeout(900); // 等待 Agent 依新規則重新提示
    await page.locator('.collect').getByLabel('廠商區桌次').fill('B-12');
    await btn('填好了').click();
    await see('還缺 1 項');
    await page.locator('.collect').getByRole('button', { name: '使用示範檔案' }).click();
    await btn('通知主管').click();
    await btn('模擬主管同意').waitFor();
    await shot('22-consent');
    await btn('模擬主管同意').click();
    await btn('資料無誤，繼續').waitFor();
  });
  await step('版本回復、衝突偵測、匯入驗證', async () => {
    await btn('流程維運人員').click(); await btn('維運設定').click();
    await btn('測試與版本').click();
    await btn('回復上一版').click(); await btn('回復 v1').click();
    await see('v3 生效中');
    await shot('23-versions');
    const file = new URL('bad.json', SHOTS); writeFileSync(file, '{"schemaVersion":1,"rules":[]}');
    await page.getByLabel('選擇設定檔').setInputFiles(file.pathname.slice(1));
    await see('匯入失敗，目前設定沒有變動');
    await btn('條件規則').click();
    await btn('新增規則').click();
    await see('有條件尚未選擇欄位');
    await shot('24-rule-issue');
    for (const t of ['申請欄位', '系統與表單', '文件更新', '通知設定']) { await btn(t, false).first().click(); await shot(`25-${t}`); await overflow(t); }
    await btn('放棄修改').click(); await page.locator('dialog').getByRole('button', { name: '放棄修改' }).click();
  });
  await step('新增自訂欄位並發布', async () => {
    await btn('申請欄位').click();
    await page.locator('.field-group', { hasText: '期間與座位' }).getByRole('button', { name: '新增欄位' }).click();
    const fold = page.locator('.fold.is-open');
    await fold.getByLabel('顯示名稱').fill('專案代號');
    await fold.getByText('必填', { exact: true }).last().click();
    await btn('儲存草稿').click(); await btn('測試與發布').click(); await btn('執行測試').click(); await btn('發布 v4').click();
    await btn('申請同仁').click(); await btn('我的申請').click(); await btn('林予安', false).click();
    await page.locator('.collect').getByLabel('專案代號').waitFor();
  });
  await step('較小螢幕', async () => {
    for (const [w, h] of [[1024, 768], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      const close = page.getByRole('button', { name: '關閉申請摘要' });
      if (await close.isVisible()) await close.click();
      await overflow(`對話 ${w}`); await shot(`30-chat-${w}`);
      await page.getByRole('button', { name: '展開申請摘要' }).click(); await shot(`31-summary-${w}`); await close.click();
      await btn('新增進駐申請').click(); await overflow(`首頁 ${w}`); await shot(`32-home-${w}`);
      await btn('維運設定').click(); await overflow(`維運 ${w}`); await shot(`33-maint-${w}`);
      await btn('我的申請').click(); await overflow(`申請 ${w}`); await shot(`34-apps-${w}`); await btn('林予安', false).click();
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  });
  await step('重設與清除', async () => {
    await btn('展示控制', false).click(); await btn('重設示範情境').click(); await btn('重設').click();
    await see('還缺');
    await btn('展示控制', false).click(); await btn('清除展示資料').click(); await btn('清除').click();
    await see('今天要協助哪位供應商');
    await btn('我的申請').click(); await see('還沒有申請');
  });
} catch (e) {
  await shot('99-fail');
  problems.push(String(e));
}
await browser.close();
if (problems.length) { console.error('\n問題：\n' + problems.join('\n')); process.exit(1); }
console.log('\n全部通過，沒有主控台錯誤');
