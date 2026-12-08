import { ArrowDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Application, Evaluation, Message } from '../../domain/types';
import { sendText } from '../../store/flow';
import { useStore } from '../../store/store';
import { Composer } from './Composer';
import { LinksCard } from './cards/ApplyLinks';
import { CollectCard } from './cards/CollectCard';
import { ConfirmCard, ConsentCard, ItemsCard, ManualCard } from './cards/DecisionCards';
import { DocCard } from './cards/DocCard';
import { NotifyCard } from './cards/NotifyCard';
import { FillCard, LoginCard } from './cards/PortalCards';
import { CancelledCard, ReviewCard, SubmittedCard } from './cards/ReviewCards';

/** 這些卡片代表「目前要做的事」，只有最後一張可操作 */
const ACTIONABLE = ['collect', 'consent', 'confirm', 'login', 'fill', 'review', 'submitted', 'manual', 'cancelled'];

/** 找出最近一批訊息的開頭。前後相隔很短的訊息視為同一批，從頭讀起才不會漏看。 */
const BATCH_GAP_MS = 2500;
function batchStart(messages: Message[]) {
  let i = messages.length - 1;
  while (i > 0 && messages[i].from !== 'user' && Date.parse(messages[i].ts) - Date.parse(messages[i - 1].ts) < BATCH_GAP_MS) i--;
  return i;
}

function CardView({ app, evaluation, message, live, latestItems }: { app: Application; evaluation: Evaluation; message: Message; live: boolean; latestItems: boolean }) {
  const card = message.card!;
  switch (card.type) {
    case 'collect': return <CollectCard app={app} card={card} live={live} evaluation={evaluation} />;
    case 'items': return <ItemsCard app={app} evaluation={evaluation} latest={latestItems} />;
    case 'consent': return <ConsentCard app={app} evaluation={evaluation} live={live} />;
    case 'confirm': return <ConfirmCard app={app} evaluation={evaluation} live={live} />;
    case 'links': return <LinksCard app={app} />;
    case 'login': return <LoginCard app={app} live={live} />;
    case 'fill': return <FillCard app={app} live={live} />;
    case 'doc': return <DocCard app={app} runId={card.runId} />;
    case 'notify': return <NotifyCard app={app} ids={card.ids} />;
    case 'review': return <ReviewCard app={app} live={live} />;
    case 'submitted': return <SubmittedCard app={app} evaluation={evaluation} />;
    case 'manual': return <ManualCard app={app} live={live} />;
    case 'cancelled': return <CancelledCard app={app} />;
  }
}

export function Conversation({ app, evaluation }: { app: Application; evaluation: Evaluation }) {
  const thinking = useStore((s) => (s.thinking[app.id] ?? 0) > 0);
  const box = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);
  const measure = () => { const el = box.current; if (el) setBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 90); };
  const liveIndex = app.messages.findLastIndex((m) => m.card && ACTIONABLE.includes(m.card.type));
  const itemsIndex = app.messages.findLastIndex((m) => m.card?.type === 'items');
  const lastId = app.messages[app.messages.length - 1]?.id;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const first = el.querySelectorAll<HTMLElement>('.msg')[batchStart(app.messages)];
    const tooTall = first && el.scrollHeight - first.offsetTop > el.clientHeight;
    // 代填失敗時要先看到重試與人工處理
    const top = tooTall && app.status !== 'fillFailed' ? first.offsetTop - 20 : el.scrollHeight;
    el.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const timer = setTimeout(measure, 500);
    return () => clearTimeout(timer);
  }, [lastId, thinking, app.status, app.session]);
  return (
    <>
      <div className="chat" ref={box} onScroll={measure} role="log" aria-label="申請對話">
        <div className="chat-inner">
          {app.messages.map((m, i) => (
            <div key={m.id} className={`msg msg-${m.from}`}>
              {m.text && <p className="bubble">{m.text}</p>}
              {m.card && <CardView app={app} evaluation={evaluation} message={m} live={i === liveIndex} latestItems={i === itemsIndex} />}
            </div>
          ))}
          {thinking && <div className="typing" role="status"><i /><i /><i /><span className="sr-only">整理中</span></div>}
        </div>
      </div>
      <div className="chat-foot">{below && <button type="button" className="to-latest" onClick={() => box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' })}><ArrowDown size={15} />下方還有內容</button>}<Composer onSend={sendText} busy={thinking} placeholder={app.status === 'cancelled' ? '這件申請已取消' : app.status === 'submitted' ? '可以詢問目前進度' : '補充或修改資料，例如「桌次改為 B-15」，也可以問「還缺什麼」'} /></div>
    </>
  );
}
