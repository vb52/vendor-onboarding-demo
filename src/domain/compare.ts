/** 比較兩份設定的差異，供發布前預覽。 */
import { itemById } from '../config/items';
import { NEED_LABEL } from '../config/labels';
import type { AppConfig } from './configSchema';
import { evaluate } from './rules';
import type { FieldValues } from './types';

/** 同一案例在兩份設定下的判斷差異 */
export function compareEvaluation(before: AppConfig, after: AppConfig, values: FieldValues): string[] {
  const a = evaluate(before, values);
  const b = evaluate(after, values);
  const label = (id: string) => (after.fields.find((f) => f.id === id) ?? before.fields.find((f) => f.id === id))?.label ?? id;
  const out: string[] = [];
  b.items.forEach((item, i) => {
    const prev = a.items[i].need;
    if (prev !== item.need) out.push(`${itemById(item.itemId)?.name}：${NEED_LABEL[prev]} → ${NEED_LABEL[item.need]}`);
  });
  const added = b.requiredFieldIds.filter((id) => !a.requiredFieldIds.includes(id));
  const removed = a.requiredFieldIds.filter((id) => !b.requiredFieldIds.includes(id));
  if (added.length) out.push(`新增必填：${added.map(label).join('、')}`);
  if (removed.length) out.push(`取消必填：${removed.map(label).join('、')}`);
  if (a.consentRequired !== b.consentRequired) out.push(b.consentRequired ? '申請前需先取得主管同意' : '不再需要申請前主管同意');
  return out;
}

/** 列出設定內容有異動的項目 */
export function describeConfigChanges(before: AppConfig, after: AppConfig): string[] {
  const out: string[] = [];
  const diff = <T extends { id: string }>(title: string, a: T[], b: T[], name: (x: T) => string) => {
    for (const x of b) {
      const prev = a.find((y) => y.id === x.id);
      if (!prev) out.push(`新增${title}「${name(x)}」`);
      else if (JSON.stringify(prev) !== JSON.stringify(x)) out.push(`修改${title}「${name(x)}」`);
    }
    for (const x of a) if (!b.some((y) => y.id === x.id)) out.push(`移除${title}「${name(x)}」`);
    const common = (l: T[], o: T[]) => l.filter((x) => o.some((y) => y.id === x.id)).map((x) => x.id).join();
    if (common(a, b) !== common(b, a)) out.push(`調整${title}順序`);
  };
  diff('欄位', before.fields, after.fields, (f) => f.label);
  diff('規則', before.rules, after.rules, (r) => r.name);
  diff('系統', before.systems, after.systems, (s) => s.name);
  if (JSON.stringify(before.confluence) !== JSON.stringify(after.confluence)) out.push('修改文件更新設定');
  diff('通知', before.notifications, after.notifications, (n) => n.name);
  return out;
}
