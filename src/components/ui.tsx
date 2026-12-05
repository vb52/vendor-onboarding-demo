import { X } from 'lucide-react';
import { type ButtonHTMLAttributes, type ReactNode, useEffect, useId, useRef } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; small?: boolean; icon?: ReactNode; busy?: boolean };
export function Button({ variant = 'secondary', small, icon, busy, children, className, disabled, ...rest }: ButtonProps) {
  return (
    <button type="button" className={cx('btn', `btn-${variant}`, small && 'btn-sm', className)} disabled={disabled || busy} {...rest}>
      {busy ? <span className="spinner" aria-hidden /> : icon}
      {children}
    </button>
  );
}

export function Modal({ title, onClose, children, footer, size = 'md', bare }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg'; bare?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} className={cx('modal', `modal-${size}`)} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      {bare ? <h2 id={titleId} className="sr-only">{title}</h2> : (
        <header className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="關閉"><X size={18} /></button>
        </header>
      )}
      <div className={bare ? undefined : 'modal-body'}>{children}</div>
      {footer && <footer className="modal-foot">{footer}</footer>}
    </dialog>
  );
}

export function Confirm({ title, children, confirmLabel, onConfirm, onClose, danger }: { title: string; children: ReactNode; confirmLabel: string; onConfirm: () => void; onClose: () => void; danger?: boolean }) {
  return (
    <Modal title={title} size="sm" onClose={onClose} footer={<>
      <Button onClick={onClose}>取消</Button>
      <Button variant={danger ? 'danger' : 'primary'} onClick={() => { onClose(); onConfirm(); }}>{confirmLabel}</Button>
    </>}>{children}</Modal>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T | undefined; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" aria-hidden />
      <span>{label}</span>
    </label>
  );
}

export function Labeled({ label, help, children, wide }: { label: string; help?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={cx('labeled', wide && 'wide')}>
      <span className="labeled-name">{label}</span>
      {children}
      {help && <span className="help">{help}</span>}
    </label>
  );
}

export const Tag = ({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'blue' | 'navy' | 'red' | 'outline' }) => <span className={`tag tag-${tone}`}>{children}</span>;

export const formatTime = (iso: string, seconds = false) =>
  new Date(iso).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', ...(seconds && { second: '2-digit' }), hour12: false });
