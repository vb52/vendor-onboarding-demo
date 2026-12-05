import { ArrowUp } from 'lucide-react';
import { useState } from 'react';

export function Composer({ onSend, placeholder, busy }: { onSend: (text: string) => Promise<void>; placeholder: string; busy?: boolean }) {
  const [text, setText] = useState('');
  const send = () => {
    const t = text.trim();
    if (!t || busy) return;
    setText('');
    void onSend(t);
  };
  return (
    <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <textarea rows={1} value={text} placeholder={placeholder} aria-label="輸入訊息" onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // 中文輸入法選字時的 Enter 不送出
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
        }} />
      <button type="submit" className="send" aria-label="送出訊息" disabled={!text.trim() || busy}><ArrowUp size={19} /></button>
    </form>
  );
}
