import { ArrowRight } from 'lucide-react';
import { SCENARIOS } from '../../config/scenarios';
import { sendText, startBlank, startScenario } from '../../store/flow';
import { Composer } from './Composer';

export function Home() {
  return (
    <div className="home">
      <h2>今天要協助哪位供應商<br />同仁辦理進駐？</h2>
      <p className="home-lead">告訴我人員與需求，我會整理資料、找出缺件，並代填到申請系統。送出前都由你確認。</p>
      <Composer onSend={sendText} placeholder="例如：晴川資訊的林予安要進駐，用行內電腦，需要門禁" />
      <div className="home-sub"><h3>或從示範情境開始</h3><button type="button" className="link-btn" onClick={() => void startBlank()}>從空白表單開始</button></div>
      <ul className="scenarios">
        {SCENARIOS.map((s) => (
          <li key={s.id}><button type="button" onClick={() => void startScenario(s.id)}>
            <span className="scenario-slot" aria-hidden />
            <span className="scenario-who">{s.person}<small>{s.vendor}</small></span>
            <strong>{s.title}</strong>
            <span className="scenario-foot">{s.tags.join('・')}<ArrowRight size={17} aria-hidden /></span>
          </button></li>
        ))}
      </ul>
    </div>
  );
}
