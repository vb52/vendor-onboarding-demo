import { Copy, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { BrowserFrame } from '../../../components/BrowserFrame';
import { Modal } from '../../../components/ui';
import { itemById } from '../../../config/items';
import { applyUrl, evaluate, neededForms } from '../../../domain/rules';
import type { Application } from '../../../domain/types';
import { toast, usePublished } from '../../../store/store';

/** 依判斷結果列出各項目的申請連結。需要登入時交由 onLogin 開啟登入畫面。 */
export function ApplyLinks({ app, onLogin }: { app: Application; onLogin?: (url: string, system: string) => void }) {
  const { config } = usePublished();
  const [openId, setOpenId] = useState<string | null>(null);
  const forms = neededForms(config, app.submission?.evaluation ?? evaluate(config, app.values));
  const current = forms.find((f) => f.form.id === openId);
  const draft = app.drafts.find((d) => d.formId === openId);
  const copy = (url: string) => navigator.clipboard.writeText(url).then(() => toast('已複製申請連結。'), () => toast('無法複製，請手動選取網址。', 'error'));
  return (
    <>
      <ul className="apply-links" aria-label="申請連結">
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
      {current && (
        <Modal title={current.form.name} onClose={() => setOpenId(null)} bare>
          <BrowserFrame url={applyUrl(current.system, current.form)} system={current.system.name} onClose={() => setOpenId(null)}>
            <div className="portal-login"><h3>{current.form.name}</h3>
              <p>{draft ? `草稿 ${draft.draftNo}，${app.status === 'submitted' ? '已由本人送出' : '已暫存'}` : '尚未建立草稿'}</p>
              <p className="help">模擬的申請頁面。登入、代填與送出請依對話中的步驟進行。</p></div>
          </BrowserFrame>
        </Modal>
      )}
    </>
  );
}

export const LinksCard = ({ app }: { app: Application }) => <div className="card"><h3>申請連結</h3><ApplyLinks app={app} /></div>;
