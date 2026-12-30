import { wearyOf } from './fatigue';
import { LEVEL } from '../config/battle';
import { POINT, TRAIT_MAX, type Node, type PathId, type Traits } from '../config/crystal';
import { OUTFITS } from '../config/heroes';
import { PLAYER } from '../config/tuning';
import { BOOST } from '../config/turns';
import { gainsOf } from '../config/wear';
import { armOf, armState, type Arm } from './arms';
import { traitsOf } from './crystal';
import type { Life } from './life';
import { easeHp } from './room';

/** 主人公ごとの体の違い */
export interface Build {
  hp: number;
  power: number;
  speed: number;
}
/** 主人公・レベル・服・部屋・武器・結晶盤を、すべて足した体の能力。戦いも画面も、この値を使う */
export interface Body {
  hp: number;
  power: number;
  speed: number;
  /** 番の早さ */ nimble: number;
  /** 受けるダメージの倍率 */ taken: number;
  /** 技に使うやる気の倍率 */ thrift: number;
  arm: Arm;
  traits: Traits;
}
export function bodyOf(l: Life, h: Build, plus?: Node): Body {
  const o = OUTFITS[l.outfit],
    w = gainsOf(l.outfit, l.closet.on),
    t = traitsOf(l, plus),
    arm = armOf(armState(l, l.gear), l.gear),
    speed = h.speed * (1 + w.speed),
    // 疲れているほど、攻撃・番の早さ・守りが落ちる
    weary = wearyOf(l);
  // 知力は、やる気と闘気の使い方にも効く
  t.haste = Math.min(TRAIT_MAX.haste!, t.haste + t.int * POINT.int.haste);
  t.calm = Math.min(TRAIT_MAX.calm!, t.calm + t.int * POINT.int.calm);
  t.fury += t.int * POINT.int.fury;
  arm.burst += t.burst;
  arm.crit += t.keen + w.keen;
  arm.gauge += t.zeal;
  arm.elem += t.int * POINT.int.elem;
  if (l.outfit === 'double') arm.stagger *= o.value;
  return {
    hp: Math.round(
      (PLAYER.hp + LEVEL.hp * (l.lv - 1) + h.hp + w.hp + easeHp(l.room) + t.life) *
        (1 + t.vit * POINT.vit.hp) *
        (1 + (arm.fx.vigor ?? 0)),
    ),
    power:
      h.power *
      (1 + LEVEL.power * (l.lv - 1)) *
      (1 + w.power) *
      (1 + t.power + t.str * POINT.str.power) *
      (1 + t.ruin) *
      (1 - weary),
    speed,
    // 足の速さは、番の早さにも効く
    nimble: (1 + (speed - 1) * 0.6) * (1 + t.dex * POINT.dex.nimble) * (1 - weary),
    taken: Math.max(0.4, 1 - w.guard) * (1 - t.guard) * (1 - (arm.fx.ward ?? 0)) * (1 + weary),
    thrift: (l.outfit === 'vest' ? o.value : 1) * (1 - t.haste),
    arm,
    traits: t,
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
/** 画面に並べる総合ステータス。plus を渡すと、その結晶を灯した後の値。はじめの5つは道の能力値、残りはそれが効いた後の合計 */
export function totalOf(l: Life, h: Build, plus?: Node): Row[] {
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
    row('str', 'atk', '攻撃力', (b.power / (1 + t.ruin)) * a.atk * 100),
    row('str', 'ruin', 'ダメージ', 1 + t.ruin, '%'),
    row('dex', 'keen', '会心率', Math.min(1, a.crit), '%'),
    row('dex', 'burst', '会心ダメージ', a.burst, '%'),
    row('vit', 'hp', '最大HP', b.hp),
    row('vit', 'taken', '被ダメージ', b.taken, '%'),
    row('dex', 'swift', '行動速度', b.nimble * a.speed, '%'),
    row(
      'int',
      'cap',
      'やる気上限',
      PLAYER.gaugeMax + (a.nodes.includes('zeal3') ? BOOST.cap : 0) + t.int * POINT.int.cap,
    ),
    row('int', 'zeal', 'やる気', a.gauge, '%'),
    row('int', 'haste', 'やる気消費', b.thrift, '%'),
    row('int', 'fury', '闘気', (1 + t.fury) * (1 + (a.fx.fury ?? 0)), '%'),
    row('int', 'calm', '闘気消費', 1 - t.calm, '%'),
    row('luck', 'exp', '経験値', (1 + t.exp) * (1 + (a.fx.sage ?? 0)), '%'),
    row('luck', 'shard', 'カケラ', (1 + t.shard) * (1 + (a.fx.hunt ?? 0)), '%'),
    row('luck', 'money', 'ゴールド', (1 + t.money) * (1 + (a.fx.wealth ?? 0)), '%'),
    row('luck', 'rare', '珍敵の出現', 1 + t.luck * POINT.luck.rare, '%'),
  ];
}
