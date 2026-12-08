import { Check, CircleAlert, ExternalLink, FileCheck2, SkipForward } from 'lucide-react';
import { useState } from 'react';
import { BrowserFrame } from '../../../components/BrowserFrame';
import { Button, Modal, cx } from '../../../components/ui';
import { PEOPLE } from '../../../config/people';
import { evaluate, neededForms } from '../../../domain/rules';
import type { Application } from '../../../domain/types';
import { fieldOptions, valueText } from '../../../domain/values';
import { escalate, fixAndRetry, login, skipForm, startFill } from '../../../store/flow';
import { getApp, usePublished } from '../../../store/store';
import { ApplyLinks, SubmitLinks } from './ApplyLinks';

function LoginWindow({ app, url, system, onClose }: { app: Application; url: string; system: string; onClose: () => void }) {
  const [employeeId, setEmployeeId] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    await login(app.id, employeeId);
    setBusy(false);
    if (getApp(app.id)?.session) onClose();
  };
  return (
    <Modal title={`登入${system}`} onClose={onClose} bare>
      <BrowserFrame url={url} system={system} onClose={onClose}>
        <form className="portal-login" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <h3>員工登入</h3>
          <label htmlFor="employee-id">員編</label>
          <input id="employee-id" autoFocus autoComplete="off" value={employeeId} placeholder={`示範員編 ${PEOPLE.applicant.employeeId}`} onChange={(e) => setEmployeeId(e.target.value)} />
          <p className="help">示範身分不需要密碼，請勿輸入真實帳密。正式環境由本人依既有方式登入。</p>
          {app.loginError && <p className="inline-error" role="alert"><CircleAlert size={16} /><span>{app.loginError.message}{app.loginError.code === 'LOGIN_TIMEOUT' && '申請資料都還在，可以直接重試。'}</span></p>}
          <Button type="submit" variant="primary" busy={busy} disabled={!employeeId.trim()}>{busy ? '登入中' : app.loginError ? '重試登入' : '登入'}</Button>
        </form>
      </BrowserFrame>
    </Modal>
  );
}

export function LoginCard({ app, live }: { app: Application; live: boolean }) {
  const { config } = usePublished();
  const [target, setTarget] = useState<{ url: string; system: string } | null>(null);
  if (!live || app.status !== 'awaitLogin') return <p className="card-past"><Check size={15} /> {app.session ? `${app.session.name}已登入申請系統` : '登入申請系統'}</p>;
  const forms = neededForms(config, evaluate(config, app.values));
  const first = forms[0]?.system ?? config.systems[0];
  return (
    <div className="card">
      <h3>{app.session ? '已登入，可以繼續' : '登入申請系統'}</h3>
            <ApplyLinks app={app} onLogin={app.session ? undefined : (url, system) => setTarget({ url, system })} />
      {!app.session && <p className="muted">操作指引：點任一連結或「開啟申請系統」→ 本人輸入員編登入 → 回到這裡按「繼續代填」。代填期間請保留登入視窗。</p>}
      {app.session && <p className="inline-ok"><Check size={16} />{app.session.name}（{app.session.employeeId}）本人登入</p>}
      {app.loginError && !app.session && <p className="inline-error" role="alert"><CircleAlert size={16} /><span>{app.loginError.message}申請資料已保留。</span></p>}
      <div className="card-actions">
        {app.session ? <Button variant="primary" onClick={() => void startFill(app.id)}>繼續代填</Button>
          : <Button variant="primary" icon={<ExternalLink size={16} />} onClick={() => setTarget({ url: first.loginUrl, system: first.name })}>{app.loginError ? '重新開啟申請系統' : '開啟申請系統'}</Button>}
        {app.loginError && !app.session && <Button variant="ghost" onClick={() => void escalate(app.id)}>轉人工處理</Button>}
      </div>
      {target && <LoginWindow app={app} url={target.url} system={target.system} onClose={() => setTarget(null)} />}
    </div>
  );
}

