import type { TrackId } from '../audio/tracks';
import { BOSSES, type BossId } from './bosses';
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
  /** 戦いの曲 */ track: TrackId;
  /** 登場で出す異名と、開口一番。幹部の3人は bosses.ts */ bill?: Bill;
}
export interface Bill {
  title: string;
  en: string;
  line: string;
}
const el = (a: number, b: number, kind: Element['kind'] = 'light'): Element => ({ kind, a, b });
type More = Partial<FoeAct>;
const swing = (name: string, dmg: number, pose: 'heavy' | 'cross', more: More = {}): FoeAct => ({
    name,
    kind: 'swing',
    dmg,
    beats: [0.36],
    poses: [pose],
    heavy: true,
    ...more,
  }),
  quake = (name: string, dmg: number, more: More = {}): FoeAct => ({
    name,
    kind: 'quake',
    dmg,
    beats: [0.5],
    poses: ['heavy'],
    ...more,
  }),
  buff = (name: string, more: More): FoeAct => ({ name, kind: 'buff', dmg: 0, beats: [0.7], ...more }),
  arte = (name: string, dmg: number, pose: 'heavy' | 'cross', more: More = {}): FoeAct => ({
    name,
    kind: 'arte',
    dmg,
    beats: [0.4],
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
      { name: '議題増殖', kind: 'rush', dmg: 1.2, beats: [0.42], heavy: true, drain: true },
    ],
    ult: { act: arte('永劫回廊', 2.5, 'heavy', { root: true }), line: '結論は、永遠に先送りだ' },
    track: 'exec',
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
      { name: '経費差し押さえ', kind: 'chain', dmg: 0.9, beats: [0.36], poses: ['chopL'], drain: true, heal: 0.03 },
      quake('一律削減', 0, { share: 0.4 }),
    ],
    ult: { act: arte('全額否認・零', 2.3, 'cross', { cut: 1 }), line: '貴方の存在を、計上しません' },
    track: 'exec',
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
      buff('気合注入', { rage: 0.12 }),
      swing('焦熱・兜割り', 1.5, 'heavy'),
      quake('獅子の咆哮', 0.85, { root: true }),
    ],
    ult: { act: arte('獅子爆炎剣', 2.7, 'heavy'), line: '魂を燃やせェッ！' },
    track: 'exec',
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
      swing('首切り', 1.4, 'cross', { drain: true }),
    ],
    ult: { act: arte('最高決議・天上断罪', 2.7, 'heavy', { cut: 0.5 }), line: '頭が高い。裁きの時間だ' },
    track: 'throne',
    bill: { title: '絶対王政', en: 'THE THRONE', line: 'よかろう。王に挑む顔を、見せてみよ' },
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
    arts: [swing('更迭', 1.4, 'heavy', { drain: true }), quake('粛清の輪', 0, { share: 0.35 })],
    ult: { act: arte('粛清・奈落落とし', 2.6, 'heavy', { cut: 0.5 }), line: '奈落で、己の無力を数えろ' },
    track: 'throne',
    bill: { title: '粛清の判', en: 'PURGE', line: '貴様の人生に、終わりの判を押してやる' },
    every: 4,
    phases: [
      { at: 0.6, line: '私を本気にさせた罪は重いぞ', power: 1.12, pace: 1.1 },
      { at: 0.25, line: '全てを、道連れにしてやる', power: 1.15, pace: 1.12 },
    ],
  },
  hiruma: {
    el: el(0x3cff9a, 0xe0ffe8),
    look: 'dark',
    arts: [quake('圧力', 0.8, { drain: true })],
    track: 'boss',
    bill: { title: '夜逃げの達人', en: 'RUNAWAY', line: '俺を追ったやつは、全員、闇に消えたんだよ' },
    ult: { act: arte('夜逃げ・影隠れ', 1.9, 'cross'), line: '捕まえてみな。影ごとな' },
    every: 5,
    phases: [{ at: 0.5, line: 'まだだ、まだ逃げ切れる', power: 1.06, pace: 1.06 }],
  },
  hiruma2: {
    el: el(0x3cff9a, 0xe0ffe8),
    look: 'dark',
    arts: [quake('圧力', 0.8, { drain: true }), buff('裏金投入', { heal: 0.05, rage: 0.08 })],
    ult: { act: arte('闇決算', 2.2, 'cross'), line: '証拠ごと、消えてもらう' },
    track: 'boss',
    bill: { title: '裏帳簿の亡者', en: 'BLACK BOOK', line: '金こそが、この世の真理だァ！' },
    every: 5,
    phases: [{ at: 0.5, line: '金なら、いくらでもある', power: 1.1, pace: 1.08 }],
  },
  joker: {
    el: SHADOW,
    look: 'dark',
    arts: [
      { name: '幻影の札', kind: 'chain', dmg: 0.9, beats: [0.36], poses: ['chopL'], seal: 'tech' },
      quake('道化の宴', 0, { share: 0.45 }),
      swing('首狩り', 1.4, 'cross', { cut: 0.4 }),
    ],
    ult: { act: arte('切り札・冥府の宣告', 2.6, 'cross', { cut: 1 }), line: '最後の一枚を、めくろう' },
    track: 'joker',
    bill: { title: '冥府の切り札', en: 'THE JOKER', line: 'さあ、運命をめくろう' },
    every: 4,
    phases: [
      { at: 0.6, line: 'ショウダウンだ', power: 1.12, pace: 1.12 },
      { at: 0.25, line: '面白い。仮面を外そう', power: 1.18, pace: 1.12 },
    ],
  },
  // 喜田村：判を待たせ、承認の重みで押し潰す
  kawabe: {
    el: el(0xffa040, 0xffe8c0),
    look: 'seal',
    arts: [quake('承認遅延', 0.9, { root: true }), swing('差し戻し', 1.3, 'heavy', { drain: true })],
    ult: { act: arte('千年決裁', 2.3, 'heavy'), line: '千年待て。それが、私の決裁だ' },
    track: 'leader',
    bill: { title: '千年の決裁者', en: 'THE SEAL', line: '君の未来は、まだ承認待ちだ' },
    every: 4,
    phases: [
      { at: 0.6, line: 'その案件、握り潰す', power: 1.1, pace: 1.08 },
      { at: 0.3, line: '却下だ。存在ごと却下だ', power: 1.12, pace: 1.1 },
    ],
  },
  // 飯打：姿をくらまし、責任ごと斬りつける
  noguchi: {
    el: el(0x5cc8ff, 0xe0f6ff),
    look: 'blade',
    arts: [
      { name: '丸投げ', kind: 'rush', dmg: 1.3, beats: [0.42], heavy: true, drain: true },
      swing('無責任・影抜き', 1.2, 'cross', { cut: 0.3 }),
    ],
    ult: { act: arte('責任転嫁・無明槍', 2.2, 'cross', { cut: 0.5 }), line: '私は見ていない。この世の、何もかも' },
    track: 'leader',
    bill: { title: '無明の丸投げ槍', en: 'THE BLIND SPEAR', line: '後は任せた。……お前の、墓守にな' },
    every: 4,
    phases: [
      { at: 0.6, line: '後は任せた、とは言わせん', power: 1.1, pace: 1.1 },
      { at: 0.3, line: '記憶にない。ゆえに、罪もない', power: 1.12, pace: 1.1 },
    ],
  },
  // 長島：終わらない言葉で縛る
  nagashima: {
    el: el(0xc070ff, 0xf0dcff),
    look: 'dark',
    arts: [
      quake('終わらない長話', 0.7, { seal: 'tech' }),
      { name: '揚げ足取り', kind: 'chain', dmg: 0.9, beats: [0.36], poses: ['chopL'], root: true },
    ],
    ult: {
      act: arte('無限長話・言霊縛り', 2.2, 'cross', { seal: 'tech' }),
      line: '一から話そう。宇宙の、始まりからだ',
    },
    track: 'leader',
    bill: { title: '言霊の語り部', en: 'ENDLESS TALE', line: '少し、いいかね。……永遠に、だ' },
    every: 4,
    phases: [
      { at: 0.6, line: '話はまだ、序章だ', power: 1.1, pace: 1.08 },
      { at: 0.3, line: '要するに、と言ってからが長いのだよ', power: 1.12, pace: 1.1 },
    ],
  },
  // 飯星：手柄を喰らい、しくじりを降らせる、嫌な上司
  iiboshi: {
    el: el(0xff3a5c, 0xffd8a0),
    look: 'throne',
    arts: [
      { name: '手柄横取り', kind: 'rush', dmg: 1.2, beats: [0.42], heavy: true, drain: true, heal: 0.04 },
      quake('公開説教', 0.8, { root: true }),
      swing('君のためを思って', 1.35, 'heavy', { cut: 0.3 }),
    ],
    ult: { act: arte('凶星・百難降臨', 2.3, 'heavy'), line: '君の失敗は、君のもの。君の手柄は……私のものだ' },
    track: 'leader',
    bill: { title: '手柄喰らいの凶星', en: 'THE EVIL STAR', line: '君のためを思って、潰してあげるよ' },
    every: 4,
    phases: [
      { at: 0.6, line: 'その態度、評価に響くよ？', power: 1.1, pace: 1.1 },
      { at: 0.3, line: '私が輝くために、お前が燃え尽きろ！', power: 1.15, pace: 1.12 },
    ],
  },
  // 前島：外堀を埋め、締切で押し潰す
  morishita: {
    el: el(0x70e060, 0xe8ffd8),
    look: 'fire',
    arts: [buff('根回し', { rage: 0.12, heal: 0.05 }), quake('外堀埋め', 0, { share: 0.3 })],
    ult: { act: arte('締切崩落', 2.3, 'heavy', { drain: true }), line: '締切は……たった今だ' },
    track: 'leader',
    bill: { title: '根回しの策士', en: 'DEADLINE', line: 'お前の逃げ道なら、先週のうちに潰してある' },
    every: 4,
    phases: [
      { at: 0.6, line: '外堀は、もう埋めてある', power: 1.1, pace: 1.08 },
      { at: 0.3, line: '時は、我が味方だ', power: 1.12, pace: 1.1 },
    ],
  },
};
/** 登場の場面に出す言葉 */
export const billOf = (key: string): Bill | null => {
  const b = BOSSES[key as BossId];
  return KITS[key]?.bill ?? (b ? { title: b.ability, en: b.abilityEn, line: b.openLine } : null);
};
/** 封じられる手番の数と、気合を重ねられる回数 */
export const SEAL_TURNS = 2;
export const RAGE_MAX = 3;
/** 体勢を崩されるたびに、硬さに掛ける倍率 */
export const TOUGHEN = 1.3;
/** 奥の手の威力は、「金剛の極み」の上限をこの倍率まで破る */
export const PIERCE = 2;
