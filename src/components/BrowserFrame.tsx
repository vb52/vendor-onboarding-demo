import { Lock, X } from 'lucide-react';
import type { ReactNode } from 'react';

/** 以瀏覽器外框區隔「既有系統」與本產品畫面 */
export function BrowserFrame({ url, system, onClose, children }: { url: string; system: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="browser">
      <div className="browser-bar">
        <span className="browser-url"><Lock size={12} aria-hidden />{url}</span>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="關閉視窗"><X size={18} /></button>
      </div>
      <div className="browser-sim">模擬的既有系統畫面，不會連線到任何正式服務</div>
      <div className="browser-system"><span className="browser-logo" aria-hidden />{system}</div>
      <div className="browser-page">{children}</div>
    </div>
  );
}