function FillError({ app }: { app: Application }) {
  const { config } = usePublished();
  const error = app.fill!.error!;
  const field = config.fields.find((f) => f.id === error.fieldId && f.type !== 'file');
  const [value, setValue] = useState(field ? valueText(app.values[field.id]) : '');
  const saved = app.fill!.forms.filter((f) => f.state === 'saved').length;
  const options = field ? fieldOptions(field) : [];
  return (
    <div className="fill-error" role="alert">
      <p className="inline-error"><CircleAlert size={17} /><span>{error.message}</span></p>
      <p>{saved ? `申請資料都還在，已存好的 ${saved} 份草稿會沿用，重試不會重複建立。` : '申請資料都還在，重試不會重複建立草稿。'}</p>
      {field && (
        <label className="labeled"><span className="labeled-name">{field.label}</span>
          {options.length ? <select value={value} onChange={(e) => setValue(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select>
            : <input type={field.type === 'date' ? 'date' : 'text'} value={value} onChange={(e) => setValue(e.target.value)} />}
        </label>
      )}
      <div className="card-actions">
        <Button variant="primary" disabled={!!field && !value.trim()} onClick={() => void (field ? fixAndRetry(app.id, { [field.id]: value.trim() }) : startFill(app.id))}>{field ? '確認欄位並重試' : '重試'}</Button>
        <Button variant="ghost" onClick={() => void escalate(app.id)}>轉人工處理</Button>
      </div>
    </div>
  );
}

const FORM_STATE = { pending: '等待中', filling: '代填中', saving: '暫存中', saved: '已暫存', failed: '未完成', skipped: '已跳過' } as const;

export function FillCard({ app, live }: { app: Application; live: boolean }) {
  const run = app.fill;
  if (!run) return null;
  const all = run.forms.filter((f) => f.state !== 'skipped').flatMap((f) => f.fields);
  const done = all.filter((f) => f.state === 'done').length;
  const active = run.forms.filter((f) => f.state !== 'skipped').length;
  const canSkip = (state: string) => live && active > 1 && (app.status === 'filling' ? state === 'pending' || state === 'filling' : app.status === 'fillFailed' && state !== 'saved' && state !== 'skipped');
  return (
    <div className="card">
      <div className="card-title"><h3>{app.status === 'filling' ? 'Power Automate 代填中' : run.error ? 'Power Automate 代填未完成' : 'Power Automate 代填完成'}</h3><span className="muted">{done} / {all.length} 個欄位</span></div>
      <progress className="fill-progress" max={all.length || 1} value={done} aria-label="代填進度" />
      <ul className="fill-forms">
        {run.forms.map((f) => {
          const open = app.status === 'filling' && (f.state === 'filling' || f.state === 'saving');
          return (
            <li key={f.formId} className={`fill-${f.state}`}>
              <div className="fill-head">
                <span className="fill-icon" aria-hidden>{f.state === 'saved' ? <FileCheck2 size={18} /> : f.state === 'failed' ? <CircleAlert size={18} /> : f.state === 'skipped' ? <SkipForward size={17} /> : f.state !== 'pending' && app.status === 'filling' ? <span className="spinner" /> : <i />}</span>
                <strong>{f.formName}</strong>
                <span className="fill-state">{FORM_STATE[f.state]}{f.draftNo && ` ${f.draftNo}`}{f.reused && <em>沿用草稿</em>}</span>
                {canSkip(f.state) && <Button small variant="ghost" icon={<SkipForward size={15} />} aria-label={`跳過${f.formName}`} onClick={() => skipForm(app.id, f.formId)}>跳過</Button>}
              </div>
              {f.state === 'skipped' && (
                <div className="fill-skip-note">
                  <p className="help">已跳過自動代填，不會建立草稿。請由下方連結到申請系統自行填寫並送出。</p>
                  <ApplyLinks app={app} formIds={[f.formId]} />
                </div>
              )}
              {open && <dl className="fill-fields">{f.fields.map((x) => (
                <div key={x.fieldId} className={cx(`ff-${x.state}`)}><dt>{x.target}</dt><dd>{x.state === 'pending' ? '' : x.value || '（空白）'}</dd></div>
              ))}</dl>}
            </li>
          );
        })}
      </ul>
      {live && app.status === 'fillFailed' && run.error && <FillError key={run.attempt} app={app} />}
      {/* 確認文件期間在這裡提醒；進入檢查步驟後改由「待本人檢查」卡顯示，避免重複 */}
      {app.status === 'draftSaved' && !run.error && <SubmitLinks app={app} />}
    </div>
  );
}
