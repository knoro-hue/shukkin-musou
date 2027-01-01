import { PLAYER } from '../config/tuning';
import { GRAND_TIER, TIERS } from '../config/moves';
import { newLife, type Life } from './life';
import { bodyOf, type Body, type Build } from './total';

/** 主人公の育ち具合。始めたばかりの体を1とした、攻めと守りの強さ。敵の強さを合わせるのに使う */
const PLAIN: Build = { hp: 0, power: 1, speed: 1 };
/** 1手番の攻めの強さ。通常攻撃・技・最終奥義を、ふだん使う割合で混ぜる */
function offence(b: Body): number {
  const { arm: a, traits: t, abilities: has } = b,
    crit = Math.min(1, a.crit),
    hit = (1 + t.hit) * (1 + (+has.has('double') + +has.has('triple'))) * (has.has('sure') ? a.burst : 1),
    // 上の段の技と最終奥義は、武器のランクで解放される
    top = Math.max(...[...TIERS[5], GRAND_TIER[5]].filter((q) => a.rank >= q.rank).map((q) => q.dmg)),
    tech = (1 + t.tech) * (top / TIERS[5][1].dmg) ** 0.6,
    // 闘気がたまりやすいほど、最終奥義の回数が増える
    fury = Math.min(2.5, ((1 + t.fury) * (1 + (a.fx.fury ?? 0))) / (1 - t.calm)),
    // 最終奥義は必ず会心になる
    grand = (1 + t.grand) * fury * a.burst * (has.has('ember') ? 1.3 : 1) * (a.nodes.includes('arte') ? 1.5 : 1);
  return (
    b.power *
    a.atk *
    ((hit * 0.25 + tech * 0.35) * (1 + crit * (a.burst - 1) * 0.6) + grand * 0.4) *
    (1 + (a.fx.weak ?? 0) * 0.4) *
    (has.has('breaker') ? 1.15 : 1) *
    haste(b)
  );
}
/** 相手より多く動ける度合い */
const haste = (b: Body) => b.nimble * b.arm.speed * (b.abilities.has('gale') ? 1.33 : 1);
/** 何発まで耐えられるか。回復や復活は、少しだけ数える */
function defence(b: Body): number {
  const { arm: a, traits: t, abilities: has } = b,
    more = (1 + t.regen * 6) * (1 + Math.min(0.5, (a.fx.leech ?? 0) * 4)) * (has.has('phoenix') ? 1.4 : 1);
  return (b.hp / PLAYER.hp / b.taken) * more ** 0.4;
}
const base = new Map<string, [number, number, number, number]>();
export interface Growth {
  atk: number;
  def: number;
  /** 体勢を崩す力 */ crush: number;
  /** 番の早さ */ pace: number;
}
export function growthOf(l: Life): Growth {
  // 疲れで落ちた分は、敵を弱くしない。服で強くなった分は、半分だけ数えて、買ったかいを残す
  const b = bodyOf({ ...l, tired: 0 }, PLAIN),
    bare = bodyOf({ ...l, tired: 0, outfit: 'suit', closet: { ...l.closet, on: {} } }, PLAIN),
    mid = (f: (q: Body) => number) => Math.sqrt(f(b) * f(bare)),
    kind = l.gear;
  let o = base.get(kind);
  if (!o) {
    const n = newLife(1);
    n.gear = l.gear;
    const q = bodyOf(n, PLAIN);
    base.set(kind, (o = [offence(q), defence(q), q.arm.stagger, haste(q)]));
  }
  return {
    atk: Math.max(1, mid(offence) / o[0]),
    def: Math.max(1, mid(defence) / o[1]),
    crush: Math.max(1, b.arm.stagger / o[2]),
    pace: Math.max(1, mid(haste) / o[3]),
  };
}
