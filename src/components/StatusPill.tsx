import { STATUS_LABEL } from '../config/labels';
import type { AppStatus } from '../domain/types';

const TONE: Partial<Record<AppStatus, string>> = { submitted: 'done', filling: 'live', fillFailed: 'alert', manual: 'alert', draftSaved: 'ready', awaitReview: 'ready', cancelled: 'off' };
export const StatusPill = ({ status }: { status: AppStatus }) => (
  <span className={`status-pill is-${TONE[status] ?? 'todo'}`}><i aria-hidden />{STATUS_LABEL[status]}</span>
);
