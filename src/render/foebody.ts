import type { Object3D } from 'three';
import { FOE_BODIES, type FoeBody } from '../config/foebodies';
import { stocked } from '../save/stock';
import type { CharModel } from './rig';
import { Avatar, parseVrm } from './vrm';

/** 名のある敵に着せるモデルの置き場。組み立てに時間がかかるので、使い終わった分も少しだけ残して使い回す */
interface Slot {
  key: string;
  body: Avatar;
  on: CharModel | null;
}
const KEEP = 2,
  slots: Slot[] = [],
  building = new Map<string, Promise<Slot>>();
const keyOf = (d: FoeBody) => `${d.file}${d.own ? '' : '-head'}`;

/** 着ている人が消えたか、ほかへ替えたものを、空きに戻す */
function sweep() {
  for (const s of slots) if (s.on && !s.body.worn(s.on)) s.on = null;
  for (let i = 0; slots.length > KEEP && i < slots.length;)
    if (slots[i].on) i++;
    else slots.splice(i, 1)[0].body.dispose();
}
async function build(d: FoeBody): Promise<Slot> {
  const key = keyOf(d),
    body = new Avatar(await parseVrm(await stocked(`foes/${d.file}.bin`), d.own ? 'all' : 'head', d.file, 768));
  body.turn('armed');
  return { key, body, on: null };
}
/** 先に組み立てておく。声をかけた時点で呼べば、戦いの始まりで待たない */
function take(d: FoeBody): Promise<Slot> {
  const key = keyOf(d);
  sweep();
  const free = slots.find((s) => s.key === key && !s.on);
  if (free) return Promise.resolve(free);
  let w = building.get(key);
  if (!w) {
    w = build(d).then((s) => {
      slots.push(s);
      return s;
    });
    building.set(key, w);
    const done = () => building.delete(key);
    w.then(done, done);
  }
  return w;
}
/** 敵にモデルを着せる。読めなかったときは、軽い姿のまま進める */
export async function dressFoe(m: CharModel, id: string, still = () => true): Promise<void> {
  const d = FOE_BODIES[id];
  if (!d || m.dressed) return;
  try {
    const s = await take(d);
    if (!still() || m.dressed || (s.on && s.on !== m && s.body.worn(s.on))) return;
    s.on = m;
    // 最後に使った物を後ろへ。古い物から捨てる
    slots.push(...slots.splice(slots.indexOf(s), 1));
    s.body.paint({ hair: d.hair ?? '', eye: d.eye ?? '', coat: '', pants: '' });
    m.borrow(!d.own);
    s.body.wear(m);
    s.body.calm();
  } catch (e) {
    console.warn('敵のモデルを読み込めませんでした', e);
  }
}
/** 通信と組み立てで待たせないよう、端末に入れておくモデル */
export const FOE_FILES = [...new Set(Object.values(FOE_BODIES).map((d) => `foes/${d.file}.bin`))];
/** 塗りの種類がそろう見本を、1体ずつ組み立てて see に見せる。終わったらすぐ片づけ、メモリには残さない */
export async function rehearseFoes(see: (g: Object3D) => Promise<unknown>, go: () => boolean) {
  for (const id of ['kawabe', 'C']) {
    if (!go()) return;
    const s = await build(FOE_BODIES[id]);
    if (go()) await see(s.body.root);
    s.body.dispose();
  }
}
/** 全員から脱がせて、軽い姿に戻す。組み立てたモデルは残るので、次に着せるときは待たない */
export function undressFoes() {
  for (const s of slots) {
    if (s.on && s.body.worn(s.on)) s.body.wear(null);
    s.on = null;
  }
  sweep();
}
