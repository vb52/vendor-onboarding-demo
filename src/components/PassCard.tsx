import type { Application } from '../domain/types';
import { valueText } from '../domain/values';
import { StatusPill } from './StatusPill';

/** 進駐資料卡：隨資料補齊逐步成形，是整個申請的視覺主軸 */
export function PassCard({ app }: { app: Application }) {
  const v = (id: string) => valueText(app.values[id]);
  const cell = (label: string, text: string) => (
    <div><dt>{label}</dt><dd key={text}>{text || <span className="pass-blank">待填</span>}</dd></div>
  );
  const day = (d: string) => d.replaceAll('-', '.');
  return (
    <section className="pass" aria-label="進駐資料卡">
      <div className="pass-band"><span className="pass-slot" aria-hidden /><span>進駐資料卡</span><span className="pass-no">{app.no}</span></div>
      <div className="pass-body">
        <p className="pass-vendor">{v('vendorName') || <span className="pass-blank">供應商待填</span>}</p>
        <p className="pass-name" key={v('personName')}>{v('personName') || <span className="pass-blank">姓名待填</span>}</p>
        <dl className="pass-grid">
          {cell('起日', day(v('startDate')))}
          {cell('迄日', day(v('endDate')))}
          {cell('桌次', v('desk'))}
        </dl>
      </div>
      <div className="pass-foot"><StatusPill status={app.status} /><span>示範資料，非實體證件</span></div>
    </section>
  );
}
