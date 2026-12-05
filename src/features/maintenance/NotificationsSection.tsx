import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { MessagePreview } from '../../components/MessagePreview';
import { Button, Labeled, Segmented, Switch, Tag } from '../../components/ui';
import { CHANNEL_LABEL, RECIPIENT_LABEL, TRIGGER_LABEL } from '../../config/labels';
import type { Channel, NotificationConfig, NotificationTrigger } from '../../domain/configSchema';
import { render } from '../../domain/template';
import { editConfig } from '../../store/configActions';
import { Fold, type SectionProps, TemplateEditor, newId, sampleTokens, useReadOnly } from './shared';

export function NotificationsSection({ config, issues }: SectionProps) {
  const readOnly = useReadOnly();
  const [open, setOpen] = useState(config.notifications[1]?.id ?? '');
  const [view, setView] = useState<Channel>('teams');
  const n = config.notifications.find((x) => x.id === open);
  const channel = n && !n.channels.includes(view) ? n.channels[0] ?? view : view;
  const tokens = sampleTokens(config, '已暫存');
  const recipientName = (x: NotificationConfig) => ({ applicant: tokens.applicantName, manager: tokens.manager, vendorPerson: tokens.personName, fixed: x.recipient.value })[x.recipient.type];
  const add = () => {
    const item: NotificationConfig = { id: newId('n'), name: '新通知', enabled: true, channels: ['teams'], recipient: { type: 'applicant', value: '' }, trigger: 'submitted', subject: '{{personName}} 的申請更新', body: '目前狀態：{{$status}}' };
    editConfig((c) => c.notifications.push(item));
    setOpen(item.id);
  };
  return (
    <div className="split">
      <div className="stack">
        {config.notifications.map((x, i) => {
          const edit = (fn: (v: NotificationConfig) => void) => editConfig((c) => fn(c.notifications[i]));
          return (
            <Fold key={x.id} open={open === x.id} dim={!x.enabled} onToggle={() => setOpen(open === x.id ? '' : x.id)} issues={issues.filter((y) => y.section === 'notifications' && y.refId === x.id)}
              title={x.name || '未命名通知'} meta={<>{x.channels.map((c) => <Tag key={c}>{CHANNEL_LABEL[c]}</Tag>)}<span>{TRIGGER_LABEL[x.trigger]}</span></>}
              actions={<Switch label="啟用" checked={x.enabled} onChange={(v) => edit((y) => { y.enabled = v; })} />}>
              <div className="form-grid">
                <Labeled label="通知名稱" wide><input value={x.name} onChange={(e) => edit((y) => { y.name = e.target.value; })} /></Labeled>
                <Labeled label="觸發時點" wide><select value={x.trigger} onChange={(e) => edit((y) => { y.trigger = e.target.value as NotificationTrigger; })}>{Object.entries(TRIGGER_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Labeled>
                <Labeled label="收件對象"><select value={x.recipient.type} onChange={(e) => edit((y) => { y.recipient.type = e.target.value as typeof y.recipient.type; })}>{Object.entries(RECIPIENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Labeled>
                {x.recipient.type === 'fixed' && <Labeled label="信箱"><input value={x.recipient.value} placeholder="team@example.com" onChange={(e) => edit((y) => { y.recipient.value = e.target.value.trim(); })} /></Labeled>}
                <div className="labeled"><span className="labeled-name">發送管道</span><div className="checks">{(Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => (
                  <label key={c} className="check"><input type="checkbox" checked={x.channels.includes(c)} onChange={(e) => edit((y) => { y.channels = e.target.checked ? [...y.channels, c] : y.channels.filter((z) => z !== c); })} />{CHANNEL_LABEL[c]}</label>
                ))}</div></div>
                <TemplateEditor label="主旨" rows={2} value={x.subject} config={config} onChange={(v) => edit((y) => { y.subject = v; })} />
                <TemplateEditor label="內容" rows={7} value={x.body} config={config} onChange={(v) => edit((y) => { y.body = v; })} />
              </div>
              <div className="fold-foot"><Button small variant="ghost" icon={<Trash2 size={15} />} onClick={() => editConfig((c) => c.notifications.splice(i, 1))}>刪除通知</Button></div>
            </Fold>
          );
        })}
        <Button icon={<Plus size={16} />} disabled={readOnly} onClick={add}>新增通知</Button>
      </div>
      <aside className="preview"><h3>預覽</h3>
        {n ? <><Segmented label="預覽管道" value={channel} onChange={setView} options={(['teams', 'email'] as const).filter((c) => n.channels.includes(c)).map((c) => ({ value: c, label: CHANNEL_LABEL[c] }))} />
          <MessagePreview channel={channel} to={recipientName(n) || '未設定'} subject={render(n.subject, tokens)} body={render(n.body, tokens)} />
          <p className="help">以「自備電腦且需要 ADO」案例產生，不會發送。</p></>
          : <p className="muted">展開一則通知即可預覽。</p>}
      </aside>
    </div>
  );
}
