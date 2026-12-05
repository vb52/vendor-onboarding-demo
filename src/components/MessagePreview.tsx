import type { Channel } from '../domain/configSchema';

export const MessagePreview = ({ channel, to, subject, body }: { channel: Channel; to: string; subject: string; body: string }) => (
  <article className={`notice notice-${channel}`}>
    {channel === 'email' ? <p className="notice-to">收件人　{to}</p>
      : <p className="notice-bot"><span className="brand-mark" aria-hidden />進駐申請輔助<small>傳給 {to}</small></p>}
    <h4>{subject}</h4>
    <p className="notice-body">{body}</p>
  </article>
);
