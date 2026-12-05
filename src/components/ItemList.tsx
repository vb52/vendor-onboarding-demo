import { Bot, Check, Minus, User } from 'lucide-react';
import { itemById } from '../config/items';
import { NEED_LABEL } from '../config/labels';
import type { Application, Evaluation } from '../domain/types';
import { itemProgress } from '../domain/workflow';
import { toggleManualItem } from '../store/flow';
import { cx } from './ui';

/** 六個申請項目：是否辦理、原因、狀態、下一步。自動與人工分兩段呈現。 */
export function ItemList({ app, evaluation, compact }: { app: Application; evaluation: Evaluation; compact?: boolean }) {
  const section = (mode: 'auto' | 'manual') => {
    const rows = evaluation.items.filter((d) => itemById(d.itemId)?.mode === mode);
    if (!rows.length) return null;
    return (
      <section className="items-section">
        <h4>{mode === 'auto' ? <><Bot size={15} /> Power Automate 代填</> : <><User size={15} /> 需人員辦理</>}</h4>
        <ul className="items">
          {rows.map((d) => {
            const def = itemById(d.itemId)!;
            const p = itemProgress(app, d);
            const canToggle = mode === 'manual' && d.need === 'needed' && (d.itemId !== 'onsite' || app.status === 'submitted');
            return (
              <li key={d.itemId} className={cx('item', `need-${d.need}`)}>
                <span className={cx('item-mark', p.done && 'is-done')} aria-hidden>{p.done ? <Check size={13} strokeWidth={3} /> : d.need === 'notNeeded' ? <Minus size={13} /> : null}</span>
                <div className="item-main">
                  <div className="item-top"><strong>{def.name}</strong><span className={`need need-tag-${d.need}`}>{NEED_LABEL[d.need]}</span></div>
                  <p className="item-reason">{d.reason}</p>
                  {!compact && d.need !== 'notNeeded' && (
                    <dl className="item-meta"><div><dt>狀態</dt><dd>{p.status}</dd></div><div><dt>下一步</dt><dd>{p.next}</dd></div></dl>
                  )}
                  {!compact && canToggle && <button type="button" className="link-btn" onClick={() => toggleManualItem(app.id, d.itemId)}>{p.done ? '恢復為待辦' : '標示已完成'}</button>}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };
  return <div className={cx('items-wrap', compact && 'is-compact')}>{section('auto')}{section('manual')}</div>;
}
