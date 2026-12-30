import type { SwingRef } from './swings';
import { FLURRY, TEN } from './bladekeys';
import { BARRAGE } from './fistkeys';
import { PACE } from './key';
import type { KeyId } from './keys';

/**
 * 舞台の技の台本。駆け抜け・往復・打ち上げ・空中戦など、立ち位置ごと動く技に使う。
 * 時刻は keys の時計と同じ秒。場所は、相手の元の位置を原点、攻める向きを +z、その左手側を +x とする
 */
export interface Mark {
  t: number;
  /** 書いていない所は、1つ前のまま */ z?: number;
  x?: number;
  y?: number;
  /** 向き（rad）。主人公は 0 で攻める向き、相手は 0 で主人公の元の位置を向く */ face?: number;
  /** この印へ入る速さ。0 でなめらか、1 で一定、大きいほど加速、負なら減速 */ e?: number;
}
export interface FoeMark extends Mark {
  /** 呑まれて見えなくなる、また現れる */ gone?: boolean;
  /** 渦に巻かれて回る半径（m）と、角度（rad） */ r?: number;
  a?: number;
  /** この印からの姿勢 */ key?: KeyId;
}
/** ユニット必殺での、猫の印 */
export interface CatMark extends Mark {
  /** 場所の原点。省くと相手の元の位置。hero は主人公の前、head は倒れた相手の顔 */ on?: 'hero' | 'head';
  /** この印からの姿勢と、前へ転がる速さ（rad/秒） */ pose?: import('../render/cat').CatPose;
  spin?: number;
  /** 体の大きさの倍率 */ size?: number;
}
export interface StageHit {
  at: number;
  whip: number;
  /** 当たって止まる長さ */ stop: number;
  /** 相手のやられ動作。宙で操っている間は要らない */ show?: KeyId;
  /** 途中の一撃で押す勢いと、締めで飛ばす勢い（m/秒）。押す向きは攻める向き */ push?: number;
  fling?: readonly [number, number];
  /** 押す向き（rad）。省くと攻める向き */ way?: number;
  /** 倒れた相手を、起こさずに打つ */ lie?: boolean;
  /** 途中の光（render/arts.ts） */ art?: import('../render/arts').ArtId;
  /** 打つ部位。拳と蹴りの光と軌跡は、ここから出る */ by?: 'handL' | 'handR' | 'legL2' | 'legR2' | 'footR';
  /** 銃の1発。離れていても当たる */ shot?: boolean;
  /** 光を相手の体からずらす高さ（m） */ high?: number;
  /** 背後からの一撃。相手は振り向かず、前へ崩れる */ back?: boolean;
  /** 前へ回らずにそのまま倒れ、起き上がるまで伸びている秒数 */ flat?: number;
}
export type CueId =
  /** 蹴りの、床まで割る衝撃 */
  | 'crush'
  /** 真上へ跳び、下から上へ残像を並べて消える。v は消えている秒数 */
  | 'ladder'
  /** 走り抜けた跡に巻く風。v は秒数 */
  | 'zephyr'
  /** 相手に重なる照準 */
  | 'scope'
  /** 床をえぐって走る、束ねた雷。v は秒数 */
  | 'ruin'
  /** 相手の背のずっと後ろに据えたカメラ。v は秒数 */
  | 'await'
  /** 必殺の名前を叫ぶ */
  | 'name'
  /** こぶしをほどき、球を包む手にする。v は秒数 */
  | 'cup'
  /** 姿が透けて消える・また現れる。v は秒数 */
  | 'melt'
  | 'emerge'
  /** 雷をまとわない弾。当たった所で、雷が弾ける */
  | 'slug'
  | 'dust'
  /** 目で追える速さの駆け込みと、飛び立ち。残像を引く */
  | 'dash'
  /** 決め台詞を、この時刻に言う。書かなければ、締めの一撃で言う */
  | 'shout'
  | 'cry'
  | 'face'
  | 'kiai'
  | 'skybeam'
  | 'mince'
  | 'flock'
  | 'supernova'
  | 'skyray'
  | 'reload2'
  | 'launch'
  | 'pit'
  | 'airburst'
  | 'frostblade'
  | 'blizzard'
  | 'gather'
  | 'ghost'
  | 'streak'
  | 'crack'
  | 'plunge'
  | 'petals'
  | 'lift'
  | 'fall'
  | 'crash'
  | 'roar'
  | 'leap'
  | 'flash'
  | 'line'
  | 'hush'
  | 'burst'
  | 'banner'
  /** 拳 */
  | 'cutin'
  | 'blink'
  | 'flame'
  | 'kindle'
  | 'inferno'
  | 'cinder'
  | 'boom'
  | 'fist'
  | 'wall'
  | 'wolf'
  | 'ball'
  | 'beam'
  | 'speed'
  /** 太刀 */
  | 'ice'
  | 'icefall'
  | 'shatter'
  | 'dark'
  | 'shing'
  | 'line1'
  | 'title'
  | 'samurai'
  | 'nine'
  /** 銃 */
  | 'reload'
  | 'fire'
  | 'storm'
  | 'lock'
  /** 太刀（その場から放つ斬撃・もや・氷の世界） */
  | 'charge'
  | 'haze'
  | 'vanish'
  | 'appear'
  | 'crescent'
  | 'freeze'
  | 'icecut'
  /** 魔導書 */
  | 'blackburst'
  | 'cloud'
  | 'judge'
  | 'spears'
  | 'glacier'
  | 'catpaw'
  | 'catball'
  | 'catorb'
  | 'catgrow'
  | 'catstomp'
  | 'claws'
  | 'chillblade'
  | 'fade'
  | 'siege'
  | 'volley'
  | 'nova'
  | 'rift'
  | 'soul'
  | 'sun'
  | 'sunfall'
  | 'inferna'
  | 'stow'
  | 'unwrap'
  | 'blackarm'
  | 'prowl'
  | 'devour'
  | 'tempest'
  | 'redball'
  | 'blackhole'
  | 'still'
  | 'ride'
  | 'sheathe'
  | 'unsheathe'
  | 'sonic'
  | 'soar'
  /** 守り神の霊・連打・火の玉 */
  | 'guard'
  | 'maul'
  | 'wish'
  | 'hurl'
  | 'doom'
  /** 残像たち・音速・刃に宿る気 */
  | 'gust'
  | 'converge'
  | 'legion'
  | 'encircle'
  | 'abyss'
  | 'flit'
  | 'imbue'
  | 'rend'
  /** 足元を撃つ・雷の光線 */
  | 'feet'
  | 'verdict';
export type StageShot =
  | 'titan'
  | 'titanB'
  | 'titanC'
  | 'aloft'
  | 'plate'
  | 'ambush'
  | 'crossed'
  | 'crater'
  | 'swarm'
  | 'eruption'
  | 'hurl'
  | 'barrel'
  | 'meteor'
  | 'iai'
  | 'low'
  | 'side'
  | 'pass'
  | 'charge'
  | 'top'
  | 'front'
  | 'over'
  | 'calm'
  | 'stab'
  | 'tower'
  | 'climb'
  | 'drop'
  | 'power'
  | 'air'
  | 'land'
  | 'duel'
  | 'bloom'
  | 'idol'
  | 'above'
  | 'plunge'
  | 'rise'
  | 'wind'
  | 'blown'
  | 'rush'
  | 'beamA'
  | 'beamB'
  | 'skid'
  | 'ground'
  | 'wide'
  | 'ring'
  | 'gunA'
  | 'gunB'
  | 'whirl'
  | 'head'
  | 'floor'
  | 'near'
  | 'heaven'
  | 'struck'
  | 'stormhead'
  | 'impale'
  | 'catsky'
  | 'catpress'
  | 'siegeA'
  | 'gulf'
  | 'sunup'
  | 'beast'
  | 'beastB'
  | 'arm'
  | 'fogged'
  | 'summit'
  /** 斜めに降る蹴り / 馬乗りの2人 / 雷の束と、えぐれる床 */
  | 'dive'
  | 'astride'
  | 'doom'
  /** 逆手の連撃を、低い所から / 向かってくる主人公を、相手の背中ごしに */
  | 'weave'
  | 'advent'
  | 'cradle'
  | 'takeoff'
  | 'zenith'
  | 'dunk'
  | 'skeet'
  | 'orbit'
  | 'heavenly'
  | 'crown'
  | 'blastoff'
  | 'rays';
export interface Stage {
  keys: KeyId;
  /** 走り込みを終える、相手までの距離（m） */ gap: number;
  /** 武器の振りの数と合わせる、軌跡の付け方 */ ref: SwingRef;
  path: readonly Mark[];
  foe?: readonly FoeMark[];
  cat?: readonly CatMark[];
  /** 全員を1か所へ集める時刻と、元の並びへ散らす時刻 */ herd?: readonly [number, number];
  /** 倒れた相手の、いまいる場所を原点にし、起き上がらせない */ pin?: boolean;
  hits: readonly StageHit[];
  cuts: readonly { t: number; shot: StageShot; side?: 1 | -1; blend?: number }[];
  cues: readonly (readonly [number, CueId, number?])[];
  end: number;
  /** 天井を外す */ sky?: boolean;
  /** 台本の中に、自分のカットインがある。始めの名乗りは短くする */ own?: boolean;
  /** 全員に当てる */ all?: boolean;
  /** 宙でも、体を相手へ倒さない */ level?: boolean;
  /** 走り込まず、いまいる所から始める */ stay?: boolean;
  /** 走り込みの速さの倍率 */ fast?: number;
  /** 動き出す前に、顔のカットインだけを見せる秒数 */ lead?: number;
  /** そのカットインの前に、名乗りの構えを見せる秒数 */ ready?: number;
  /** 名乗りの構えから、二刀を逆手に持つ */ back?: boolean;
  /** 宙で体を相手へ倒す割合。省くと 1 */ lean?: number;
  /** 名乗りの構えも省き、技を選んだらすぐに始める */ swift?: boolean;
  /** 術。立ったまま、詠唱の後に放つ。rite は両手の形（rites.ts）の出番 */ cast?: boolean;
  rite?: readonly (readonly [number, string])[];
  /** 締めの光の形を出さない。台本の光だけで見せる */ bare?: boolean;
  /** 相手を高く打ち上げる。大きな相手には使えない */ lift?: boolean;
  /** 必殺・奥義のうち、大きな相手にも同じものを見せる */ any?: boolean;
  /** 始めの立ち位置のずれを消していく時刻。間合いより遠くから始める技に使う */ glide?: readonly [number, number];
}
const PI = Math.PI,
  /** 術者の立つ所 */ AFAR = 5.2,
  /** 術の当たり。離れていても届く */ zap = (at: number, stop: number, more: Partial<StageHit> = {}): StageHit => ({
    at,
    whip: 0.05,
    stop,
    shot: true,
    ...more,
  }),
  /** 左手を伸ばしたまま、術を保つ */ spell = (
    q: Pick<Stage, 'hits' | 'cuts' | 'cues' | 'end'> & Partial<Stage>,
  ): Stage => ({
    keys: 'vow',
    gap: AFAR,
    ref: 'invoke',
    cast: true,
    rite: [[0, 'release']],
    path: [{ t: 0, z: -AFAR }],
    ...q,
  });
