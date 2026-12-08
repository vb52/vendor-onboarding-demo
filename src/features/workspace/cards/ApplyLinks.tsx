import { Copy, ExternalLink, Info } from 'lucide-react';
import { useState } from 'react';
import { BrowserFrame } from '../../../components/BrowserFrame';
import { Button, Modal, formatTime } from '../../../components/ui';
import { itemById } from '../../../config/items';
import { applyUrl, evaluate, neededForms } from '../../../domain/rules';
import type { Application } from '../../../domain/types';
import { submitApplication } from '../../../store/flow';
import { getApp, toast, usePublished } from '../../../store/store';

type FormTarget = ReturnType<typeof neededForms>[number];

/** 模擬的申請系統頁面。草稿只能在這裡由本人確認送出。 */
function PortalPage({ app, target, onClose }: { app: Application; target: FormTarget; onClose: () => void }) {
  const { system, form } = target;
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const draft = app.drafts.find((d) => d.formId === form.id);
  const submitted = app.status === 'submitted';
  const canSubmit = app.status === 'awaitReview' && !!draft;
  const submit = async () => {
    setBusy(true);
    await submitApplication(app.id);
    setBusy(false);
    if (getApp(app.id)?.status === 'submitted') onClose();
  };
  return (
    <Modal title={form.name} size={draft ? 'lg' : 'md'} onClose={() => { if (!busy) onClose(); }} bare>
      <BrowserFrame url={applyUrl(system, form)} system={system.name} onClose={onClose}>
        {!draft ? (
          app.skippedForms?.includes(form.id) ? (
            <div className="portal-login"><h3>{form.name}</h3><p>已跳過自動代填，沒有草稿。</p>
              <p className="help">模擬的申請頁面。請在申請系統自行填寫這張表單並送出。</p></div>
          ) : (
            <div className="portal-login"><h3>{form.name}</h3><p>尚未建立草稿</p>
              <p className="help">模擬的申請頁面。登入、代填與送出請依對話中的步驟進行。</p></div>
          )
        ) : (
          <div className="portal-draft">
            <h3>{form.name}</h3>
            <p className="muted">草稿 {draft.draftNo}，第 {draft.revision} 次儲存，{formatTime(draft.savedAt)}。{submitted ? '已由本人送出。' : '目前為暫存，尚未送出。'}</p>
            <div className="portal-grid">
              {draft.fields.map((f) => <label key={f.fieldId}><span>{f.target}</span><input readOnly value={f.value || '（空白）'} /></label>)}
            </div>
            {canSubmit && (
              <div className="portal-submit">
                <p className="help">送出後進入既有簽核流程，不能再修改。本次申請的 {app.drafts.length} 張申請單會一起送出。需要修改請回到對話按「開啟草稿」。</p>
                <label className="check"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />我已檢查草稿內容</label>
                <div className="card-actions">
                  <Button variant="primary" disabled={!checked} busy={busy} onClick={() => void submit()}>{busy ? '送出中' : '確認送出'}</Button>
                  <Button disabled={busy} onClick={onClose}>先不送出</Button>
                </div>
              </div>
            )}
            {!canSubmit && !submitted && <p className="help">請先回到對話完成文件更新確認，之後即可在此確認送出。</p>}
          </div>
        )}
      </BrowserFrame>
    </Modal>
  );
}

/** 依判斷結果列出各項目的申請連結。需要登入時交由 onLogin 開啟登入畫面。formIds 可只列出指定表單。 */
export function ApplyLinks({ app, onLogin, formIds }: { app: Application; onLogin?: (url: string, system: string) => void; formIds?: string[] }) {
  const { config } = usePublished();
  const [openId, setOpenId] = useState<string | null>(null);
  const forms = neededForms(config, app.submission?.evaluation ?? evaluate(config, app.values)).filter((f) => !formIds || formIds.includes(f.form.id));
  const current = forms.find((f) => f.form.id === openId);
  const copy = (url: string) => navigator.clipboard.writeText(url).then(() => toast('已複製申請連結。'), () => toast('無法複製，請手動選取網址。', 'error'));
  return (
    <>
      <ul className={formIds ? 'apply-links apply-links-inline' : 'apply-links'} aria-label="申請連結">
        {forms.map(({ system, form }) => {
          const url = applyUrl(system, form);
          return (
            <li key={form.id}>
              <div><strong>{itemById(form.itemId)?.name}</strong><span>{system.name}，{form.name}</span>
                <a href={url} onClick={(e) => { e.preventDefault(); if (onLogin) onLogin(url, system.name); else setOpenId(form.id); }}>{url}<ExternalLink size={13} aria-hidden /></a></div>
              <button type="button" className="icon-btn" aria-label={`複製${form.name}連結`} onClick={() => void copy(url)}><Copy size={16} /></button>
            </li>
          );
        })}
      </ul>
      {current && <PortalPage app={app} target={current} onClose={() => setOpenId(null)} />}
    </>
  );
}

/** 代填完成後提醒：Agent 填寫的內容只是暫存，須到申請系統確認送出。 */
export function SubmitLinks({ app }: { app: Application }) {
  return (
    <div className="submit-links">
      <p className="submit-hint"><Info size={17} aria-hidden /><span>以上在 Agent 中填寫的內容<strong>只是暫存，尚未送出</strong>。請開啟下方申請連結，在申請系統內確認送出。</span></p>
      <ApplyLinks app={app} />
    </div>
  );
}

export const LinksCard = ({ app }: { app: Application }) => <div className="card"><h3>申請連結</h3><ApplyLinks app={app} /></div>;
