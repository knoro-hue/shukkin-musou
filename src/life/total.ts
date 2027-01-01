import { wearyOf } from './fatigue';
import {
  INT_CAP,
  PATH_IDS,
  POINT,
  TRAIT_IDS,
  TRAIT_MAX,
  VIT_HP,
  type AbilityId,
  type Node,
  type PathId,
  type Traits,
} from '../config/crystal';
import { OUTFITS } from '../config/heroes';
import type { FxId } from '../config/affix';
import { INFUSE } from '../config/elements';
import { PLAYER } from '../config/tuning';
import { BOOST } from '../config/turns';
import { gainsOf } from '../config/wear';
import { armOf, armState, type Arm } from './arms';
import { abilitiesOf, boonsOf, traitsOf } from './crystal';
import type { Life } from './life';
import { easeHp } from './room';

/** 主人公ごとの体の違い */
export interface Build {
  hp: number;
  power: number;
  speed: number;
}
/** 主人公・服・部屋・武器・結晶盤を、すべて足した体の能力。戦いも画面も、この値を使う */
export interface Body {
  hp: number;
  power: number;
  speed: number;
  /** 番の早さ */ nimble: number;
  /** 受けるダメージの倍率 */ taken: number;
  /** 技に使う気力の倍率 */ thrift: number;
  arm: Arm;
  /** 能力値の効き目まで足した合計 */ traits: Traits;
  /** 結晶盤で身につけた能力 */ abilities: Set<AbilityId>;
}
export function bodyOf(l: Life, h: Build, plus?: Node[]): Body {
  const o = OUTFITS[l.outfit],
    w = gainsOf(l.outfit, l.closet.on),
    t = traitsOf(l, plus),
    abilities = abilitiesOf(l, plus),
    arm = armOf(armState(l, l.gear), l.gear, boonsOf(l, plus)),
    speed = h.speed * (1 + w.speed),
    // 疲れているほど、攻撃・番の早さ・守りが落ちる
    weary = wearyOf(l),
    fx = (k: FxId, v: number) => {
      if (v) arm.fx[k] = (arm.fx[k] ?? 0) + v;
    };
  // 5つの能力値は、それぞれの効き目へ足し込む
  for (const p of PATH_IDS) for (const k of TRAIT_IDS) t[k] += t[p] * (POINT[p][k] ?? 0);
  for (const k of TRAIT_IDS) t[k] = Math.min(t[k], TRAIT_MAX[k] ?? Infinity);
  arm.burst += t.burst;
  arm.crit += t.keen + w.keen;
  arm.gauge += t.zeal;
  arm.elem = (arm.elem + t.elem) * (abilities.has('prism') ? 2 : 1);
  arm.stagger *= 1 + t.crush;
  if (l.outfit === 'double') arm.stagger *= o.value;
  t.tech += (arm.fx.sage ?? 0) + (abilities.has('arts') ? 0.4 : 0);
  t.grand += (arm.fx.grand ?? 0) + (abilities.has('finisher') ? 0.5 : 0);
  fx('weak', t.weak);
  fx('leech', t.leech + (abilities.has('drain') ? 0.05 : 0));
  fx('rage', abilities.has('rage') ? 0.5 : 0);
  fx('thorns', abilities.has('thorns') ? 1 : 0);
  fx('wealth', abilities.has('rich') ? 0.5 : 0);
  fx('hunt', abilities.has('mine') ? 0.5 : 0);
  if (abilities.has('phoenix')) arm.fx.revive = Math.max(arm.fx.revive ?? 0, 0.5);
  return {
    hp: Math.round(
      (PLAYER.hp + h.hp + w.hp + easeHp(l.room) + t.life) * (1 + t.vit * VIT_HP) * (1 + (arm.fx.vigor ?? 0)),
    ),
    power: h.power * (1 + w.power) * (1 + t.power) * (1 - weary),
    speed,
    // 足の速さは、番の早さにも効く
    nimble: (1 + (speed - 1) * 0.6) * (1 + t.swift) * (1 - weary),
    taken: Math.max(0.4, 1 - w.guard) * (1 - t.guard) * (1 - (arm.fx.ward ?? 0)) * (1 + weary),
    thrift: (l.outfit === 'vest' ? o.value : 1) * (1 - t.haste),
    arm,
    traits: t,
    abilities,
  };
}

/** 総合ステータスの1行。path は、伸ばせる道 */
export interface Row {
  id: string;
  path: PathId;
  name: string;
  v: number;
  unit: string;
}
/** 画面に並べる総合ステータス。plus を渡すと、その結晶たちを灯した後の値。はじめの5つは道の能力値、残りはそれが効いた後の合計 */
export function totalOf(l: Life, h: Build, plus?: Node[]): Row[] {
  const b = bodyOf(l, h, plus),
    t = b.traits,
    a = b.arm,
    row = (path: PathId, id: string, name: string, v: number, unit = ''): Row => ({
      id,
      path,
      name,
      unit,
      v: unit === '%' ? Math.round(v * 1000) / 10 : Math.round(v),
    });
  return [
    row('str', 'str', '腕力', t.str),
    row('dex', 'dex', '器用さ', t.dex),
    row('vit', 'vit', '体力', t.vit),
    row('int', 'int', '知力', t.int),
    row('luck', 'luck', '運', t.luck),
    row('str', 'atk', '攻撃力', b.power * a.atk * 100),
    row('str', 'hit', '通常攻撃', 1 + t.hit, '%'),
    row('int', 'tech', '技の威力', 1 + t.tech, '%'),
    row('int', 'grand', '最終奥義の威力', 1 + t.grand, '%'),
    row('dex', 'keen', '会心率', Math.min(1, a.crit), '%'),
    row('dex', 'burst', '会心ダメージ', a.burst, '%'),
    row('str', 'crush', '崩し', a.stagger, '%'),
    row('dex', 'swift', '行動速度', b.nimble * a.speed, '%'),
    row('dex', 'weak', '弱点の威力', INFUSE.weak + (a.fx.weak ?? 0), '%'),
    row('int', 'elem', '属性の力', a.elem, '%'),
    row('vit', 'hp', '最大HP', b.hp),
    row('vit', 'taken', '被ダメージ', b.taken, '%'),
    row('vit', 'regen', '毎番の回復', t.regen, '%'),
    row('vit', 'leech', '体力吸収', a.fx.leech ?? 0, '%'),
    row(
      'int',
      'cap',
      '気力上限',
      PLAYER.gaugeMax + (a.boons.includes('zeal3') ? BOOST.cap : 0) + Math.round(t.int * INT_CAP),
    ),
    row('int', 'zeal', '気力', a.gauge, '%'),
    row('int', 'haste', '気力消費', b.thrift, '%'),
    row('int', 'fury', '闘気', (1 + t.fury) * (1 + (a.fx.fury ?? 0)), '%'),
    row('int', 'calm', '闘気消費', 1 - t.calm, '%'),
    row('luck', 'money', 'お金', (1 + t.money) * (1 + (a.fx.wealth ?? 0)), '%'),
    row('luck', 'shard', 'カケラ', (1 + t.shard) * (1 + (a.fx.hunt ?? 0)), '%'),
    row('luck', 'gem', '錬金費用', 1 / (1 + t.gem), '%'),
    row('luck', 'rare', '珍敵の出現', (1 + t.rare) * (b.abilities.has('lure') ? 2 : 1), '%'),
  ];
}
