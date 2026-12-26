import { JOKER } from './rivals';

export type EnemyId =
  | 'tout'
  | 'phone'
  | 'ghost'
  | 'ghostPaper'
  | 'walker'
  | 'jerk'
  | 'tourist'
  | 'pack'
  | 'mate'
  | 'maid'
  | 'chief'
  | 'collector'
  | 'thug'
  | 'joker';
export type AttackShape = 'cone' | 'line' | 'circle';

export interface EnemyAttack {
  name: string;
  anim: string;
  shape: AttackShape;
  /** 予備動作（秒）。0.6以上を守ること */
  windup: number;
  recover: number;
  dmg: number;
  /** cone: 半径 / line: 長さ / circle: 半径 */
  range: number;
  /** cone: 半角 / line: 幅 */
  width: number;
  /** この距離以内で使う */
  useDist: number;
  /** line のとき突進する速度 */
  dash?: number;
  /** 飛び道具の速度 */
  shot?: number;
  /** 予告の範囲いっぱいに光線を撃つ */
  beam?: boolean;
}
export interface EnemyDef {
  name: string;
  hp: number;
  speed: number;
  radius: number;
  gauge: number;
  /** 待機するときの距離 */
  keep: number;
  attacks: EnemyAttack[];
  lines: string[];
  leave: string;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  tout: {
    name: '強引な客引き',
    hp: 74,
    speed: 3.2,
    radius: 0.42,
    gauge: 8,
    keep: 2.6,
    attacks: [
      {
        name: '看板ビンタ',
        anim: 'swing',
        shape: 'cone',
        windup: 0.8,
        recover: 0.8,
        dmg: 9,
        range: 2.2,
        width: 0.9,
        useDist: 2.0,
      },
      {
        name: '腕つかみ',
        anim: 'rush',
        shape: 'line',
        windup: 0.95,
        recover: 1.0,
        dmg: 8,
        range: 4.4,
        width: 1.0,
        useDist: 4.4,
        dash: 9,
      },
    ],
    lines: ['お兄さん、一杯どう？', '朝割だよ朝割！', '逃がさないよ〜'],
    leave: '早退しま〜す…',
  },
  phone: {
    name: '歩きスマホ軍団',
    hp: 64,
    speed: 2.4,
    radius: 0.42,
    gauge: 8,
    keep: 3.2,
    attacks: [
      {
        name: '前方不注意',
        anim: 'rush',
        shape: 'line',
        windup: 1.0,
        recover: 0.9,
        dmg: 9,
        range: 6.5,
        width: 1.1,
        useDist: 6.5,
        dash: 7.5,
      },
      {
        name: '通知バイブ',
        anim: 'swing',
        shape: 'circle',
        windup: 0.85,
        recover: 0.9,
        dmg: 8,
        range: 1.9,
        width: 0,
        useDist: 1.8,
      },
    ],
    lines: ['あと1連だけ…', '前？見てません', '充電が…2%…'],
    leave: '充電切れで早退…',
  },
  ghost: {
    name: '残業の亡霊憑き社員',
    hp: 76,
    speed: 3.3,
    radius: 0.42,
    gauge: 9,
    keep: 2.7,
    attacks: [
      {
        name: 'カバン振り',
        anim: 'swing',
        shape: 'cone',
        windup: 0.75,
        recover: 0.8,
        dmg: 10,
        range: 2.3,
        width: 1.0,
        useDist: 2.1,
      },
      {
        name: '終電ダッシュ',
        anim: 'rush',
        shape: 'line',
        windup: 0.95,
        recover: 1.0,
        dmg: 11,
        range: 5.5,
        width: 1.1,
        useDist: 5.5,
        dash: 10,
      },
    ],
    lines: ['まだ…帰れない…', 'あと5分だけ…', '終電…逃した…'],
    leave: '憑き物が…早退します',
  },
  ghostPaper: {
    name: '残業の亡霊憑き社員（書類）',
    hp: 62,
    speed: 2.9,
    radius: 0.42,
    gauge: 9,
    keep: 5,
    attacks: [
      {
        name: '書類投げ',
        anim: 'throw',
        shape: 'line',
        windup: 0.9,
        recover: 1.0,
        dmg: 8,
        range: 9,
        width: 0.7,
        useDist: 8,
        shot: 8,
      },
    ],
    lines: ['至急って書いて…', 'これも…今日中…', '印刷が…終わらない'],
    leave: '定時なので…早退',
  },
  // --- 殴られて怒った人たち。見た目は元の人物のまま ---
  walker: {
    name: '通行人',
    hp: 42,
    speed: 3,
    radius: 0.42,
    gauge: 10,
    keep: 2.6,
    attacks: [
      {
        name: '平手',
        anim: 'swing',
        shape: 'cone',
        windup: 0.85,
        recover: 0.9,
        dmg: 6,
        range: 2,
        width: 0.9,
        useDist: 1.9,
      },
    ],
    lines: ['な、なんですか！', '痛っ！ 急に何！', 'やめてください！'],
    leave: '今日はもう帰る…',
  },
  jerk: {
    name: '困った人',
    hp: 84,
    speed: 3.2,
    radius: 0.42,
    gauge: 14,
    keep: 2.6,
    attacks: [
      {
        name: '振り回し',
        anim: 'swing',
        shape: 'cone',
        windup: 0.8,
        recover: 0.8,
        dmg: 9,
        range: 2.2,
        width: 0.95,
        useDist: 2.0,
      },
      {
        name: '体当たり',
        anim: 'rush',
        shape: 'line',
        windup: 0.95,
        recover: 1.0,
        dmg: 9,
        range: 4.6,
        width: 1.0,
        useDist: 4.6,
        dash: 9,
      },
    ],
    lines: ['やんのか！', 'こっちは急いでんだよ！', '前見て歩け！'],
    leave: 'すみませんでした…',
  },
  // 道をふさぐ集団。1人に手を出すと全員が向かってくるので、1人ずつは弱め
  tourist: {
    name: '旅行者',
    hp: 56,
    speed: 3,
    radius: 0.42,
    gauge: 9,
    keep: 2.8,
    attacks: [
      {
        name: '自撮り棒',
        anim: 'swing',
        shape: 'cone',
        windup: 0.85,
        recover: 0.9,
        dmg: 7,
        range: 2.5,
        width: 0.75,
        useDist: 2.3,
      },
      {
        name: '大荷物アタック',
        anim: 'rush',
        shape: 'line',
        windup: 1,
        recover: 1.1,
        dmg: 9,
        range: 4.8,
        width: 1.2,
        useDist: 4.8,
        dash: 8,
      },
    ],
    lines: ['写真の邪魔です！', 'ここは撮影スポットだよ！', '急に何をするんだ！'],
    leave: 'ホテルに戻ります……',
  },
  pack: {
    name: '学生',
    hp: 50,
    speed: 3.3,
    radius: 0.42,
    gauge: 9,
    keep: 2.7,
    attacks: [
      {
        name: 'リュック回し',
        anim: 'swing',
        shape: 'cone',
        windup: 0.8,
        recover: 0.85,
        dmg: 7,
        range: 2.2,
        width: 1.05,
        useDist: 2,
      },
      {
        name: '横一列タックル',
        anim: 'rush',
        shape: 'line',
        windup: 0.95,
        recover: 1,
        dmg: 8,
        range: 4.6,
        width: 1.1,
        useDist: 4.6,
        dash: 9,
      },
    ],
    lines: ['え、なに!?', 'ノリ悪いって！', '俺らの道なんだけど！'],
    leave: '今日、もう解散で……',
  },
  mate: {
    name: '同僚',
    hp: 70,
    speed: 3.2,
    radius: 0.42,
    gauge: 9,
    keep: 2.7,
    attacks: [
      {
        name: '書類はたき',
        anim: 'swing',
        shape: 'cone',
        windup: 0.8,
        recover: 0.8,
        dmg: 8,
        range: 2.2,
        width: 1.0,
        useDist: 2.0,
      },
      {
        name: '書類投げ',
        anim: 'throw',
        shape: 'line',
        windup: 0.9,
        recover: 1.0,
        dmg: 7,
        range: 9,
        width: 0.7,
        useDist: 7,
        shot: 8,
      },
    ],
    lines: ['え、私!?', '労務に言いますよ！', '疲れてるんですか!?'],
    leave: '早退します…',
  },
  // 秋葉原のメイドさん。このまちで長く店を守ってきたので、とても強い
  maid: {
    name: 'メイドさん',
    hp: 250,
    speed: 4,
    radius: 0.42,
    gauge: 30,
    keep: 3,
    attacks: [
      {
        name: 'おぼん回転斬り',
        anim: 'swing',
        shape: 'circle',
        windup: 0.75,
        recover: 0.6,
        dmg: 14,
        range: 2.7,
        width: 0,
        useDist: 2.4,
      },
      {
        name: 'お給仕ダッシュ',
        anim: 'rush',
        shape: 'line',
        windup: 0.75,
        recover: 0.6,
        dmg: 15,
        range: 7,
        width: 1.1,
        useDist: 7,
        dash: 15,
      },
      {
        name: 'おぼん投げ',
        anim: 'throw',
        shape: 'line',
        windup: 0.7,
        recover: 0.5,
        dmg: 11,
        range: 10,
        width: 0.8,
        useDist: 9,
        shot: 13,
      },
      {
        name: '萌えビーム',
        anim: 'throw',
        shape: 'line',
        windup: 1.05,
        recover: 0.9,
        dmg: 18,
        range: 13,
        width: 1.6,
        useDist: 12,
        beam: true,
      },
    ],
    lines: ['お仕置きの時間です、ご主人さま', 'お行儀が悪いですよ？', 'おいしくなる前に、痛くなりますよ'],
    leave: '……お見それしました。いってらっしゃいませ',
  },
  collector: {
    name: '取り立て屋',
    hp: 200,
    speed: 3.4,
    radius: 0.46,
    gauge: 25,
    keep: 2.8,
    attacks: [
      {
        name: '督促状',
        anim: 'throw',
        shape: 'line',
        windup: 0.85,
        recover: 0.8,
        dmg: 10,
        range: 9,
        width: 0.8,
        useDist: 8,
        shot: 9,
      },
      {
        name: '利息パンチ',
        anim: 'swing',
        shape: 'cone',
        windup: 0.75,
        recover: 0.75,
        dmg: 12,
        range: 2.4,
        width: 1.05,
        useDist: 2.2,
      },
      {
        name: '差し押さえ',
        anim: 'rush',
        shape: 'line',
        windup: 0.95,
        recover: 1.0,
        dmg: 13,
        range: 5.5,
        width: 1.1,
        useDist: 5.5,
        dash: 10,
      },
    ],
    lines: ['利息は待ってくれねえぞ！', '期限は昨日だ！', 'きっちり払ってもらう！'],
    leave: '……今日のところは帰る',
  },
  joker: {
    name: JOKER.name,
    hp: JOKER.hp,
    speed: 4.4,
    radius: JOKER.radius,
    gauge: 100,
    keep: 3,
    attacks: [],
    lines: JOKER.lines,
    leave: JOKER.leave,
  },
  thug: {
    name: '取り立て屋の子分',
    hp: 60,
    speed: 3.2,
    radius: 0.42,
    gauge: 9,
    keep: 2.7,
    attacks: [
      {
        name: '平手',
        anim: 'swing',
        shape: 'cone',
        windup: 0.85,
        recover: 0.9,
        dmg: 8,
        range: 2.1,
        width: 0.9,
        useDist: 2.0,
      },
    ],
    lines: ['アニキ、任せてください！', '払え払え〜！'],
    leave: 'アニキ〜、すみません〜',
  },
  chief: {
    name: '上司',
    hp: 230,
    speed: 3.4,
    radius: 0.45,
    gauge: 20,
    keep: 2.8,
    attacks: [
      {
        name: '指導',
        anim: 'swing',
        shape: 'cone',
        windup: 0.7,
        recover: 0.7,
        dmg: 12,
        range: 2.5,
        width: 1.1,
        useDist: 2.3,
      },
      {
        name: '差し戻し',
        anim: 'throw',
        shape: 'line',
        windup: 0.85,
        recover: 0.8,
        dmg: 10,
        range: 9,
        width: 0.8,
        useDist: 8,
        shot: 9,
      },
      {
        name: '詰め寄り',
        anim: 'rush',
        shape: 'line',
        windup: 0.9,
        recover: 0.9,
        dmg: 13,
        range: 5.5,
        width: 1.1,
        useDist: 5.5,
        dash: 10,
      },
    ],
    lines: ['上司に手を上げるのか！', '査定に響くぞ！', 'これは指導だ！'],
    leave: '……今日は直帰する……',
  },
};