/** 時刻を付け替えて、速くした台本 */
const brisk = (at: (t: number) => number, S: Stage): Stage => ({
    ...S,
    glide: S.glide && [at(S.glide[0]), at(S.glide[1])],
    path: S.path.map((q) => ({ ...q, t: at(q.t) })),
    foe: S.foe?.map((q) => ({ ...q, t: at(q.t) })),
    cat: S.cat?.map((q) => ({ ...q, t: at(q.t) })),
    hits: S.hits.map((q) => ({ ...q, at: at(q.at), whip: q.whip * 0.6, stop: q.stop * 0.8 })),
    cuts: S.cuts.map((q) => ({ ...q, t: at(q.t), blend: q.blend && q.blend * 0.6 })),
    cues: S.cues.map(([t, ...q]) => [at(t), ...q] as const),
    end: at(S.end),
  }),
  /** 時刻だけを付け替える。当たりの重さは変えない */
  timed = (at: (t: number) => number, S: Stage): Stage => ({
    ...S,
    glide: S.glide && [at(S.glide[0]), at(S.glide[1])],
    path: S.path.map((q) => ({ ...q, t: at(q.t) })),
    foe: S.foe?.map((q) => ({ ...q, t: at(q.t) })),
    cat: S.cat?.map((q) => ({ ...q, t: at(q.t) })),
    hits: S.hits.map((q) => ({ ...q, at: at(q.at) })),
    cuts: S.cuts.map((q) => ({ ...q, t: at(q.t) })),
    cues: S.cues.map(([t, ...q]) => [at(t), ...q] as const),
    end: at(S.end),
  }),
  /** 九十九乱舞で、i 回目に現れる所。相手の周りへ、大きく散らす */
  around = (i: number) => {
    const q = i * 2.4 + 0.5,
      r = 1.02 + (i % 3) * 0.14;
    return { z: -Math.cos(q) * r, x: Math.sin(q) * r, face: -q, y: i % 4 === 2 ? 0.9 : 0 };
  };
/** 十殺陣で走る星形の角。相手のすぐわきを通って、毎回、反対側へ抜ける */
const LEG = 0.15,
  STAR_LEAN = -Math.PI / 20,
  STAR = Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI + Math.PI * 0.9 * i;
    return { z: +(Math.cos(a) * 2.3).toFixed(3), x: +(Math.sin(a) * 2.3).toFixed(3) };
  });
