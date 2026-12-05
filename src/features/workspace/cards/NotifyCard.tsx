import { Check, CircleAlert, Mail, MessageSquare, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { MessagePreview } from '../../../components/MessagePreview';
import { CHANNEL_LABEL } from '../../../config/labels';
import type { Application } from '../../../domain/types';

export function NotifyCard({ app, ids }: { app: Application; ids: string[] }) {
  const list = app.notifications.filter((n) => ids.includes(n.id));
  const [selected, setSelected] = useState(ids[0]);
  const n = list.find((x) => x.id === selected) ?? list[0];
  if (!n) return null;
  const multiple = list.some((x) => x.templateId !== n.templateId);
  return (
    <div className="card">
      <div className="notice-tabs" role="group" aria-label="通知管道">
        {list.map((x) => (
          <button key={x.id} type="button" aria-pressed={x.id === n.id} onClick={() => setSelected(x.id)}>
            {x.channel === 'teams' ? <MessageSquare size={15} /> : <Mail size={15} />}{CHANNEL_LABEL[x.channel]}{multiple && <small>{x.recipientName}</small>}
          </button>
        ))}
      </div>
      <MessagePreview channel={n.channel} to={`${n.recipientName}（${n.recipientAddress || '無聯絡方式'}）`} subject={n.subject} body={n.body} />
      <dl className="facts notice-facts"><div><dt>觸發原因</dt><dd>{n.reason}</dd></div>
        <div><dt>發送結果</dt><dd>{n.result === 'sent' ? <span className="inline-ok"><Check size={15} />模擬發送成功</span>
          : n.result === 'duplicate' ? <span className="muted inline-ok"><RotateCcw size={15} />先前已發送，未重複發送</span>
          : <span className="inline-error"><CircleAlert size={15} />{n.error}</span>}</dd></div></dl>
    </div>
  );
}
