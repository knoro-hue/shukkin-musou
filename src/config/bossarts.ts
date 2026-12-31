import type { FoeAct } from './enemies';
import { SHADOW, type Element } from './look';

/**
 * 名のある相手だけが使う、固有の技。効き目と見た目は、ここで決める。
 * 使う順番の決まり：ふつうの技と固有技を交互に出し、決まった間隔で「構え」を取って、次の番に大技を放つ。
 * 構えている間に体勢を崩せば、大技は止まる。体力が phases の割合を切ると、必ず一度踏みとどまって段階が変わり、すぐに構える
 */
export type BossLook = 'seal' | 'chain' | 'fire' | 'throne' | 'blade' | 'dark';
interface Phase {
  /** 体力の割合 */ at: number;
  line: string;
  /** 威力と、番の早さの倍率 */ power: number;
  pace: number;
  /** 戻る体力の割合 */ heal?: number;
}
export interface BossKit {
  el: Element;
  look: BossLook;
  /** 固有技。dmg は、その相手の力に掛ける倍率 */ arts: FoeAct[];
  /** 予告してから放つ大技と、構えたときの一言 */ ult?: { act: FoeAct; line: string };
  /** 大技の構えに入る間隔（手番）。最後の段階では1つ短い */ every: number;
  phases: Phase[];
}
const el = (a: number, b: number, kind: Element['kind'] = 'light'): Element => ({ kind, a, b });
type More = Partial<FoeAct>;
const swing = (name: string, dmg: number, pose: 'heavy' | 'sweepA' | 'slashA' | 'down', more: More = {}): FoeAct => ({
    name,
    kind: 'swing',
    dmg,
    beats: [1.05],
    poses: [pose],
    heavy: true,
    ...more,
  }),
  quake = (name: string, dmg: number, more: More = {}): FoeAct => ({
    name,
    kind: 'quake',
    dmg,
    beats: [1.05],
    poses: ['down'],
    ...more,
  }),
  buff = (name: string, more: More): FoeAct => ({ name, kind: 'buff', dmg: 0, beats: [0.7], ...more }),
  arte = (name: string, dmg: number, pose: 'heavy' | 'sweepA' | 'down', more: More = {}): FoeAct => ({
    name,
    kind: 'arte',
    dmg,
    beats: [1.05],
    poses: [pose],
    heavy: true,
    pierce: true,
    ...more,
  });

