import { render } from '../../domain/template';
import type { SentNotification } from '../../domain/types';
import type { NotificationService } from '../types';
import { backend, wait } from './backend';

export const mockNotification: NotificationService = {
  async send({ applicationId, template, channel, recipient, tokens, reason }) {
    await wait(300);
    const key = `${applicationId}:${template.id}:${channel}`;
    const base: SentNotification = {
      id: crypto.randomUUID(), templateId: template.id, templateName: template.name, trigger: template.trigger, channel,
      recipientName: recipient.name, recipientAddress: recipient.address, subject: render(template.subject, tokens), body: render(template.body, tokens),
      reason, result: 'sent', sentAt: new Date().toISOString(),
    };
    if (!recipient.address) return { ...base, result: 'failed', error: '找不到收件人的聯絡方式' };
    const previous = backend.read().sent[key];
    if (previous) return { ...base, result: 'duplicate', sentAt: previous.sentAt };
    backend.write((d) => { d.sent[key] = base; });
    return base;
  },
};
