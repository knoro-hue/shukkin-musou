import { BOSS_ORDER, BOSSES, type BossId } from '../config/bosses';
import { NPCS } from '../story/script';
import { HomeUi } from './homeui';

/** 試すときの、自分の体。best は全部を極めた体、lv は敵のレベル（0 なら、いまの週のまま）、full は始めから闘気とやる気が満タン */
export interface TestSetup {
  best: boolean;
  lv: number;
  full: boolean;
}
export interface TestActions {
  set(q: TestSetup): void;
  fight(id: string): void;
  dojo(): void;
  home(): void;
  back(): void;
}
/** 選べる相手。幹部、役職者、街の強敵の順 */
const TEST_FOES = [
  ...BOSS_ORDER,
  'president',
  'mido',
  'kawabe',
  'noguchi',
  'nagashima',
  'morishita',
  'iiboshi',
  'hiruma',
  'joker',
  'joker2',
  'mint',
  'collector',
];
const LEVELS = [0, 10, 30, 50, 100];
const nameOf = (id: string) => {
  const full = id in BOSSES ? BOSSES[id as BossId].callName : NPCS.find((n) => n.id === id)!.name,
    at = full.lastIndexOf(' ');
  return at < 0 ? ['', full] : [full.slice(0, at), full.slice(at + 1)];
};

/** テストモードの入口 */
export abstract class TestUi extends HomeUi {
  tests(q: TestSetup, a: TestActions) {
    const acts: Record<string, () => void> = {
        back: () => a.back(),
        dojo: () => a.dojo(),
        home: () => a.home(),
        now: () => a.set({ ...q, best: false }),
        best: () => a.set({ ...q, best: true }),
        full: () => a.set({ ...q, full: !q.full }),
      },
      tab = (id: string, t: string, on: boolean) =>
        `<button class="btn tab${on ? ' on' : ''}" data-a="${id}">${t}</button>`;
    for (const v of LEVELS) acts[`lv${v}`] = () => a.set({ ...q, lv: v });
    for (const id of TEST_FOES) acts[`foe-${id}`] = () => a.fight(id);
    this.open(
      `<h2>テストモード</h2><p>何をしても、保存には残らない</p>
      <div class="row"><button class="btn" data-a="dojo">木人で技を試す</button><button class="btn" data-a="home">自宅を試す</button></div>
      <h3>ボス戦</h3>
      <div class="to-side tabs test">${tab('now', 'いまの自分', !q.best)}${tab('best', '極めた体', q.best)}${tab('full', `闘気 ${q.full ? '満タン' : 'ゼロ'}`, q.full)}</div>
      <div class="to-side tabs test">${LEVELS.map((v) => tab(`lv${v}`, v ? `敵Lv${v}` : '敵ふつう', q.lv === v)).join('')}</div>
      <div class="grid foes">${TEST_FOES.map((id) => {
        const [post, name] = nameOf(id);
        return `<button class="btn item" data-a="foe-${id}"><b>${name}</b><small>${id === 'H' ? 'ラスボス' : post || '街の強敵'}</small></button>`;
      }).join('')}</div><button class="btn main" data-a="back">もどる</button>`,
      'dark tests',
      acts,
    );
  }
}