export const KITS: Record<string, BossKit> = {
  // 松浦：技を封じて、時間を奪う
  M: {
    el: el(0xffb040, 0xfff0c0),
    look: 'seal',
    arts: [
      quake('無限会議', 0.8, { seal: 'tech' }),
      { name: '議題増殖', kind: 'rush', dmg: 1.2, beats: [1], heavy: true, drain: 30 },
    ],
    ult: { act: arte('永劫回廊', 2.5, 'heavy', { root: true }), line: '結論は、永遠に先送りだ' },
    every: 4,
    phases: [
      { at: 0.65, line: 'この議題、まだ終わっていない', power: 1.12, pace: 1.1 },
      { at: 0.3, line: '延長だ。夜明けまで続ける', power: 1.15, pace: 1.12 },
    ],
  },
  // 尾崎：奪って、自分のものにする
  C: {
    el: el(0xff3c78, 0xffc8dc),
    look: 'chain',
    arts: [
      { name: '経費差し押さえ', kind: 'chain', dmg: 0.9, beats: [0.85], poses: ['chopL'], drain: 40, heal: 0.03 },
      quake('一律削減', 0, { share: 0.4 }),
    ],
    ult: { act: arte('全額否認・零', 2.3, 'sweepA', { cut: 1 }), line: '貴方の存在を、計上しません' },
    every: 4,
    phases: [
      { at: 0.6, line: 'その命、無駄な支出です', power: 1.1, pace: 1.15 },
      { at: 0.25, line: '残高ごと、消えなさい', power: 1.15, pace: 1.15 },
    ],
  },
  // 佐久間：気合で強くなり続ける
  G: {
    el: el(0xff6a14, 0xffe0a0, 'fire'),
    look: 'fire',
    arts: [
      buff('気合注入', { rage: 0.18 }),
      swing('焦熱・兜割り', 1.5, 'heavy'),
      quake('獅子の咆哮', 0.85, { root: true }),
    ],
    ult: { act: arte('獅子爆炎斧', 2.7, 'down'), line: '魂を燃やせェッ！' },
    every: 4,
    phases: [
      { at: 0.6, line: '気合が足りんッ！', power: 1.15, pace: 1.08 },
      { at: 0.25, line: 'まだだ……まだ立てるッ！', power: 1.2, pace: 1.1, heal: 0.1 },
    ],
  },
  // 永井：奥義を封じ、玉座から裁く
  president: {
    el: el(0x9a6cff, 0xe8dcff),
    look: 'throne',
    arts: [
      quake('鶴の一声', 0.8, { seal: 'special' }),
      buff('全権掌握', { rage: 0.12, heal: 0.05 }),
      swing('首切り', 1.4, 'sweepA', { drain: 25 }),
    ],
    ult: { act: arte('最高決議・天上断罪', 2.7, 'heavy', { cut: 0.5 }), line: '頭が高い。裁きの時間だ' },
    every: 4,
    phases: [
      { at: 0.65, line: '私の前で、立つことを許した覚えはない', power: 1.12, pace: 1.1 },
      { at: 0.3, line: 'この玉座は、まだ空かぬ', power: 1.18, pace: 1.12, heal: 0.05 },
    ],
  },
  // 御堂：一撃が重い
  mido: {
    el: el(0xd01c30, 0xffa89a),
    look: 'blade',
    arts: [swing('更迭', 1.4, 'heavy', { drain: 30 }), quake('粛清の輪', 0, { share: 0.35 })],
    ult: { act: arte('粛清・奈落落とし', 2.6, 'down', { cut: 0.5 }), line: '奈落で、己の無力を数えろ' },
    every: 4,
    phases: [
      { at: 0.6, line: '私を本気にさせた罪は重いぞ', power: 1.12, pace: 1.1 },
      { at: 0.25, line: '全てを、道連れにしてやる', power: 1.15, pace: 1.12 },
    ],
  },
  hiruma: {
    el: el(0x3cff9a, 0xe0ffe8),
    look: 'dark',
    arts: [quake('圧力', 0.8, { drain: 20 })],
    every: 5,
    phases: [],
  },
  hiruma2: {
    el: el(0x3cff9a, 0xe0ffe8),
    look: 'dark',
    arts: [quake('圧力', 0.8, { drain: 20 }), buff('裏金投入', { heal: 0.05, rage: 0.08 })],
    ult: { act: arte('闇決算', 2.2, 'sweepA'), line: '証拠ごと、消えてもらう' },
    every: 5,
    phases: [{ at: 0.5, line: '金なら、いくらでもある', power: 1.1, pace: 1.08 }],
  },
  joker: {
    el: SHADOW,
    look: 'dark',
    arts: [
      { name: '幻影の札', kind: 'chain', dmg: 0.9, beats: [0.85], poses: ['chopL'], seal: 'tech' },
      quake('道化の宴', 0, { share: 0.45 }),
      swing('首狩り', 1.4, 'sweepA', { cut: 0.4 }),
    ],
    ult: { act: arte('切り札・冥府の宣告', 2.6, 'sweepA', { cut: 1 }), line: '最後の一枚を、めくろう' },
    every: 4,
    phases: [
      { at: 0.6, line: 'ショウダウンだ', power: 1.12, pace: 1.12 },
      { at: 0.25, line: '面白い。仮面を外そう', power: 1.18, pace: 1.12 },
    ],
  },
  // リーダーの4人は、固有技を1つずつ
  kawabe: {
    el: el(0xffa040, 0xffe8c0),
    look: 'seal',
    arts: [quake('承認遅延', 0.9, { root: true })],
    every: 5,
    phases: [{ at: 0.4, line: 'その案件、握り潰す', power: 1.12, pace: 1.1 }],
  },
  noguchi: {
    el: el(0x5cc8ff, 0xe0f6ff, 'wind'),
    look: 'blade',
    arts: [{ name: '丸投げ', kind: 'rush', dmg: 1.3, beats: [1], heavy: true, drain: 30 }],
    every: 5,
    phases: [{ at: 0.4, line: '後は任せた、とは言わせん', power: 1.12, pace: 1.1 }],
  },
  nagashima: {
    el: el(0xc070ff, 0xf0dcff),
    look: 'dark',
    arts: [quake('終わらない長話', 0.7, { seal: 'tech' })],
    every: 5,
    phases: [{ at: 0.4, line: '話はまだ、序章だ', power: 1.12, pace: 1.1 }],
  },
  morishita: {
    el: el(0x70e060, 0xe8ffd8, 'earth'),
    look: 'fire',
    arts: [buff('根回し', { rage: 0.12, heal: 0.05 })],
    every: 5,
    phases: [{ at: 0.4, line: '外堀は、もう埋めてある', power: 1.12, pace: 1.1 }],
  },
};
/** 封じられる手番の数と、気合を重ねられる回数 */
export const SEAL_TURNS = 2;
export const RAGE_MAX = 3;
/** 体勢を崩されるたびに、硬さに掛ける倍率 */
export const TOUGHEN = 1.3;
/** 奥の手の威力は、「金剛の極み」の上限をこの倍率まで破る */
export const PIERCE = 2;
