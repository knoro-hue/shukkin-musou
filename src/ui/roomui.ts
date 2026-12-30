import { FURNITURE, SLOT_IDS, SLOTS, type SlotId } from '../config/room';
import { catComfort, comfort, easeGauge, easeHp, type Room } from '../life/room';
import { yen, type Life } from '../life/life';
import { CatUi } from './catui';

/** 部屋の模様替え。look は試し置き、put は置く（買う） */
export interface RoomActions {
  look(r: Room): void;
  /** その家具の前へカメラを動かす */ view(s: SlotId): void;
  /** いつもの居間へ戻る */ leave(): void;
  put(s: SlotId, i: number): string;
}

/** 部屋の模様替えの画面。左に部屋を見せたまま選ぶ */
export abstract class RoomUi extends CatUi {
  private slot: SlotId = 'sofa';

  decorate(l: Life, a: RoomActions, back: () => void, at = l.room[this.slot]) {
    const s = this.slot,
      list = FURNITURE[s],
      d = list[at],
      own = l.furniture[s].includes(at),
      on = l.room[s] === at,
      now = { ...l.room, [s]: at },
      show = (i: number) => {
        a.look({ ...l.room, [this.slot]: i });
        this.decorate(l, a, back, i);
      },
      acts: Record<string, () => void> = {
        back: () => {
          a.look(l.room);
          a.leave();
          back();
        },
        put: () => {
          if (on) return;
          const no = a.put(s, at);
          show(at);
          this.toast(no || (own ? `${d.name}を置いた` : `${d.name}を買って置いた！`), 1.8);
        },
      };
    for (const q of SLOT_IDS)
      acts[`slot-${q}`] = () => {
        this.slot = q;
        show(l.room[q]);
      };
    list.forEach((_, i) => (acts[`item${i}`] = () => show(i)));
    a.view(s);
    const gain = (v: number) => (v ? `<i class="${v < 0 ? 'down' : 'up'}">${v < 0 ? '−' : '+'}${Math.abs(v)}</i>` : '');
    this.open(
      `<div class="to-side purse"><b>${yen(l.money)}</b><p>快適さ ${comfort(now)}${gain(comfort(now) - comfort(l.room))}　体力+${easeHp(now)}　やる気+${easeGauge(now)}${catComfort(now) ? `　猫+${catComfort(now)}` : ''}</p></div>
      <div class="to-side slots">${SLOT_IDS.map((q) => `<button class="btn tab${q === s ? ' on' : ''}" data-a="slot-${q}">${SLOTS[q]}</button>`).join('')}</div>
      <div class="to-side grid goods">${list.map((q, i) => `<button class="btn item${i === at ? ' on' : ''}" data-a="item${i}"><b>${q.name}</b><small>${l.room[s] === i ? '使用中' : l.furniture[s].includes(i) ? '持っている' : yen(q.price)}</small></button>`).join('')}</div>
      <p class="to-side">${d.note}（快適さ+${d.ease}）</p>
      <div class="row"><button class="btn" data-a="back">もどる</button><button class="btn main${on || (!own && l.money < d.price) ? ' off' : ''}" data-a="put">${on ? '使用中' : own ? '置く' : `買って置く<small>${yen(d.price)}</small>`}</button></div>`,
      'pick room',
      acts,
    );
  }
}
