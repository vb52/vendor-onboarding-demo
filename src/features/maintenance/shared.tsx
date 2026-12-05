import { ChevronDown, CircleAlert, TriangleAlert } from 'lucide-react';
import { type ReactNode, useRef } from 'react';
import { cx } from '../../components/ui';
import { SYSTEM_TOKENS } from '../../config/labels';
import { SCENARIOS } from '../../config/scenarios';
import type { ConfigIssue } from '../../domain/configCheck';
import type { AppConfig } from '../../domain/configSchema';
import { evaluate } from '../../domain/rules';
import { buildTokens } from '../../domain/template';
import { useStore } from '../../store/store';

export interface SectionProps { config: AppConfig; issues: ConfigIssue[] }
/** 申請同仁可展開查看設定，但不能修改 */
export const useReadOnly = () => useStore((s) => s.role !== 'maintainer');

export const IssueList = ({ issues }: { issues: ConfigIssue[] }) => issues.length ? (
  <ul className="issues">{issues.map((i, n) => <li key={n} className={`issue-${i.severity}`}>{i.severity === 'error' ? <CircleAlert size={15} /> : <TriangleAlert size={15} />}{i.message}</li>)}</ul>
) : null;

export function Fold({ open, onToggle, title, meta, actions, children, dim, issues = [] }: { open: boolean; onToggle: () => void; title: ReactNode; meta?: ReactNode; actions?: ReactNode; children: ReactNode; dim?: boolean; issues?: ConfigIssue[] }) {
  const readOnly = useReadOnly();
  return (
    <section className={cx('fold', open && 'is-open', dim && 'is-dim', issues.some((i) => i.severity === 'error') && 'has-error')}>
      <div className="fold-head">
        <button type="button" className="fold-toggle" aria-expanded={open} onClick={onToggle}><span className="fold-title">{title}</span>{meta && <span className="fold-meta">{meta}</span>}<ChevronDown size={18} aria-hidden /></button>
        {actions && <fieldset className="fold-actions" disabled={readOnly}>{actions}</fieldset>}
      </div>
      <IssueList issues={issues} />
      {open && <fieldset className="fold-body" disabled={readOnly}>{children}</fieldset>}
    </section>
  );
}

/** 範本編輯器：變數以按鈕插入，維運人員不需記憶代碼 */
export function TemplateEditor({ label, value, onChange, config, rows = 4 }: { label: string; value: string; onChange: (v: string) => void; config: AppConfig; rows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (token: string) => {
    const el = ref.current;
    const at = el?.selectionStart ?? value.length;
    onChange(`${value.slice(0, at)}{{${token}}}${value.slice(el?.selectionEnd ?? at)}`);
    el?.focus();
  };
  return (
    <div className="labeled wide">
      <span className="labeled-name">{label}</span>
      <textarea ref={ref} aria-label={label} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
      <select className="token-select" aria-label={`在${label}插入變數`} value="" onChange={(e) => insert(e.target.value)}>
        <option value="">插入變數…</option>
        <optgroup label="流程資訊">{Object.entries(SYSTEM_TOKENS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</optgroup>
        <optgroup label="申請欄位">{config.fields.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</optgroup>
      </select>
    </div>
  );
}

/** 以自備電腦情境的完整資料產生預覽 */
export function sampleTokens(config: AppConfig, status: string) {
  const values = SCENARIOS[1].values;
  return buildTokens({ values, no: 'VA-示範-001', drafts: [{ draftNo: 'DRF-00101' } as never] }, config, evaluate(config, values), status);
}
export function moveItem<T>(list: T[], from: number, to: number) { const [x] = list.splice(from, 1); list.splice(to, 0, x); }
export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