export const STAGES = {
  rasen: brisk(PACE.rasen, {
    keys: 'rasen',
    gap: 1.75,
    ref: 'slashA',
    // 走り込みは省き、開始の位置から一息に間合いへ飛び込む
    stay: true,
    glide: [0.01, 0.11],
    path: [
      { t: 0, z: -1.75, x: 0, y: 0, face: 0 },
      { t: 0.16, z: -1.55 },
      { t: 0.28, z: -1.1, e: 2 },
      { t: 0.54, z: -1.02, face: PI * 2.5, e: 1 },
      { t: 0.72, z: -1.0, face: PI * 4.5, e: 1 },
      { t: 0.98, z: -1.3, face: PI * 6, e: -1.6 },
      { t: 1.06, z: -1.5 },
      { t: 1.3, z: -1.35, y: 1.5, e: -2 },
      { t: 1.4, z: -1.25, y: 1.56 },
      { t: 1.54, z: -0.95, y: 0, e: 2 },
    ],
    hits: [
      { at: 0.28, whip: 0.1, stop: 0.07, show: 'cut', push: 0.3, art: 'kesa' },
      { at: 0.41, whip: 0.1, stop: 0.02, show: 'cut~', push: 0.1, art: 'whirl' },
      { at: 0.54, whip: 0.13, stop: 0.03, show: 'cut', push: 0.2, art: 'helix' },
      { at: 0.72, whip: 0.13, stop: 0.03, show: 'cut~', push: 0.2, art: 'helix' },
      { at: 0.86, whip: 0.1, stop: 0.02, show: 'cut', push: 0.1, art: 'whirl' },
      { at: 1.52, whip: 0.12, stop: 0.17, show: 'chin', fling: [2.6, 3.4] },
    ],
    cuts: [
      { t: 0, shot: 'side' },
      { t: 0.36, shot: 'over', blend: 0.18 },
      { t: 1.0, shot: 'front', blend: 0.14 },
      { t: 1.42, shot: 'low', blend: 0.1 },
    ],
    cues: [
      [0.16, 'dust'],
      [0.24, 'ghost'],
      [0.42, 'ghost'],
      [0.6, 'ghost'],
      [0.8, 'ghost'],
      [0.9, 'dust'],
      [1.08, 'leap'],
      [1.53, 'crack'],
    ],
    end: 2.1,
  }),
  todome: {
    keys: 'todome',
    gap: 0,
    ref: 'xcut',
    pin: true,
    level: true,
    path: [
      { t: 0, z: -1.2, x: 0, y: 0, face: 0 },
      { t: 0.14, z: -1.3 },
      { t: 0.4, z: -0.75, y: 2.1, e: -2 },
      { t: 0.54, z: -0.55, y: 2.2 },
      { t: 0.7, z: -0.44, y: 0, e: 2 },
    ],
    hits: [{ at: 0.7, whip: 0.14, stop: 0.18, lie: true }],
    cuts: [
      { t: 0, shot: 'front', blend: 0.16 },
      { t: 0.56, shot: 'stab', blend: 0.1 },
    ],
    cues: [
      [0.15, 'leap'],
      [0.5, 'flash'],
      [0.71, 'plunge'],
    ],
    end: 1.5,
  },
  senjin: {
    keys: 'senjin',
    gap: 1.52,
    ref: 'flat',
    sky: true,
    lift: true,
    path: [
      { t: 0, z: -1.52, x: 0, y: 0, face: 0 },
      { t: 0.16, z: -1.52, face: -0.5, e: -2 },
      { t: 0.3, z: -1.5, face: PI * 0.7, e: 1.6 },
      { t: 0.7, face: PI * 5, e: 1 },
      { t: 1.3, z: -1.5, face: PI * 15, e: 1.1 },
      { t: 1.6, z: -1.5, face: PI * 18, e: -1.6 },
      { t: 2.3, z: -1.5 },
      { t: 2.75, z: -2.5, face: PI * 19 },
      { t: 4.2, z: -2.6 },
    ],
    herd: [0.4, 2.7],
    foe: [
      { t: 0.7, z: 0, x: 0, y: 0, face: 0, r: 0, a: 0, key: 'limp' },
      { t: 1.1, y: 2.2, face: 7, r: 0.5, a: 4, e: 1.6 },
      { t: 1.7, y: 10, face: 18, r: 0.8, a: 11, e: 1 },
      { t: 2.3, y: 20, face: 30, r: 0.5, a: 18, e: -1.4 },
      { t: 2.62, y: 20.4, face: 33, r: 0.1, a: 19 },
      { t: 3.42, z: 0.5, y: 0, face: PI * 12, r: 0, e: 2 },
    ],
    hits: [
      { at: 0.3, whip: 0.1, stop: 0.05, show: 'cut', art: 'whirl' },
      { at: 0.48, whip: 0.1, stop: 0.04, show: 'cut~', art: 'whirl' },
      { at: 0.66, whip: 0.1, stop: 0.04, show: 'cut', art: 'whirl' },
      { at: 0.84, whip: 0.1, stop: 0.03, art: 'whirl' },
      // 竜巻の中では、落ちて床に着くまで、ずっと刻まれ続ける
      ...Array.from({ length: 26 }, (_, i) => ({
        at: +(0.94 + i * 0.095).toFixed(3),
        whip: 0.04,
        stop: 0.004,
        shot: true,
      })),
      { at: 3.42, whip: 0.1, stop: 0.16, lie: true },
    ],
    cuts: [
      { t: 0, shot: 'over' },
      { t: 0.92, shot: 'tower', blend: 0.25 },
      { t: 1.9, shot: 'climb', blend: 0.4 },
      { t: 2.66, shot: 'drop' },
    ],
    cues: [
      [0.18, 'dust'],
      [0.4, 'ghost'],
      [0.7, 'ghost'],
      [0.74, 'petals'],
      [0.8, 'lift'],
      [0.86, 'mince', 2.54],
      [1.0, 'ghost'],
      [1.56, 'shout'],
      [2.62, 'fall'],
      [3.43, 'crash'],
    ],
    end: 4.2,
  },
  fusatsu: timed(PACE.fusatsu, {
    keys: 'fusatsu',
    gap: 2.7,
    ref: 'open',
    stay: true,
    back: true,
    glide: [0.1, 0.34],
    path: [
      { t: 0, z: -2.7, x: 0, y: 0, face: 0 },
      { t: 0.34, z: STAR[0].z, x: STAR[0].x },
      // 星を描くように、相手のわきを10回駆け抜ける
      ...TEN.slice(0, 9).flatMap((t, i) => {
        const p = STAR[i],
          q = STAR[i + 1],
          face = Math.PI * 0.9 * i + STAR_LEAN;
        return [
          { t: +(t - LEG / 2).toFixed(3), ...p, face, e: 1 },
          { t: +(t + LEG / 2).toFixed(3), ...q, e: 1 },
        ];
      }),
      // 最後は、相手の背のずっと後ろのカメラへ向かって踏み込み、進みながらX字に斬り抜ける
      { t: 2.4, ...STAR[9], face: Math.PI * 8.1 + STAR_LEAN },
      { t: 2.52, z: STAR[9].z * 0.62, x: STAR[9].x * 0.62, e: 1.6 },
      { t: 2.7, z: STAR[10].z * 0.6, x: STAR[10].x * 0.6, e: 1 },
      { t: 2.86, z: STAR[10].z * 1.35, x: STAR[10].x * 1.35, e: 1 },
      { t: 3.2, z: STAR[10].z * 1.7, x: STAR[10].x * 1.7, e: -3 },
    ],
    hits: TEN.map((at, i) => ({
      at,
      whip: 0.06,
      stop: i === 9 ? 0.2 : 0.03,
      show: i === 9 ? ('chin' as const) : i % 2 ? ('cut~' as const) : ('cut' as const),
      way: Math.PI * 0.9 * i + STAR_LEAN,
      ...(i === 9
        ? { fling: [1.4, 3.4] as const, art: 'cruciate' as const }
        : { push: 0, art: (['passing', 'recut', 'kesa', 'whirl'] as const)[i % 4] }),
    })),
    cuts: [
      { t: 0, shot: 'over' },
      { t: 0.4, shot: 'weave', blend: 0.14 },
      { t: 2.3, shot: 'advent' },
    ],
    cues: [
      [0.05, 'flit', 0.3],
      ...TEN.slice(0, 9).flatMap((t, i) => [
        [+(t - 0.06).toFixed(3), 'ghost'] as const,
        [t, 'streak'] as const,
        ...(i % 2 ? [[+(t + 0.03).toFixed(3), 'flit', 0.05] as const] : []),
      ]),
      [2.3, 'await', 1.3],
      [2.4, 'flash'],
      [2.44, 'ghost'],
      [2.66, 'ghost'],
      [TEN[9], 'streak'],
      [2.52, 'dust'],
      [2.9, 'dust'],
    ],
    end: 4,
  }),
  soei: {
    keys: 'soei',
    gap: 3.2,
    ref: 'xcut',
    lift: true,
    stay: true,
    glide: [0.12, 0.36],
    path: [
      { t: 0, z: -3.2, x: 0, y: 0, face: 0 },
      { t: 0.12, z: -3.2 },
      // 懐へ、残像を引いて駆け込む
      { t: 0.38, z: -0.92, e: 1.4 },
      { t: 0.5, z: -0.8, y: 0.22, e: 1.4 },
      { t: 0.68, z: -1.1, y: 1.25, e: -1.6 },
      { t: 0.96, z: -1.7, y: 0, e: 1.7 },
      { t: 1.12, z: -1.7 },
      // 打ち上げた相手を追い越して、さらに上へ
      { t: 1.56, z: -0.95, y: 8.2, e: -1.7 },
      { t: 2.6, z: -0.9, y: 8.5 },
      { t: 2.74, z: -0.78, y: 5.1, e: 1.6 },
      { t: 3.0, z: -0.74, y: 0, e: 1.3 },
      { t: 3.9, z: -0.8 },
      { t: 4.5, z: -1.5 },
      { t: 4.9, z: -1.5 },
    ],
    foe: [
      { t: 0.5, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 1.2, y: 4.3, z: 0.12, face: PI * 2, e: -2 },
      { t: 2.6, y: 4.8, z: 0.1 },
      { t: 2.74, y: 4.7, z: 0.1, key: 'fell' },
      { t: 3.0, y: 0, z: 0.16, e: 1.3 },
    ],
    hits: [
      { at: 0.5, whip: 0.1, stop: 0.13, by: 'footR', art: 'soar' },
      { at: 2.74, whip: 0.1, stop: 0.12, art: 'crucifix' },
      { at: 3.01, whip: 0.1, stop: 0.24, lie: true },
    ],
    cuts: [
      { t: 0, shot: 'takeoff' },
      { t: 0.44, shot: 'low', blend: 0.1 },
      { t: 1.1, shot: 'takeoff', blend: 0.14 },
      { t: 1.52, shot: 'zenith', blend: 0.3 },
      { t: 2.6, shot: 'dunk', blend: 0.1 },
      { t: 3.1, shot: 'crater', blend: 0.3 },
    ],
    cues: [
      [0.12, 'dash', 0.26],
      [0.96, 'dust'],
      [1.12, 'launch', 0.44],
      [1.56, 'imbue', 0.94],
      [1.66, 'cutin', 0.8],
      [2.52, 'flash'],
      [2.56, 'name'],
      [2.62, 'ghost'],
      [3.01, 'rend'],
      [3.01, 'boom', 1.1],
    ],
    end: 4.9,
  },
  /** 夜叉・空中乱斬 */
  yasha: brisk(PACE.yasha, {
    keys: 'yasha',
    gap: 1.5,
    ref: 'xcut',
    // 走り込まない。離れた所から、最初から最高速で懐へ飛び込む
    stay: true,
    glide: [0, 0.22],
    swift: true,
    own: true,
    // 先に顔のカットインを見せる
    lead: 0.72,
    // カットインの前の構え。螺旋・双刃舞と同じ形
    ready: 0.6,
    lift: true,
    path: [
      { t: 0, z: -1.5, x: 0, y: 0, face: 0 },
      { t: 0.13, z: -1.2, e: 1 },
      { t: 0.24, z: -0.66, y: 0.12, e: 1.6 },
      { t: 0.38, z: -0.7, y: 0.1 },
      { t: 0.5, z: -0.9, y: 0 },
      { t: 0.66, z: -0.86, y: 2.3, e: -1.6 },
      { t: 0.92, z: -0.8, y: 2.6, face: 0 },
      { t: 1.24, z: -0.76, y: 2.9, face: PI * 2, e: 1 },
      { t: 1.36, z: -0.72, y: 2.5, e: 1.4 },
      { t: 1.6, z: -0.9, y: 0, e: 1.6 },
      { t: 2.4, z: -1.1 },
    ],
    foe: [
      { t: 0.25, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 0.66, z: 0.1, y: 2.3, e: -2 },
      { t: 1.36, z: 0.16, y: 2.7, face: PI * 2, e: 1 },
      { t: 1.52, z: 0.3, y: 0, e: 1.6, key: 'fell' },
    ],
    hits: [
      { at: 0.24, whip: 0.1, stop: 0.12, by: 'legR2', art: 'rise' },
      ...[0.72, 0.82, 0.92, 1.02, 1.12].map((at) => ({ at, whip: 0.07, stop: 0.02, art: 'whirl' as const })),
      { at: 1.36, whip: 0.1, stop: 0.1, art: 'crucifix' },
      { at: 1.53, whip: 0.05, stop: 0.14, lie: true },
    ],
    cuts: [
      { t: 0, shot: 'duel' },
      { t: 0.22, shot: 'low', blend: 0.08 },
      { t: 0.54, shot: 'air', blend: 0.14 },
      { t: 1.3, shot: 'plunge', blend: 0.1 },
      { t: 1.66, shot: 'ground', blend: 0.3 },
    ],
    cues: [
      [0, 'dash', 0.14],
      [0.5, 'leap'],
      [0.7, 'ghost'],
      [0.9, 'ghost'],
      [1.1, 'ghost'],
      [1.53, 'crash'],
    ],
    end: 2.4,
  }),
  /** 絶界・九十九乱舞 */
  tsukumo: timed(PACE.tsukumo, {
    keys: 'tsukumo',
    gap: 2.7,
    ref: 'xcut',
    any: true,
    // 一歩も歩かず、その場に残像を残して消える
    stay: true,
    glide: [0.5, 0.56],
    path: [
      { t: 0, z: -2.7, x: 0, y: 0, face: 0 },
      { t: 0.5, z: -2.7 },
      // 真上へ跳び上がる。通った跡に、下から上へ残像が並ぶ
      { t: 0.545, z: -2.7, y: 6.4, e: -1.6 },
      { t: 0.56, z: -2.7, y: 6.6 },
      ...FLURRY.flatMap((t, i) => [
        { t: +(t - 0.052).toFixed(3), ...around(i), e: 1 },
        { t: +(t + 0.03).toFixed(3), ...around(i) },
      ]),
      { t: 3.04, z: -1.9, x: 0, y: 0, face: 0, e: 1 },
      // 空へ翔け上がり、真上で二刀を振りかぶる
      { t: 3.4, z: -0.95, y: 6.6, e: -1.8 },
      { t: 3.86, z: -0.9, y: 6.9 },
      { t: 4.0, z: -0.8, y: 0, e: 1.7 },
      { t: 5.7, z: -0.8 },
    ],
    hits: [
      ...FLURRY.map((at, i) => ({
        at,
        whip: 0.06,
        stop: i % 6 === 5 ? 0.03 : 0.008,
        show: i % 2 ? ('cut' as const) : ('cut~' as const),
        art: 'myriad' as const,
      })),
      { at: 4.0, whip: 0.12, stop: 0.28, show: 'gut', art: 'crucifix', fling: [2.4, 7] },
    ],
    cuts: [
      { t: 0, shot: 'crossed' },
      { t: 0.49, shot: 'takeoff', blend: 0.1 },
      { t: 0.576, shot: 'swarm' },
      { t: 1.9, shot: 'swarm', side: -1 },
      { t: 3.02, shot: 'takeoff', blend: 0.1 },
      { t: 3.38, shot: 'zenith', blend: 0.24 },
      { t: 3.84, shot: 'dunk', blend: 0.08 },
      { t: 4.12, shot: 'crater', blend: 0.3 },
    ],
    cues: [
      [0.05, 'gather'],
      [0.5, 'abyss', 3.4],
      [0.5, 'ladder', 0.85],
      [0.6, 'legion', 2.36],
      [3.05, 'launch', 0.34],
      [3.4, 'encircle', 0.4],
      [3.62, 'hush'],
      // 最後の一撃へ落ちながら、奥義の名を叫ぶ
      [3.76, 'name'],
      [3.86, 'ghost'],
      [4.0, 'converge'],
      [4.02, 'pit', 1.7],
      [4.5, 'title', 1],
    ],
    end: 5.7,
  }),
  // --- 拳 ---
  tettsui: timed(PACE.tettsui, {
    keys: 'tettsui',
    gap: 2.6,
    ref: 'dive',
    lift: true,
    own: true,
    swift: true,
    stay: true,
    glide: [0.08, 0.36],
    path: [
      { t: 0, z: -2.6, x: 0, y: 0, face: 0 },
      { t: 0.08, z: -2.6 },
      // その場から、一気に空へ飛び立つ
      { t: 0.36, z: -0.6, y: 4.2, e: -1.8 },
      { t: 1.0, z: -0.4, y: 4.4 },
      { t: 1.12, z: -0.38, y: 1.62, e: 1.6 },
      { t: 1.4, z: -0.42, y: 0.75, e: 1 },
      { t: 1.5, z: -0.62, y: 0, e: 1.6 },
    ],
    foe: [
      { t: 1.18, z: 0, x: 0, y: 0, face: 0, key: 'gut' },
      { t: 1.44, z: 0.05 },
    ],
    hits: [
      { at: 1.12, whip: 0.08, stop: 0.03, by: 'handR', show: 'gut', high: 0.7, art: 'flurry' },
      { at: 1.18, whip: 0.05, stop: 0.02, by: 'handL', high: 0.6, art: 'flurry' },
      { at: 1.24, whip: 0.05, stop: 0.02, by: 'handR', high: 0.45, art: 'flurry' },
      { at: 1.3, whip: 0.05, stop: 0.02, by: 'handL', high: 0.3, art: 'flurry' },
      { at: 1.36, whip: 0.05, stop: 0.02, by: 'handR', high: 0.2, art: 'flurry' },
      { at: 1.5, whip: 0.1, stop: 0.18, by: 'handR', show: 'chin', fling: [3.4, 8] },
    ],
    cuts: [
      { t: 0, shot: 'charge' },
      { t: 0.06, shot: 'takeoff', blend: 0.1 },
      { t: 0.42, shot: 'above', blend: 0.16 },
      { t: 1.0, shot: 'plunge', blend: 0.1 },
      { t: 1.56, shot: 'ground', blend: 0.3 },
    ],
    cues: [
      [0, 'cutin', 0.68],
      [0.07, 'launch', 0.28],
      [0.9, 'fist', 1],
      [1.02, 'ghost'],
      [1.51, 'boom', 1.4],
    ],
    end: 2.4,
  }),
  shoten: {
    keys: 'shoten',
    gap: 1.5,
    ref: 'upper',
    // 近づくのは1.5倍の速さで
    fast: 1.5,
    lift: true,
    path: [
      { t: 0, z: -1.5, x: 0, y: 0, face: 0 },
      { t: 0.28, z: -1.15 },
      { t: 0.38, z: -0.86, y: 0.05, e: 2 },
      { t: 0.9, z: -0.62, y: 2.9, face: PI * 2, e: -1.7 },
      { t: 1.0, y: 2.95, face: PI * 2.3 },
      { t: 1.4, z: -0.9, y: 0, face: PI * 4, e: 1.6 },
    ],
    foe: [
      { t: 0.4, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 0.92, z: 0.15, y: 3.0, e: -1.7 },
    ],
    hits: [
      { at: 0.38, whip: 0.09, stop: 0.12, by: 'handR', show: 'gut', art: 'soar' },
      { at: 0.56, whip: 0.05, stop: 0.03, by: 'handR', high: -0.4, art: 'jab' },
      { at: 0.7, whip: 0.05, stop: 0.03, by: 'handR', high: -0.4, art: 'jab' },
      { at: 0.86, whip: 0.06, stop: 0.16, by: 'handR', show: 'chin', fling: [0.8, 5.5] },
    ],
    cuts: [
      { t: 0, shot: 'wind' },
      { t: 0.32, shot: 'rise', blend: 0.1 },
      { t: 1.3, shot: 'skid', blend: 0.3 },
    ],
    cues: [
      [0.04, 'kindle', 0.32],
      [0.34, 'inferno', 0.62],
      [0.4, 'leap'],
      [0.87, 'cinder', 1],
      [1.41, 'dust'],
    ],
    end: 2.0,
  },
  zero: timed(PACE.zero, {
    keys: 'zero',
    gap: 3.4,
    ref: 'straight',
    own: true,
    swift: true,
    stay: true,
    glide: [0.98, 1.1],
    path: [
      { t: 0, z: -3.4, x: 0, y: 0, face: 0 },
      { t: 0.98, z: -3.4 },
      // 溜めを解いた瞬間に、懐まで詰める
      { t: 1.1, z: -1.34, e: 1.3 },
      { t: 1.16, z: -1.14, e: 1 },
      { t: 1.28, z: -1.06, e: -2 },
    ],
    hits: [{ at: 1.16, whip: 0.1, stop: 0.28, by: 'handR', show: 'gut', high: -0.12, fling: [23, 5.2] }],
    cuts: [
      { t: 0, shot: 'charge' },
      { t: 0.95, shot: 'duel', blend: 0.08 },
      { t: 1.32, shot: 'blown', blend: 0.22 },
    ],
    cues: [
      [0.06, 'fist', 1.95],
      [0.12, 'cutin', 0.7],
      [0.24, 'dust'],
      [0.97, 'crack'],
      [0.98, 'shout'],
      [0.98, 'dash', 0.12],
      [1.17, 'speed'],
      [1.18, 'boom', 0.6],
      [1.24, 'wall'],
    ],
    end: 2.35,
  }),
  zetsu: {
    keys: 'zetsu',
    gap: 3.6,
    ref: 'straight',
    lift: true,
    stay: true,
    level: true,
    bare: true,
    glide: [0.1, 0.4],
    path: [
      { t: 0, z: -3.6, x: 0, y: 0, face: 0 },
      { t: 0.14, z: -3.6 },
      // 床を蹴って、一気に空へ
      { t: 0.5, z: -3.5, y: 5, e: -2 },
      { t: 0.68, z: -3.4, y: 5.2 },
      // 右足をまっすぐ伸ばし、斜めに突っ込む
      { t: 1.0, z: -0.78, y: 0.72, e: 1.7 },
      // 蹴り倒した相手の上へ、そのまままたがる
      { t: 1.1, z: -0.5, y: 0.7 },
      { t: 1.3, z: 0.36, y: 0, e: 1.4 },
      { t: 3.0, z: 0.36 },
    ],
    foe: [
      { t: 1.01, z: 0, x: 0, y: 0, face: 0, key: 'fell' },
      { t: 1.28, z: 0.3, e: -2 },
      { t: 1.42, z: 0.3, key: 'beaten' },
    ],
    hits: [
      { at: 1.0, whip: 0.1, stop: 0.2, by: 'footR', show: 'cut', art: 'hook' },
      // 馬乗りで、顔へ左右の拳
      ...BARRAGE.slice(0, -1).map((at, i) => ({
        at,
        whip: 0.04,
        stop: 0.016,
        by: i % 2 ? ('handR' as const) : ('handL' as const),
        high: -0.9,
        art: 'flurry' as const,
      })),
      { at: BARRAGE[BARRAGE.length - 1], whip: 0.1, stop: 0.24, by: 'handR', lie: true },
    ],
    cuts: [
      { t: 0, shot: 'takeoff' },
      { t: 0.56, shot: 'dive' },
      { t: 1.14, shot: 'astride', blend: 0.12 },
    ],
    cues: [
      [0.14, 'launch', 0.3],
      [0.8, 'ghost'],
      [1.01, 'crush', 0.45],
      [1.3, 'dust'],
      [BARRAGE[BARRAGE.length - 1] - 0.3, 'shout'],
      [BARRAGE[BARRAGE.length - 1], 'pit', 1],
      [BARRAGE[BARRAGE.length - 1] + 0.01, 'dust'],
    ],
    end: 3.6,
  },
  /** 終焉掌・無明崩壊 */
  mumyo: timed(PACE.mumyo, {
    keys: 'mumyo',
    gap: 3.1,
    ref: 'straight',
    any: true,
    stay: true,
    path: [
      { t: 0, z: -3.1, x: 0, y: 0, face: 0 },
      { t: 6.26, z: -3.1 },
      { t: 6.72, z: -4.0, y: 6.4, e: -2 },
      { t: 8.06, z: -4.1, y: 6.7 },
      { t: 8.2, z: -4.0, y: 6.6 },
      { t: 8.9, z: -4.4, y: 5.4, e: 1.4 },
      { t: 9.3, z: -5.0, y: 0, e: 1.8 },
      { t: 10.8, z: -5.0 },
    ],
    hits: [
      ...Array.from({ length: 62 }, (_, i) => ({
        at: +(1.12 + i * 0.075).toFixed(3),
        whip: 0.05,
        stop: i % 8 === 7 ? 0.04 : 0.006,
        shot: true,
        show: i % 2 ? ('cut' as const) : ('cut~' as const),
        art: i % 4 === 3 ? ('dent' as const) : ('jab' as const),
      })),
      { at: 5.94, whip: 0.1, stop: 0.2, shot: true, show: 'chin', art: 'pierce' },
      { at: 8.56, whip: 0.1, stop: 0.24, shot: true, show: 'chin', fling: [6, 9] },
    ],
    cuts: [
      { t: 0, shot: 'idol' },
      { t: 0.96, shot: 'titan', blend: 0.14 },
      { t: 2.3, shot: 'titanB' },
      { t: 3.4, shot: 'titan' },
      { t: 4.2, shot: 'titanC' },
      { t: 5.4, shot: 'titan' },
      { t: 6.22, shot: 'crown', blend: 0.2 },
      { t: 8.2, shot: 'heavenly', blend: 0.2 },
    ],
    cues: [
      [0.1, 'gather'],
      [0.3, 'kiai', 1.7],
      [0.44, 'guard', 7.4],
      [0.6, 'line'],
      [1.04, 'maul', 5],
      [5.95, 'speed'],
      [5.95, 'boom', 1.2],
      [6.24, 'leap'],
      [6.3, 'flame', 0.4],
      [6.7, 'wish', 1.44],
      [8.16, 'hurl', 0.4],
      [8.56, 'doom', 1.5],
      [9.3, 'dust'],
    ],
    end: 10.8,
  }),
  tenro: {
    keys: 'tenro',
    gap: 3.6,
    ref: 'straight',
    lift: true,
    // 宙でも地を踏むように、腰を据えて構える
    level: true,
    // 相手のいる斜め下へ、体ごと少し倒す
    lean: 0.42,
    // 一歩も歩かず、その場で気を溜める
    stay: true,
    glide: [1.58, 1.68],
    path: [
      { t: 0, z: -3.6, x: 0, y: 0, face: 0 },
      { t: 1.58, z: -3.6 },
      { t: 1.68, z: -1.3, y: 0.5, e: 1 },
      { t: 1.74, z: -1.15, y: 0.8, face: -1.4, e: 1 },
      { t: 1.86, z: -1.0, y: 0.9, face: 0.1, e: 1 },
      // 蹴った勢いのまま回って、空へ昇る
      { t: 2.06, z: -1.5, y: 2.4, face: PI * 1.2, e: 1 },
      { t: 2.46, z: -3.1, y: 5.4, face: PI * 2, e: -1.8 },
      { t: 3.5, z: -3.2, y: 5.7 },
      { t: 4.7, z: -3.6, y: 5.8 },
      { t: 5.3, z: -3.8, y: 0, e: 1.7 },
      { t: 6.3, z: -3.8 },
    ],
    // 光を浴びた後も、削れた床の先に倒れたまま
    foe: [
      { t: 1.88, z: 0, x: 0, y: 0, face: 0, key: 'fell' },
      // 蹴り飛ばされて、遠くまで床を削って滑る
      { t: 2.14, z: 2.2, y: 1.3, e: -2 },
      { t: 2.42, z: 3.5, y: 0, e: 1.6 },
      { t: 2.9, z: 4.3, e: -2.4 },
      { t: 4.5, z: 4.3 },
    ],
    hits: [
      { at: 1.86, whip: 0.12, stop: 0.3, by: 'footR', show: 'cut', art: 'hook' },
      ...[3.68, 3.8, 3.92, 4.04, 4.16, 4.28].map((at) => ({ at, whip: 0.05, stop: 0.012, shot: true })),
      { at: 4.46, whip: 0.1, stop: 0.2, shot: true, lie: true, fling: [0, 0] },
    ],
    cuts: [
      // 背後の狼まで入る、引いた構図
      { t: 0, shot: 'idol' },
      { t: 1.54, shot: 'duel', blend: 0.1 },
      { t: 2.0, shot: 'takeoff', blend: 0.14 },
      { t: 2.44, shot: 'cradle' },
      { t: 3.5, shot: 'heavenly', blend: 0.2 },
    ],
    cues: [
      [0.1, 'kiai', 1.4],
      [0.36, 'wolf', 1.24],
      [1.58, 'dash', 0.1],
      [1.87, 'crush'],
      [1.9, 'launch', 0.5],
      [2.2, 'cup', 3],
      [2.5, 'ball', 0.98],
      [3.2, 'line'],
      [3.54, 'skybeam', 1.1],
      [4.46, 'boom', 2],
      [5.31, 'dust'],
    ],
    end: 6.3,
  },
  // --- 太刀 ---
  bassen: timed(PACE.bassen, {
    keys: 'bassen',
    gap: 3.6,
    ref: 'flat',
    fast: 1.2,
    path: [
      { t: 0, z: -3.6, x: 0.1, y: 0, face: 0 },
      { t: 0.2, z: -1.75, x: 0.45, e: 1 },
      { t: 0.3, z: -0.15, x: 0.72, e: 1 },
      { t: 0.42, z: 1.9, x: 0.6, e: 1 },
      { t: 0.8, z: 3.1, x: 0.4, e: -3 },
    ],
    hits: [{ at: 0.3, whip: 0.1, stop: 0.13, show: 'chin', fling: [0.6, 4.6] }],
    cuts: [
      { t: 0, shot: 'pass', side: -1 },
      { t: 0.8, shot: 'calm', side: -1, blend: 0.4 },
    ],
    cues: [
      [0, 'ghost'],
      [0.3, 'streak'],
      [0.44, 'dust'],
    ],
    end: 1.6,
  }),
  kabuto: brisk(PACE.kabuto, {
    keys: 'kabuto',
    gap: 2,
    ref: 'down',
    lift: true,
    own: true,
    // 選んだ瞬間に、その場から跳ぶ
    stay: true,
    swift: true,
    glide: [0.2, 0.62],
    path: [
      { t: 0, z: -2, x: 0, y: 0, face: 0 },
      { t: 0.2, z: -2 },
      { t: 0.62, z: -0.5, y: 5.2, e: -2 },
      { t: 1.42, z: -0.42, y: 5.2, e: 1 },
      { t: 1.62, z: -0.5, y: 0.45, e: 1.7 },
      { t: 1.7, z: -0.62, y: 0, e: 1 },
    ],
    hits: [{ at: 1.62, whip: 0.14, stop: 0.2, show: 'chin', fling: [2.6, 3.4] }],
    cuts: [
      { t: 0, shot: 'low' },
      { t: 0.22, shot: 'above', blend: 0.18 },
      { t: 1.42, shot: 'plunge', blend: 0.08 },
      { t: 1.8, shot: 'ground', blend: 0.3 },
    ],
    cues: [
      [0, 'cutin', 0.68],
      [0.2, 'leap'],
      [0.3, 'ghost'],
      // 宙で止まり、刀へ冷気を集める
      [0.62, 'chillblade', 0.55],
      // 落ち始めに、技の名を叫ぶ
      [1.4, 'shout'],
      [1.4, 'shing'],
      [1.63, 'icefall'],
    ],
    end: 2.7,
  }),
  mikazuki: timed(PACE.mikazuki, {
    keys: 'mikazuki',
    gap: 4.4,
    ref: 'low',
    lift: true,
    all: true,
    sky: true,
    stay: true,
    glide: [0, 0.62],
    path: [
      { t: 0, z: -4.4, x: 0, y: 0, face: 0 },
      { t: 0.62, z: -1.75, x: -0.2, e: -1.2 },
      { t: 0.72, z: -1.3, x: -0.25, e: 1 },
      { t: 0.9, z: -1.2, e: -2 },
      { t: 1.04, z: -1.3 },
      { t: 1.66, z: -1.5, x: 0, y: 10.4, e: -1.6 },
      { t: 1.92, z: -1.4, y: 10.7 },
      // 落ちながら、宙の相手と重なる所で斬る
      { t: 2.1, z: -0.95, y: 5.7, e: 1.8 },
      { t: 2.2, z: -0.9, y: 5.1 },
      { t: 2.66, z: -1.5, y: 0, e: 1.7 },
      { t: 3.1, z: -2.1, e: -2 },
    ],
    herd: [0.7, 2.2],
    foe: [
      { t: 0.74, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      // 相手は途中までしか浮かない。その上まで跳び越してから、落ちざまに斬る
      { t: 1.6, z: 0.1, y: 5.2, face: PI * 2, e: -1.7 },
      { t: 2.1, y: 5.4 },
      { t: 2.74, z: 0.7, y: 0, face: PI * 4, e: 1.6 },
    ],
    hits: [
      { at: 0.72, whip: 0.1, stop: 0.13, show: 'chin', art: 'dragon' },
      { at: 2.1, whip: 0.12, stop: 0.2, art: 'plumb' },
      { at: 2.74, whip: 0.1, stop: 0.18, lie: true },
    ],
    cuts: [
      { t: 0, shot: 'skid' },
      { t: 0.56, shot: 'low', blend: 0.14 },
      { t: 0.86, shot: 'tower', blend: 0.14 },
      { t: 1.4, shot: 'summit', blend: 0.3 },
      { t: 1.92, shot: 'plunge', blend: 0.1 },
      { t: 2.4, shot: 'drop', blend: 0.2 },
    ],
    cues: [
      [0, 'dash', 0.18],
      [1.04, 'leap'],
      [1.08, 'ghost'],
      [1.7, 'shing'],
      [1.93, 'shout'],
      [2.09, 'crescent'],
      [2.1, 'airburst'],
      [2.75, 'crash'],
      [2.8, 'dust'],
    ],
    end: 3.6,
  }),
  /** 氷の世界：床から氷のドームが閉じ、相手ごと氷に閉ざし、一太刀とともに巨大な氷の刃が切り刻む */
  koori: timed(PACE.koori, {
    keys: 'koori',
    gap: 3.6,
    ref: 'down',
    stay: true,
    swift: true,
    own: true,
    glide: [1.34, 1.36],
    path: [
      { t: 0, z: -3.6, x: 0, y: 0, face: 0 },
      { t: 1.34, z: -3.6 },
      // 相手の背後へ、瞬きの間に移る
      { t: 1.36, z: 2.1, face: PI, e: 1 },
      { t: 2.12, z: 2.15 },
      { t: 2.24, z: 1.6, e: 2 },
      { t: 2.4, z: 1.55, e: -2 },
    ],
    foe: [
      { t: 0.7, z: 0, x: 0, y: 0, face: 0, key: 'cut' },
      { t: 2.2, z: 0 },
    ],
    hits: [{ at: 2.3, whip: 0.12, stop: 0.22, shot: true, show: 'chin', way: PI, fling: [3.4, 5.4] }],
    cuts: [
      { t: 0, shot: 'ring' },
      { t: 0.55, shot: 'barrel', blend: 0.3 },
      { t: 0.86, shot: 'ring', side: -1 },
      { t: 1.36, shot: 'fogged' },
      { t: 2.08, shot: 'wide', blend: 0.14 },
    ],
    cues: [
      [0.02, 'freeze', 4.4],
      [0.5, 'cutin', 0.75],
      // 氷が広がるにつれて、姿が透けて消えていく
      [0.54, 'melt', 2.4],
      [1.33, 'blink'],
      [1.36, 'emerge', 0.3],
      [1.38, 'ghost'],
      [1.7, 'shing'],
      [1.92, 'shout'],
      [2.12, 'icecut'],
      [2.3, 'line1', 1.57],
      [2.48, 'shatter'],
    ],
    end: 3.8,
  }),
  /** 鏡花水月・霞：もやに消え、背後から一閃して、すり抜ける */
  yuki: {
    keys: 'yuki',
    gap: 5,
    ref: 'flat',
    stay: true,
    path: [
      { t: 0, z: -5, x: 0, y: 0, face: 0 },
      { t: 1.8, z: -4.8 },
      { t: 1.82, z: 2.7, x: -0.5, face: PI, e: 1 },
      { t: 2.36, z: 2.6 },
      { t: 2.5, z: 0.3, x: -0.62, e: 2 },
      { t: 2.62, z: -2.2, x: -0.5, e: 1 },
      { t: 2.95, z: -3.3, x: -0.35, e: -3 },
    ],
    hits: [{ at: 2.5, whip: 0.12, stop: 0.22, show: 'chin', way: PI, fling: [1, 5] }],
    cuts: [
      { t: 0, shot: 'gunB' },
      { t: 0.7, shot: 'wide', blend: 0.5 },
      { t: 1.82, shot: 'fogged' },
      { t: 2.44, shot: 'pass', blend: 0.1 },
      { t: 3.0, shot: 'side', blend: 0.4 },
    ],
    cues: [
      [0.02, 'haze', 2.5],
      [0.22, 'shout'],
      [1.5, 'vanish', 0.72],
      [2.2, 'appear'],
      [2.24, 'shing'],
      [2.42, 'ghost'],
      [2.5, 'streak'],
      [2.5, 'line1', 0.05],
      [2.64, 'dust'],
    ],
    end: 3.7,
  },
  issen: {
    keys: 'issen',
    gap: 4.2,
    ref: 'flat',
    lift: true,
    stay: true,
    glide: [2.42, 2.48],
    path: [
      { t: 0, z: -4.2, x: 0, y: 0, face: 0 },
      { t: 2.42, z: -4.2 },
      // 踏み切ってから懐まで、4コマ
      { t: 2.48, z: -1.25, e: 1 },
      { t: 2.58, z: -1.0, e: -2 },
      { t: 4.7, z: -1.0 },
    ],
    foe: [{ t: 2.56, z: 0, x: 0, y: 0, face: 0, key: 'cut' }],
    hits: [
      { at: 2.56, whip: 0.08, stop: 0.2, show: 'cut', art: 'passing' },
      // 斬られた相手は、一拍おいて空へ打ち上がる
      { at: 2.78, whip: 0.1, stop: 0.16, shot: true, fling: [1.2, 15] },
    ],
    cuts: [
      { t: 0, shot: 'charge', side: -1 },
      { t: 0.45, shot: 'iai', side: -1, blend: 0.3 },
      { t: 1.5, shot: 'plate' },
      { t: 2.4, shot: 'duel' },
      { t: 2.74, shot: 'rise', blend: 0.1 },
    ],
    cues: [
      [0.04, 'sheathe'],
      [0.12, 'gather'],
      [0.3, 'frostblade', 1.3],
      // 技名は、この後の暗転で出す。ここでは顔と一言だけ
      [0.6, 'face', 0.85],
      [1.46, 'dark', 0.94],
      [1.54, 'title', 0.8],
      [1.58, 'cry'],
      [2.3, 'hush'],
      [2.42, 'sonic'],
      [2.49, 'unsheathe'],
      [2.54, 'blizzard'],
      [2.56, 'line1', 0.04],
      [2.78, 'boom', 1.2],
      [2.8, 'soar'],
    ],
    end: 4.7,
  },
  kuyo: brisk(PACE.kuyo, {
    keys: 'kuyo',
    gap: 3.3,
    ref: 'flat',
    lift: true,
    // 走り込まず、その場で溜めて、すぐに放つ
    stay: true,
    glide: [0.98, 1.08],
    path: [
      { t: 0, z: -3.3, x: 0.2, y: 0, face: 0 },
      { t: 1.86, z: -3.4 },
      { t: 1.98, z: -0.2, x: 0.7, e: 1.5 },
      { t: 2.1, z: 2.4, x: 0.6, e: 1 },
      { t: 2.5, z: 2.9, x: 0.5, e: -2 },
      { t: 5.2, z: 2.9 },
    ],
    foe: [
      { t: 2.02, z: 0, x: 0, y: 0, face: 0, key: 'cut' },
      { t: 3.7, z: 0.05 },
    ],
    hits: [
      { at: 1.98, whip: 0.1, stop: 0.08, show: 'cut', art: 'passing' },
      { at: 3.7, whip: 0.1, stop: 0.26, show: 'chin', fling: [6, 8] },
    ],
    cuts: [
      { t: 0, shot: 'idol' },
      { t: 1.3, shot: 'charge', blend: 0.2 },
      { t: 1.82, shot: 'pass', side: -1 },
      { t: 2.1, shot: 'bloom' },
      { t: 3.42, shot: 'land' },
      { t: 3.68, shot: 'wide', blend: 0.2 },
    ],
    cues: [
      [0.2, 'gather'],
      [0.34, 'samurai', 1.6],
      // 吹雪は、侍を見せ終えてから
      [1.12, 'roar'],
      [2.0, 'dark', 1.42],
      [2.16, 'nine', 1.12],
      [3.3, 'line'],
      [3.7, 'boom', 1.7],
    ],
    end: 5.2,
  }),
  // --- 魔導書 ---
  /** 虚空・微塵：黒い火球 */
  mijin: spell({
    hits: [zap(0.77, 0.18, { show: 'chin', fling: [6, 5] })],
    cuts: [{ t: 0, shot: 'near', blend: 0.2 }],
    cues: [
      [0, 'redball', 0.77],
      [0.78, 'boom', 1.6],
      [0.86, 'cinder', 1.6],
    ],
    end: 2.1,
  }),
  /** 深淵読本・鎖縛：竜巻で縛って宙へ巻き上げ、風の刃で切り刻んで、床へ落とす */
  sabaku: spell({
    sky: true,
    bare: true,
    foe: [
      { t: 0.34, z: 0, x: 0, y: 0, face: 0, r: 0, a: 0, key: 'limp' },
      { t: 1.0, y: 3, face: 7, r: 0.5, a: 6, e: 1.4 },
      { t: 1.9, y: 6.4, face: 19, r: 0.4, a: 16, e: -1.4 },
      { t: 3.22, y: 6.7, face: PI * 11, r: 0, a: 20, e: 1 },
    ],
    // 斬るのは、一番高く上がった所だけ
    hits: [
      ...Array.from({ length: 16 }, (_, i) => zap(+(1.98 + i * 0.07).toFixed(2), 0.012)),
      zap(3.2, 0.24, { show: 'chin', fling: [2, 1] }),
    ],
    cuts: [
      { t: 0, shot: 'siegeA' },
      { t: 0.8, shot: 'tower', blend: 0.4 },
    ],
    cues: [
      [0, 'tempest', 3.06],
      [1.96, 'mince', 1.24],
    ],
    end: 4.7,
  }),
  /** 重圧・戒律：30m の雲から、特大の雷が落ちる */
  kairitsu: spell({
    sky: true,
    hits: [zap(1.72, 0.24, { show: 'chin', fling: [4.4, 6] })],
    cuts: [
      // 先に、頭上で渦を巻く雷雲だけを映す
      { t: 0, shot: 'stormhead' },
      { t: 1.5, shot: 'struck' },
    ],
    cues: [
      [0, 'cloud', 2.6],
      [1.54, 'hush'],
      [1.72, 'judge'],
    ],
    end: 3.3,
  }),
  /** 反転・浮遊陣：床から氷の刃が突き出して貫き、一閃で砕ける */
  fuyujin: spell({
    sky: true,
    foe: [
      { t: 1.24, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 1.4, y: 1.9, e: -2 },
      { t: 2.2, y: 1.8 },
      // 足元から突き抜けた巨大な槍に貫かれ、一気に空へ運ばれる
      { t: 2.36, y: 7.2, e: -1.8 },
      { t: 3.3, y: 7.5 },
    ],
    hits: [
      zap(1.22, 0.13, { show: 'chin' }),
      zap(2.22, 0.26, { show: 'gut' }),
      zap(3.3, 0.12, { show: 'chin', fling: [2, 1] }),
    ],
    cuts: [
      { t: 0, shot: 'siegeA' },
      { t: 1.0, shot: 'near', blend: 0.3 },
      { t: 2.16, shot: 'impale', blend: 0.08 },
    ],
    cues: [
      // 四方の遠くから、吹雪が押し寄せて集まる
      [0, 'flock', 1.15],
      [0.9, 'ice', 4.4],
      [1.12, 'spears'],
      [1.9, 'hush'],
      [2.18, 'glacier'],
      [3.32, 'shatter'],
    ],
    end: 4.7,
  }),
  /** 星霜・断片：無数の光の矢で囲み、一斉に放って爆発 */
  danpen: spell({
    hits: [
      zap(1.62, 0.03, { show: 'cut' }),
      zap(1.72, 0.02, { show: 'cut~' }),
      zap(1.82, 0.02, { show: 'cut' }),
      zap(1.92, 0.02, { show: 'cut~' }),
      zap(2.06, 0.24, { show: 'chin', fling: [5.6, 7] }),
    ],
    cuts: [
      { t: 0, shot: 'siegeA' },
      { t: 1.44, shot: 'near', blend: 0.1 },
    ],
    cues: [
      [0, 'siege', 1.5],
      [0.98, 'shout'],
      [1.36, 'hush'],
      [1.5, 'volley', 0.5],
      [2.06, 'nova', 1.7],
    ],
    end: 3.4,
  }),
  /** 境界・蝕領域：宙にブラックホールを開き、全員を渦に巻いて呑み込み、つぶして吐き出す */
  shoku: spell({
    sky: true,
    bare: true,
    all: true,
    herd: [0.5, 2.75],
    foe: [
      { t: 0.35, z: 0, x: 0, y: 0, face: 0, r: 2.4, a: 0, key: 'limp' },
      { t: 1.1, y: 1.6, face: 4, r: 2.2, a: 3.5, e: 1.6 },
      { t: 1.9, y: 2.5, face: 13, r: 1.2, a: 10, e: 1.4 },
      // 球の中へ落ちて、見えなくなる
      { t: 2.2, y: 2.9, face: 22, r: 0.1, a: 17, e: 1.6, gone: true },
      { t: 2.68, y: 2.9, r: 0, gone: false },
    ],
    hits: [
      ...Array.from({ length: 8 }, (_, i) => zap(0.7 + i * 0.2, 0.012)),
      zap(2.74, 0.3, { show: 'chin', fling: [64, 13] }),
    ],
    cuts: [
      { t: 0, shot: 'rays' },
      { t: 2.6, shot: 'blastoff', blend: 0.2 },
    ],
    cues: [
      [0, 'blackhole', 2.62],
      [2.72, 'supernova', 1.4],
    ],
    end: 4.1,
  }),
  /** 禁忌・反響鏡：周りに次元の穴が開き、あらゆる方向から光線が貫く */
  hankyo: timed(
    PACE.hankyo,
    spell({
      foe: [
        { t: 0.92, z: 0, x: 0, y: 0, face: 0, key: 'cut' },
        { t: 1.0, y: 0.5, key: 'limp' },
        { t: 2.2, y: 1.1, face: 1.4, e: 1 },
        // 頭上からの光に、床へ押し付けられる
        { t: 2.46, y: 0, face: 1.4, e: 2, key: 'fell' },
        { t: 3.3, y: 0 },
      ],
      hits: [
        ...Array.from({ length: 12 }, (_, i) => zap(0.92 + i * 0.11, 0.016)),
        ...Array.from({ length: 7 }, (_, i) => zap(+(2.46 + i * 0.11).toFixed(2), 0.02)),
        zap(3.3, 0.28, { show: 'chin', fling: [5, 8] }),
      ],
      cuts: [
        { t: 0, shot: 'rays' },
        { t: 2.3, shot: 'struck', blend: 0.2 },
      ],
      cues: [
        [0, 'rift', 0.9],
        // 光線がやんでから言い放ち、最後の一発を落とす
        [2.255, 'shout'],
        [2.36, 'skyray', 0.96],
        [3.3, 'devour', 1.25],
        [3.46, 'blackburst', 1.2],
      ],
      end: 4.7,
    }),
  ),
  /** クリムゾンフレア：頭上に太陽を育て、投げ落として、辺り一面を焼き尽くす */
  crimson: spell({
    bare: true,
    sky: true,
    rite: [
      [0, 'seal'],
      [0.42, 'pray'],
      [1.2, 'raise'],
      [3.0, 'unleash'],
    ],
    hits: [zap(3.42, 0.3, { show: 'chin', fling: [9, 9] })],
    cuts: [
      { t: 0, shot: 'power' },
      { t: 1.2, shot: 'sunup', blend: 0.5 },
      { t: 2.98, shot: 'meteor' },
      { t: 3.44, shot: 'gulf', blend: 0.1 },
    ],
    cues: [
      [0.32, 'stow'],
      [0.45, 'soul', 1.2],
      [1.25, 'sun', 1.75],
      [2.7, 'line'],
      [3.02, 'sunfall', 0.4],
      [3.42, 'inferna', 2.6],
    ],
    end: 7.2,
  }),
  /** 邪王炎殺黒龍殺：右手の封を解き、黒い炎を宿し、空を巡る龍に呑ませる */
  kokuryu: spell({
    bare: true,
    sky: true,
    rite: [
      [0, 'seal'],
      [0.4, 'untie'],
      [2.2, 'grip'],
      [5.35, 'thrust'],
    ],
    hits: [zap(8.5, 0.32, { show: 'chin', fling: [8, 9] })],
    cuts: [
      { t: 0, shot: 'arm' },
      { t: 2.2, shot: 'power', blend: 0.3 },
      { t: 4.3, shot: 'gunB', blend: 0.3 },
      { t: 5.3, shot: 'beamB' },
      { t: 5.6, shot: 'beast', blend: 0.4 },
      { t: 6.6, shot: 'beastB', blend: 0.5 },
      { t: 8.48, shot: 'gulf' },
    ],
    cues: [
      [0.2, 'stow'],
      [0.2, 'unwrap', 2],
      [2.0, 'blackarm', 3.4],
      [2.4, 'soul', 2.7],
      [5.2, 'hush'],
      [5.36, 'line'],
      [5.42, 'prowl', 3.08],
      // 龍が手を離れた所で、技名を立てて時を止める
      [5.47, 'title', 1.25],
      [5.48, 'still', 1.15],
      // 空を巡った後は、龍の目で見下ろし、そのまま突っ込む
      [7.15, 'ride', 1.33],
      [8.5, 'devour', 2.6],
      [8.7, 'blackburst', 2.2],
      [8.95, 'blackburst', 1.6],
    ],
    end: 10.8,
  }),
  // --- 銃 ---
  /** 審判・終末照準：雷雲を呼び、狙いを付けて、雷そのものを撃つ。床をえぐりながら走り、相手をその場に打ち倒す */
  shinpan: {
    keys: 'shinpan',
    gap: 4,
    ref: 'fire',
    any: true,
    bare: true,
    sky: true,
    stay: true,
    glide: [98, 99],
    path: [
      { t: 0, z: -4, x: 0, y: 0, face: 0 },
      { t: 5.2, z: -4 },
    ],
    foe: [
      { t: 0, z: 0, x: 0, y: 0, face: 0, key: 'still' },
      // 雷に縫い止められて震え、撃ち終わりと同時に、その場へ倒れる
      { t: 2.44, z: 0, key: 'zapped' },
    ],
    hits: [
      { at: 2.4, whip: 0.08, stop: 0.12, shot: true },
      ...Array.from({ length: 12 }, (_, i) => ({
        at: +(2.54 + i * 0.1).toFixed(3),
        whip: 0.04,
        stop: 0.008,
        shot: true,
      })),
      { at: 3.8, whip: 0.1, stop: 0.26, shot: true, show: 'splay', fling: [0, 2.4] },
    ],
    cuts: [
      { t: 0, shot: 'gunB' },
      { t: 0.9, shot: 'stormhead' },
      { t: 1.7, shot: 'gunB' },
      { t: 2.34, shot: 'doom' },
    ],
    cues: [
      [0.02, 'reload', 0.74],
      [0.3, 'cloud', 4.4],
      [0.9, 'gather'],
      [1.7, 'scope'],
      [2.2, 'hush'],
      [2.36, 'name'],
      [2.4, 'ruin', 1.4],
      [3.8, 'judge'],
    ],
    end: 5.2,
  },
  sanren: {
    keys: 'sanren',
    gap: 4,
    ref: 'fire',
    stay: true,
    glide: [98, 99],
    path: [
      { t: 0, z: -4, x: 0, y: 0, face: 0 },
      { t: 0.3, z: -4 },
      { t: 0.8, z: -4.12, e: -2 },
      { t: 1.7, z: -4.12 },
    ],
    hits: [
      { at: 0.3, whip: 0.05, stop: 0.05, shot: true, show: 'cut', push: 0.5 },
      { at: 0.48, whip: 0.05, stop: 0.05, shot: true, show: 'cut~', push: 0.5 },
      { at: 0.66, whip: 0.06, stop: 0.18, shot: true, show: 'chin', fling: [8, 5] },
    ],
    cuts: [
      { t: 0, shot: 'gunA' },
      { t: 0.78, shot: 'wide', blend: 0.4 },
    ],
    cues: [
      [0.3, 'slug', 1],
      [0.48, 'slug', 1],
      [0.66, 'slug', 2],
    ],
    end: 1.7,
  },
  soukyu: {
    keys: 'soukyu',
    gap: 4,
    ref: 'fire',
    lift: true,
    stay: true,
    glide: [0.76, 0.96],
    path: [
      { t: 0, z: -4, x: 0, y: 0, face: 0 },
      { t: 0.76, z: -4 },
      // 弾を込め終えたら、膝から懐へ飛び込む
      { t: 0.96, z: -0.95, y: 0.12, e: 1.3 },
      { t: 1.02, z: -0.62, y: 0.3, e: 1 },
      { t: 1.24, z: -1.5, y: 0, e: 1.2 },
      { t: 1.42, z: -1.9, e: -2 },
      { t: 2.8, z: -1.95 },
    ],
    foe: [
      { t: 1.03, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 1.42, z: 0.9, y: 2.6, e: -2 },
      { t: 1.92, z: 1.1, y: 2.75 },
    ],
    hits: [
      { at: 1.02, whip: 0.1, stop: 0.14, by: 'legR2', show: 'gut' },
      { at: 1.5, whip: 0.05, stop: 0.05, shot: true },
      { at: 1.7, whip: 0.05, stop: 0.05, shot: true },
      { at: 1.92, whip: 0.06, stop: 0.2, shot: true, fling: [7, 5] },
    ],
    cuts: [
      { t: 0, shot: 'gunB' },
      { t: 0.7, shot: 'takeoff', blend: 0.08 },
      { t: 0.94, shot: 'duel', blend: 0.1 },
      { t: 1.12, shot: 'skeet', blend: 0.14 },
      { t: 2.1, shot: 'wide', blend: 0.4 },
    ],
    cues: [
      [0.02, 'reload', 0.68],
      [0.76, 'dash', 0.22],
      [1.03, 'gust'],
      [1.26, 'dust'],
      [1.5, 'slug', 1],
      [1.7, 'slug', 1],
      [1.9, 'shout'],
      [1.92, 'slug', 2],
      [1.96, 'airburst'],
    ],
    end: 2.8,
  },
  kage: timed(PACE.kage, {
    keys: 'kage',
    gap: 3.6,
    ref: 'fire',
    stay: true,
    glide: [0.1, 0.44],
    path: [
      { t: 0, z: -3.6, x: 0, y: 0, face: 0 },
      { t: 0.1, z: -3.6 },
      // まっすぐ踏み込んで加速し、相手の手前で消え、風だけが突き抜けて、背後に現れて止まる
      { t: 0.3, z: -2.0, face: 0, e: 2.6 },
      { t: 0.44, z: 0.3, e: 1 },
      { t: 0.5, z: 1.1, face: -PI, e: 1 },
      { t: 0.58, z: 1.75, face: -PI, e: 1 },
      { t: 0.8, z: 1.45, e: -2.6 },
      { t: 1.3, z: 1.42 },
      { t: 1.5, z: 1.6, e: -2 },
    ],
    // 背後を取られても、相手は前を向いたまま
    foe: [
      { t: 0, z: 0, x: 0, y: 0, face: 0, key: 'still' },
      { t: 1.24, z: 0 },
    ],
    hits: [
      {
        at: 1.24,
        whip: 0.06,
        stop: 0.22,
        shot: true,
        show: 'prone',
        fling: [1.5, 2.2],
        way: PI,
        high: 0.55,
        back: true,
        // 宙返りせず、顔から床へ倒れて、しばらく動けない
        flat: 1.7,
      },
    ],
    cuts: [
      { t: 0, shot: 'orbit' },
      { t: 0.78, shot: 'head', blend: 0.16 },
      { t: 1.4, shot: 'side', blend: 0.3 },
    ],
    cues: [
      [0.1, 'dust'],
      [0.29, 'flit', 0.16],
      [0.3, 'zephyr', 0.16],
      [0.6, 'ghost'],
      [0.76, 'dust'],
      [0.86, 'lock'],
      [1.24, 'fire', 3],
    ],
    end: 3.2,
  }),
  senmen: timed(PACE.senmen, {
    keys: 'senmen',
    gap: 3.4,
    ref: 'fire',
    stay: true,
    own: true,
    swift: true,
    glide: [0.15, 0.17],
    all: true,
    path: [
      { t: 0, z: -3.4, x: 0, y: 0, face: 0 },
      { t: 0.15, z: -3.3 },
      { t: 0.17, z: 1.1, e: 1 },
      { t: 0.42, face: 0.6, e: 2 },
      { t: 1.66, face: PI * 11, e: 1 },
      { t: 1.9, face: PI * 12, e: -1.6 },
    ],
    hits: [
      ...Array.from({ length: 11 }, (_, i) => ({
        at: 0.46 + i * 0.11,
        whip: 0.04,
        stop: 0.01,
        shot: true,
        show: i % 2 ? ('cut' as const) : ('cut~' as const),
        push: 0,
      })),
      { at: 1.72, whip: 0.06, stop: 0.16, shot: true, show: 'chin', fling: [6.5, 5.4], way: PI },
    ],
    cuts: [
      { t: 0, shot: 'gunB' },
      { t: 0.16, shot: 'whirl' },
      { t: 0.9, shot: 'over', blend: 0.3 },
      { t: 1.76, shot: 'wide', blend: 0.3 },
    ],
    cues: [
      [0, 'reload2', 0.86],
      [0.06, 'cutin', 0.6],
      [0.14, 'blink'],
      [0.4, 'storm', 1.3],
      [1.9, 'dust'],
    ],
    end: 2.6,
  }),
  setsuna: timed(PACE.setsuna, {
    keys: 'setsuna',
    gap: 4,
    ref: 'fire',
    own: true,
    stay: true,
    glide: [98, 99],
    path: [
      { t: 0, z: -4, x: 0, y: 0, face: 0 },
      { t: 3.2, z: -4 },
    ],
    hits: [{ at: 1.96, whip: 0.08, stop: 0.2, shot: true, show: 'chin', fling: [15, 7] }],
    cuts: [
      { t: 0, shot: 'gunB' },
      { t: 1.68, shot: 'beamB' },
    ],
    cues: [
      [0.06, 'reload'],
      [0.94, 'cutin', 0.7],
      [1.66, 'gather'],
      [1.72, 'gather'],
      [1.8, 'hush'],
      [1.87, 'shout'],
      [1.9, 'verdict'],
      [1.98, 'boom', 1.6],
    ],
    end: 3.2,
  }),
  shokei: {
    keys: 'shokei',
    gap: 3.6,
    ref: 'fire',
    lift: true,
    stay: true,
    glide: [0.56, 0.84],
    path: [
      { t: 0, z: -3.6, x: 0, y: 0, face: 0 },
      { t: 0.56, z: -3.6 },
      // 床を蹴り、残像を引いて、相手の頭上まで翔け上がる
      { t: 0.68, z: -2.7, y: 0.5, e: 1.6 },
      { t: 0.9, z: -0.6, y: 2.9, e: 1 },
      { t: 1.1, z: -0.5, y: 3.05 },
      { t: 1.2, z: -0.42, y: 1.3, e: 1.6 },
      { t: 1.32, z: -0.4, y: 1.0 },
      { t: 1.56, z: 0.7, x: 0.75, y: 0, face: -0.98, e: 1 },
      { t: 4.1, z: 0.7 },
    ],
    foe: [
      { t: 1.21, z: 0, x: 0, y: 0, face: 0, key: 'fell' },
      { t: 1.44, z: 0.3, y: 0, e: 1 },
    ],
    hits: [
      // 両足を1発ずつ
      ...[0.16, 0.36].map((at, i) => ({
        at,
        whip: 0.05,
        stop: 0.04,
        shot: true,
        show: i ? ('cut' as const) : ('cut~' as const),
        push: 0,
      })),
      { at: 1.2, whip: 0.1, stop: 0.16, by: 'handR', art: 'hammer' },
      { at: 3.0, whip: 0.08, stop: 0.24, shot: true, lie: true },
    ],
    cuts: [
      { t: 0, shot: 'barrel' },
      { t: 0.54, shot: 'takeoff', blend: 0.1 },
      { t: 0.96, shot: 'above', blend: 0.12 },
      { t: 1.18, shot: 'ground', blend: 0.1 },
      { t: 1.64, shot: 'floor', blend: 0.2 },
      { t: 3.2, shot: 'skid', blend: 0.6 },
    ],
    cues: [
      [0.16, 'feet'],
      [0.36, 'feet'],
      [0.56, 'launch', 0.36],
      [1.22, 'crash'],
      [1.84, 'lock'],
      [1.96, 'cutin', 0.8],
      [2.0, 'line'],
      [2.72, 'gather'],
      [2.9, 'hush'],
      [3.0, 'fire', 2],
      [3.02, 'boom', 0.55],
    ],
    end: 4.1,
  },
  /** 双牙猫拳：猫と相手を挟んで乱打し、最後は正拳突きで吹き飛ばす */
  sougaken: {
    keys: 'sougaken',
    gap: 2.2,
    ref: 'straight',
    any: true,
    stay: true,
    glide: [0.54, 0.62],
    path: [
      { t: 0, z: -2.2, x: 0, y: 0, face: 0 },
      { t: 0.54, z: -2.2 },
      { t: 0.62, z: -1.02, e: 1.4 },
      { t: 2.3, z: -0.96 },
      { t: 2.44, z: -1.24 },
      { t: 2.86, z: -1.24 },
      { t: 2.95, z: -0.98, e: 1.6 },
    ],
    cat: [
      { t: 0, on: 'hero', x: -0.7, z: 0.2, y: 0, face: 0, size: 1.3, pose: 'cheer' },
      { t: 0.5, on: 'hero' },
      { t: 0.6, x: -0.9, z: 0, y: 1.3, pose: 'leap', size: 1.8, e: 1 },
      { t: 0.7, x: 0, z: 0.92, y: 0.75, face: PI, pose: 'swipe', e: 1 },
      ...Array.from({ length: 8 }, (_, i) => ({
        t: +(0.9 + i * 0.19).toFixed(2),
        x: i % 2 ? 0.26 : -0.26,
        y: i % 2 ? 0.62 : 1.08,
      })),
      { t: 2.36, x: 0, y: 0.8 },
      // 吹き飛ぶ先から、横へ飛びのく
      { t: 2.6, x: 1.5, z: 0.5, y: 1.5, pose: 'leap', e: -1.6 },
      { t: 2.84, x: 2.0, z: 0.1, y: 0, pose: 'cheer', size: 1.4, e: 1.6 },
    ],
    hits: [
      ...Array.from({ length: 27 }, (_, i) => ({
        at: +(0.68 + i * 0.062).toFixed(3),
        whip: 0.045,
        stop: i % 6 === 5 ? 0.03 : 0.006,
        by: i % 2 ? ('handR' as const) : ('handL' as const),
        show: i % 2 ? ('cut' as const) : ('cut~' as const),
        art: i % 4 === 3 ? ('dent' as const) : ('flurry' as const),
      })),
      { at: 2.95, whip: 0.1, stop: 0.24, by: 'handR', show: 'gut', fling: [15, 3.6], art: 'pierce' },
    ],
    cuts: [
      { t: 0, shot: 'charge' },
      { t: 0.5, shot: 'side', blend: 0.1 },
      { t: 1.5, shot: 'side', side: -1 },
      { t: 2.36, shot: 'side', blend: 0.14 },
      { t: 3.0, shot: 'pass', blend: 0.2 },
    ],
    cues: [
      [0.04, 'kiai', 0.5],
      [0.2, 'line'],
      [0.54, 'dash', 0.1],
      [0.7, 'catpaw', 1.64],
      [2.44, 'fist', 0.42],
      [2.86, 'hush'],
      [2.96, 'speed'],
      [2.97, 'boom', 1.3],
    ],
    end: 4.1,
  },
  /** 黒猫弾・天衝：猫を太刀で打ち出し、弾む間に跳んで縦一閃。背後から猫が裂く */
  kuroneko: {
    keys: 'kuroneko',
    gap: 3.6,
    ref: 'down',
    any: true,
    stay: true,
    glide: [1.66, 1.98],
    path: [
      { t: 0, z: -3.6, x: 0, y: 0, face: 0 },
      { t: 1.66, z: -3.6 },
      { t: 1.98, z: -1.5, y: 2.1, e: -1.6 },
      { t: 2.1, z: -1.34, y: 2.0 },
      { t: 2.24, z: -1.16, y: 0.16, e: 1.8 },
      { t: 2.3, z: -1.2, y: 0 },
    ],
    cat: [
      { t: 0, on: 'hero', x: 0.1, z: 0.95, y: 0, face: 0, size: 1.3, pose: 'cheer' },
      { t: 0.34, on: 'hero', y: 0.1, pose: 'sleep', spin: 14 },
      { t: 0.62, on: 'hero', y: 1.1, e: -1.6 },
      { t: 0.95, on: 'hero', y: 1.06 },
      { t: 1.12, x: 0, z: -0.3, y: 1.2, spin: 40, e: 1 },
      { t: 1.26, x: -0.9, z: -1.0, y: 1.9, e: -1.4 },
      { t: 1.4, x: 0, z: -0.1, y: 1.3, e: 1.4 },
      { t: 1.54, x: 1.0, z: -0.4, y: 2.0, e: -1.4 },
      { t: 1.68, x: 0, z: 0.1, y: 1.4, e: 1.4 },
      // 相手の背中へ回る
      { t: 2.0, x: 0, z: 1.5, y: 2.1, pose: 'leap', spin: 0, face: PI, size: 1.7, e: -1.4 },
      { t: 2.42, x: 0, z: 0.86, y: 0.8, pose: 'swipe', e: 1.4 },
      { t: 3.1, z: 0.8, y: 0.74 },
      { t: 3.36, z: 1.7, x: 0.9, y: 0, pose: 'cheer', size: 1.3 },
    ],
    hits: [
      ...[1.12, 1.4, 1.68].map((at, i) => zap(at, 0.05, { show: i % 2 ? 'cut' : 'cut~' })),
      { at: 2.24, whip: 0.12, stop: 0.2, show: 'gut', art: 'kabuto' },
      ...Array.from({ length: 8 }, (_, i) => zap(+(2.48 + i * 0.07).toFixed(2), 0.012, { show: 'cut' })),
      // その場に、真下へ崩れ落ちる
      zap(3.1, 0.16, { show: 'gut', fling: [0, 0.6] }),
    ],
    cuts: [
      { t: 0, shot: 'charge' },
      { t: 0.9, shot: 'side', blend: 0.1 },
      { t: 1.7, shot: 'plunge', blend: 0.12 },
      { t: 2.4, shot: 'side', side: -1, blend: 0.12 },
    ],
    cues: [
      [0.1, 'line'],
      [0.36, 'catball', 1.4],
      [0.96, 'speed'],
      [1.68, 'leap'],
      [1.74, 'ghost'],
      [2.25, 'crash'],
      [2.46, 'claws', 0.6],
      [3.1, 'catstomp', 0.4],
    ],
    end: 4.0,
  },
  /** 雷轟猫弾：弾を込めて撃ち出すと、猫を乗せた雷の球が進んで爆ぜる。猫は空から顔へ降りて、引っかく */
  nyandan: {
    keys: 'nyandan',
    gap: 5,
    ref: 'fire',
    any: true,
    stay: true,
    path: [{ t: 0, z: -5, x: 0, y: 0, face: 0 }],
    cat: [
      { t: 0, on: 'hero', x: 0.7, z: 0.5, y: 0, face: 0, size: 1.2, pose: 'cheer' },
      { t: 1.2, on: 'hero' },
      { t: 1.46, on: 'hero', x: 0, z: 1.35, y: 1.95, pose: 'sit', e: -1.4 },
      { t: 2.3, x: 0, z: -0.75, y: 1.95, e: 1.5 },
      // 当たる寸前に、空へ飛び上がる
      { t: 2.74, z: -0.3, y: 5.6, pose: 'leap', size: 1.5, e: -2 },
      { t: 3.24, y: 5.8 },
      { t: 3.56, on: 'head', x: 0, z: -0.46, y: 0.06, face: 0, e: 2 },
      { t: 3.6, on: 'head', pose: 'swipe' },
      { t: 4.66, on: 'head', y: 0.12 },
      { t: 4.96, x: 1.3, z: 0.2, y: 0, pose: 'cheer', size: 1.2 },
    ],
    foe: [
      { t: 2.34, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 2.62, z: 0.3, y: 1.0, e: -2 },
      { t: 2.98, z: 0.5, y: 0, e: 1.8, key: 'fell' },
      { t: 4.6, z: 0.5 },
    ],
    hits: [
      zap(2.34, 0.2, { show: 'chin' }),
      ...Array.from({ length: 12 }, (_, i) => zap(+(3.66 + i * 0.078).toFixed(3), 0.012)),
      zap(4.66, 0.2, { lie: true }),
    ],
    cuts: [
      { t: 0, shot: 'charge' },
      { t: 1.3, shot: 'wide', blend: 0.16 },
      { t: 2.44, shot: 'catsky', blend: 0.2 },
      { t: 3.44, shot: 'catpress', blend: 0.12 },
    ],
    cues: [
      [0.02, 'reload', 0.9],
      [1.24, 'line'],
      [1.44, 'catorb', 0.88],
      [2.34, 'boom', 2],
      [3.57, 'catstomp', 0.5],
      [3.62, 'claws', 1.02],
      [4.66, 'catstomp', 0.8],
    ],
    end: 5.4,
  },
  /** 重力猫星：猫が魔力をまとって大きくなり、相手にのしかかって、猫パンチを打ち込む */
  nekoboshi: spell({
    any: true,
    bare: true,
    sky: true,
    cat: [
      { t: 0, on: 'hero', x: 0.7, z: 0.6, y: 0, face: 0, size: 1, pose: 'cheer' },
      { t: 0.3, on: 'hero' },
      { t: 1.5, x: 0, z: 0.5, y: 3.6, face: 0, size: 5.2, pose: 'sit', e: -1.5 },
      { t: 1.86, y: 3.8, face: PI },
      { t: 2.06, z: 1.0, y: 0.1, pose: 'leap', e: 2.2 },
      { t: 2.14, z: 1.0, y: 0, pose: 'swipe' },
      { t: 3.3, z: 0.9 },
      { t: 3.46, y: 1.1, pose: 'leap', e: -1.6 },
      { t: 3.6, y: 0, e: 2 },
      { t: 4.0, y: 0, pose: 'cheer' },
      { t: 4.4, z: 1.2, size: 1.2 },
    ],
    foe: [
      { t: 2.05, z: 0, x: 0, y: 0, face: 0, key: 'fell' },
      { t: 3.6, z: 0 },
    ],
    hits: [
      zap(2.06, 0.2),
      ...Array.from({ length: 13 }, (_, i) => zap(+(2.24 + i * 0.082).toFixed(3), 0.014)),
      zap(3.6, 0.26, { lie: true }),
    ],
    cuts: [
      { t: 0, shot: 'charge' },
      { t: 0.4, shot: 'catsky', blend: 0.3 },
      { t: 2.0, shot: 'catpress', blend: 0.1 },
    ],
    cues: [
      [0.1, 'line'],
      [0.3, 'catgrow', 1.75],
      [2.06, 'catstomp', 1.4],
      [2.2, 'catpaw', 1.1],
      [3.6, 'catstomp', 1.8],
    ],
    end: 4.7,
  }),
} as const satisfies Record<string, Stage>;
export type StageId = keyof typeof STAGES;
/** 技名だけを残して暗転する長さ（秒） */
export const BANNER = 2;

/** 印の間の進み方 */
const pace = (k: number, e = 0) => (e === 0 ? k * k * (3 - 2 * k) : e < 0 ? 1 - (1 - k) ** -e : k ** e);
/** その時刻の値。書いていない印は、前の値を引き継ぐ */
/** 猫の印。いまの区間の両端と、進み具合、引き継いだ値 */
export function catAt(L: readonly CatMark[], t: number) {
  const full = L.reduce<Required<CatMark>[]>((o, m) => {
    const was = o[o.length - 1];
    o.push({
      ...(was ?? { x: 0, y: 0, z: 0, face: 0, size: 1, pose: 'stand', spin: 0 }),
      e: 0,
      ...m,
      on: m.on ?? '',
    } as Required<CatMark>);
    return o;
  }, []);
  let i = 0;
  while (i < full.length - 1 && full[i + 1].t <= t) i++;
  const A = full[i],
    Z = full[Math.min(full.length - 1, i + 1)];
  return { A, Z, k: Z === A ? 1 : pace(Math.max(0, Math.min(1, (t - A.t) / (Z.t - A.t))), Z.e) };
}
export function track(L: readonly FoeMark[], t: number, n: 'x' | 'y' | 'z' | 'face' | 'r' | 'a'): number {
  let v = 0,
    was = L[0].t;
  for (const m of L) {
    const to = m[n] ?? v;
    if (t < m.t) return m === L[0] ? to : v + (to - v) * pace((t - was) / (m.t - was), m.e);
    v = to;
    was = m.t;
  }
  return v;
}
