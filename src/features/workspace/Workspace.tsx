import { Check } from 'lucide-react';
import { Button, cx } from '../../components/ui';
import { evaluate } from '../../domain/rules';
import { STEPS, stepIndex } from '../../domain/workflow';
import { setRole, usePublished, useStore } from '../../store/store';
import { Conversation } from './Conversation';
import { Home } from './Home';
import { SummaryPanel } from './SummaryPanel';

export function Workspace() {
  const app = useStore((s) => (s.activeId ? s.apps[s.activeId] : undefined));
  const role = useStore((s) => s.role);
  const summaryOpen = useStore((s) => s.summaryOpen);
  const { config } = usePublished();
  const readOnly = role !== 'applicant';
  const notice = readOnly && (
    <div className="role-note"><span>目前是流程維運人員角色。申請需由申請同仁本人操作。</span><Button small onClick={() => setRole('applicant')}>切換為申請同仁</Button></div>
  );
  if (!app) return <div className="work-home">{notice}<div inert={readOnly}><Home /></div></div>;

  const evaluation = app.submission?.evaluation ?? evaluate(config, app.values);
  const step = stepIndex(app);
  return (
    <div className={cx('work', summaryOpen && 'with-summary')}>
      <div className="work-main">
        {notice}
        <ol className="steps" aria-label="申請進度">
          {STEPS.map((s, i) => (
            <li key={s} className={cx(i < step && 'is-done', i === step && 'is-now')} aria-current={i === step ? 'step' : undefined}>
              <span className="step-dot" aria-hidden>{i < step ? <Check size={12} strokeWidth={3} /> : i + 1}</span>{s}
            </li>
          ))}
        </ol>
        <div className="work-chat" inert={readOnly}><Conversation key={app.id} app={app} evaluation={evaluation} /></div>
      </div>
      {summaryOpen && <SummaryPanel key={app.id} app={app} evaluation={evaluation} readOnly={readOnly} />}
    </div>
  );
}
