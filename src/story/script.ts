import { STORES, type StoreId } from '../config/items';
import { FRONT, headAt, MEET } from '../config/office';
import { MY_SEAT } from '../config/stages';
import { JOKER } from '../config/rivals';
import { REWARD } from '../config/battle';
import { JERK, PARTY, SPOTS as STANDS, type PartyId } from '../config/street';
import { CATS } from '../config/cats';
import { WORLD } from '../config/world';
import { sagaNow } from './saga';
import type { Job } from '../life/jobs';
import { dateOf, dunning, roll, weekOf, yen, type Life } from '../life/life';
import { bossModel, enemyModel } from '../render/models';
import { MALL } from '../config/mall';
import { WARDROBE } from '../config/wear';
import { LOOKS } from './cast';
import type { VoiceKind } from '../config/voice';
import type { Ctx, NpcDef, SpotDef, Step, Talk } from './types';

const ME = WORLD.hero,
  P = Math.PI;
const say = (who: string, text: string): Step => ({ k: 'say', who, text });
const ask = (text: string, options: string[], who = ME): Step => ({ k: 'ask', who, text, options });
/** 最後の選択肢が、手を出すもの */
const fist = (text: string, options: string[], who = ME): Step => ({
  k: 'ask',
  who,
  text,
  options,
  hit: options.length - 1,
});
const today = (c: Ctx, n: number, salt: number) => Math.floor(roll(c.life.seed, c.life.day, salt) * n);
/** 日替わりの一言 */
const chat = (name: string, salt: number, lines: string[]) =>
  function* (c: Ctx): Talk {
    yield say(name, lines[today(c, lines.length, salt)]);
  };

/** 相棒の猫。大事な場面でだけ、小声で口をはさむ */
export const CAT = CATS.kinako.name;
/** 声の付いた、主人公の台詞。声は voice/scene/say-<鍵>.mp3 */
const vow = (key: string, text: string): Step => ({ k: 'say', who: ME, text, voice: `say-${key}` });
/** 声の付いた、もちゃの台詞。声は voice/mocha/tip-<鍵>.mp3 */
const mew = (key: string, text: string): Step => ({ k: 'say', who: CAT, text, voice: `tip-${key}` });
/** 初日の駅前。潜入の始まり */
export function* opening(): Talk {
  yield vow('open-1', '秋葉原。潜入先のビルは、歩いてすぐだ。……潜入を開始する。');
  yield mew('open-2', 'いいかにゃ？ スパイは、目立っちゃだめだにゃ。ケンカは、ぜったい禁止だにゃ！');
  yield vow('open-3', 'わかっている。……気に入らない奴が、いなければな。');
}
/** 初戦の相手に絡まれた。言われたそばから、手が出る */
export function* provoked(c: Ctx, name: string, rage: string): Talk {
  yield say(name, rage);
  yield vow('open-4', '……気に入らない奴は、ぶっ飛ばす。それだけだ。');
  yield mew('open-5', '言ったそばからにゃー！？');
  c.after.hit = true;
}
/** 初戦の後。傷を負い、最初の行き先が薬局になる */
export function* wounded(): Talk {
  yield mew('hurt-1', 'にゃっ！ 腕、切れてるにゃ！ 血が出てるにゃ！');
  yield vow('hurt-4', '……かすり傷だ。任務に遅れる。');
  yield mew('hurt-2', 'だめだにゃ！ 手持ちの薬は戦いに取っておいて、先に薬局で薬を買うにゃ。');
  yield mew('hurt-3', '左手の、緑の看板の駅ビルの中だにゃ。');
}
/** 手当ての前に、会社のほうへ行こうとした */
export function* halted(): Talk {
  yield mew('halt-1', '待つにゃ！ 会社より、傷の手当てが先だにゃ。');
  yield vow('halt-2', '……わかった。薬局に寄る。');
}
/** 薬を買って、手当てが済んだ */
export function* patched(): Talk {
  yield mew('care-1', 'よし、血は止まったにゃ。');
  yield vow('care-3', '問題ない。任務に戻る。');
  yield mew('care-2', '買った薬は、戦いの「道具」で使えるにゃ。さあ、会社へ行くにゃ！');
}

/** 通り道の邪魔者。近づくと絡んできて、そのまま戦いになる */
interface Pest {
  id: string;
  name: string;
  model: NpcDef['model'];
  pose?: string;
  /** 声の種類（voice/manifest.json の foes） */ voice: VoiceKind;
  /** 向かってくるときの台詞。声は voice/<voice>/meet-<id>.mp3 */ rage: string;
}
export const PESTS: Pest[] = [
  // --- 因縁をつけてくる ---
  {
    id: 'tout',
    name: '強引な客引き',
    model: () => enemyModel('tout'),
    voice: 'yakara',
    rage: '一杯付き合うまで、ここは通さねえぞ！',
  },
  {
    id: 'phone',
    name: '歩きスマホの男',
    model: () => enemyModel('phone'),
    pose: 'phone',
    voice: 'yakara',
    rage: '今ので負けたじゃねえか！ どうしてくれんだ！',
  },
  {
    id: 'bump',
    name: 'ぶつかってくる男',
    model: LOOKS.uncle,
    voice: 'yakara',
    rage: '痛えな！ 謝れよ、おい！',
  },
  {
    id: 'loud',
    name: '大声で電話する男',
    model: LOOKS.oda,
    pose: 'call',
    voice: 'yakara',
    rage: '今の話、聞いたな！？ 生かして帰さねえ！',
  },
  {
    id: 'smoke',
    name: '歩きたばこの男',
    model: LOOKS.smoke,
    voice: 'yakara',
    rage: '何見てんだ！ 文句があるなら来い！',
  },
  {
    id: 'preach',
    name: '説教好きの男',
    model: LOOKS.preach,
    pose: 'fold',
    voice: 'elder',
    rage: '何だ、その歩き方は！ たたき直してやる！',
  },
  {
    id: 'cutin',
    name: '割り込みの若者',
    model: LOOKS.student,
    voice: 'hype',
    rage: 'は？ 今、にらんだよね。やる気？',
  },
  // --- 酒に飲まれている ---
  {
    id: 'drunk',
    name: '酔っぱらい',
    model: LOOKS.drunk,
    pose: 'dizzy',
    voice: 'drunk',
    rage: 'なんだぁ？ 俺は、酔ってねえぞぉ！',
  },
  {
    id: 'sake',
    name: 'からみ酒の男',
    model: LOOKS.sake,
    pose: 'dizzy',
    voice: 'drunk',
    rage: '飲まなきゃ、やってられっかぁ！ お前も来い！',
  },
  // --- うれしすぎて暴れている ---
  {
    id: 'champ',
    name: '優勝に沸くファン',
    model: LOOKS.champ,
    pose: 'cheer',
    voice: 'hype',
    rage: '優勝だあ！ うれしすぎて、体が止まらねえ！',
  },
  {
    id: 'live',
    name: 'ライブに当たった男',
    model: LOOKS.live,
    pose: 'cheer',
    voice: 'hype',
    rage: 'ライブ、当たったあ！ この喜びを、受け止めてくれ！',
  },
  {
    id: 'film',
    name: '無断撮影の配信者',
    model: LOOKS.film,
    pose: 'phone',
    voice: 'hype',
    rage: '会社員に勝てるか、やってみた！ はい、スタート！',
  },
];
/** 初戦の相手。初日の駅前で、必ず絡んでくる */
export const FIRST = 'tout';
interface Meeting {
  id: string;
  /** SPOTS の番号 */ at: number;
}
/** その日の通り道に出る人と集団。朝と夕方で別々に決まり、場所は重ならない */
export function streetOf(seed: number, day: number, evening: boolean) {
  const salt = evening ? 350 : 300,
    r = (n: number) => roll(seed, day, salt + n),
    free = STANDS.map((_, i) => ({ i, r: r(i) }))
      .sort((a, b) => a.r - b.r)
      .map((q) => q.i),
    party = { tour: -1, pack: -1 } as Record<PartyId, number>;
  (['tour', 'pack'] as const).forEach((id, i) => {
    if (r(20 + i) < PARTY.chance[id]) party[id] = free.pop()!;
  });
  // 朝の道には、必ずだれかいる。初日は夕方も
  const alone = party.tour < 0 && party.pack < 0,
    n = Math.max(day === 1 || (!evening && alone) ? 1 : 0, JERK.count.find(([p]) => r(22) < p)?.[1] ?? 1),
    jerks: Meeting[] = PESTS.map((p, i) => ({ id: p.id, r: r(24 + i) }))
      .sort((a, b) => a.r - b.r)
      .slice(0, n)
      .map(({ id }) => ({ id, at: free.pop()! }));
  // はじめての朝は、駅前の初戦の相手（FIRST）と、道の先に1人。集団は出ない
  if (day === 1 && !evening)
    return {
      party: { tour: -1, pack: -1 },
      jerks: [
        { id: FIRST, at: 0 },
        { id: jerks.find((q) => q.id !== FIRST)?.id ?? 'bump', at: 3 + Math.floor(r(60) * (STANDS.length - 3)) },
      ],
    };
  return { party, jerks };
}
const pestNow = (l: Life, e: boolean, id: string) => streetOf(l.seed, l.day, e).jerks.find((q) => q.id === id);
/** 向こうから絡んでくる人か */
export const isPest = (id: string) => PESTS.some((p) => p.id === id);
/** 有無を言わせず、向かってくる。こちらがふらふらのときだけは、見逃してくれる */
function* clash(c: Ctx, name: string, rage: string): Talk {
  if (c.fit) {
    yield say(name, rage);
    c.after.hit = true;
  } else {
    yield say(name, '……なんだ、もうふらふらじゃないか。今日は見逃してやる。');
    c.after.clear = true;
  }
}
const pestNpc = (p: Pest): NpcDef => ({
  id: p.id,
  stage: 'akiba',
  name: p.name,
  x: 0,
  z: 0,
  dir: 0,
  pose: p.pose,
  model: p.model,
  foe: 'jerk',
  when: (l, e) => !!pestNow(l, e, p.id),
  at(l, e) {
    const [x, z, turn] = STANDS[pestNow(l, e, p.id)!.at];
    // 駅から来る人にも、帰る人にも、正面から立ちはだかる
    return [x, z, turn + (e ? P : 0)];
  },
  talk: (c) => (p.id === FIRST && !c.life.taught && c.fit ? provoked(c, p.name, p.rage) : clash(c, p.name, p.rage)),
});
/** 店員。声を掛けると売り場が開く */
const clerk = (id: StoreId, name: string, model: NpcDef['model'], lines: string[], buy = '買い物をする'): NpcDef => {
  const [x, z, dir] = STORES[id].at,
    // 売り台の横、正面寄りに立つ
    u = 1.95,
    o = 0.75;
  return {
    id: `shop-${id}`,
    stage: 'akiba',
    name,
    x: x + Math.cos(dir) * u + Math.sin(dir) * o,
    z: z - Math.sin(dir) * u + Math.cos(dir) * o,
    dir,
    model,
    foe: 'mate',
    *talk(c) {
      if ((yield ask(lines[today(c, lines.length, 20)], [buy, 'また今度'], name)) === 0) c.after.store = id;
    },
  };
};
const TOUR: [string, NpcDef['model'], string?][] = [
    ['旅行者 ダニー', LOOKS.tourA, 'point'],
    ['旅行者 ルカ', LOOKS.tourB, 'talk'],
    ['旅行者 エマ', LOOKS.tourC, 'cheer'],
    ['旅行者 ヨハン', LOOKS.tourD],
  ],
  PACK: [string, NpcDef['model'], string?][] = [
    ['横並びの学生 タク', LOOKS.packA, 'talk'],
    ['横並びの学生 リク', LOOKS.packB, 'call'],
    ['横並びの学生 ショウ', LOOKS.packC, 'cheer'],
    ['横並びの学生 ケン', LOOKS.packD, 'talk'],
  ];
/** 道いっぱいに広がる集団。浮かれて暴れていて、近づくと巻き込まれる */
export const MOBS: Record<PartyId, { voice: VoiceKind; rage: string }> = {
  tour: { voice: 'hype', rage: 'ニッポン、サイコー！ お祭りだあ！' },
  pack: { voice: 'hype', rage: '試験、終わったあ！ 今日は暴れるぞ！' },
};
const partyNpcs = (id: PartyId): NpcDef[] =>
  PARTY.row.map(([side, fore], i): NpcDef => {
    const [name, model, pose] = (id === 'tour' ? TOUR : PACK)[i];
    return {
      id: `${id}${i}`,
      stage: 'akiba',
      name,
      x: 0,
      z: 0,
      dir: 0,
      pose,
      model,
      foe: id === 'tour' ? 'tourist' : 'pack',
      party: id,
      when: (l, e) => streetOf(l.seed, l.day, e).party[id] >= 0,
      at(l, e) {
        const [x, z, turn] = STANDS[streetOf(l.seed, l.day, e).party[id]],
          c = Math.cos(turn),
          k = Math.sin(turn);
        // 隣の仲間の方へ、少し向き合う
        return [x + side * c + fore * k, z + fore * c - side * k, turn - Math.sign(side) * 0.7];
      },
      talk: (q) => clash(q, name, MOBS[id].rage),
    };
  });

export const COLLECTOR = 'collector';
/** ジョーカーがいる夜か。4週に一度は必ず */
export const jokerOut = (seed: number, day: number, evening: boolean) =>
  evening && (weekOf(day) % 4 === 0 || roll(seed, day, 77) < JOKER.chance);
/** その夜に出るのは、2人のどちらか。必ず出る週は交互 */
export const jokerOf = (seed: number, day: number) => {
  const w = weekOf(day);
  return w % 4 === 0 ? (w / 4 + 1) % 2 : roll(seed, day, 78) < 0.5 ? 0 : 1;
};
/** メインストーリーの出番だけ現れる人 */
const sagaNpc = (
  id: string,
  name: string,
  stage: NpcDef['stage'],
  x: number,
  z: number,
  dir: number,
  model: NpcDef['model'],
  pose?: string,
): NpcDef => ({
  id,
  stage,
  name,
  x,
  z,
  dir,
  pose,
  model,
  foe: 'chief',
  when: (l, e) => sagaNow(l)?.who === id && (stage === 'office' || e),
  *talk() {
    yield say(name, '……。');
  },
});
export const NPCS: NpcDef[] = [
  sagaNpc('mido', 'バイスプレジデント 御堂', 'office', 0, -21, 0, LOOKS.mido, 'fold'),
  sagaNpc('hiruma', '社長 蛭間', 'akiba', -66, -79.6, -P / 2, LOOKS.hiruma, 'fold'),
  sagaNpc('hiruma2', '社長 蛭間', 'akiba', -66, -79.6, -P / 2, LOOKS.hiruma),
  sagaNpc('shiraishi', '税務調査官 白石', 'akiba', -148.5, -113.4, P, LOOKS.shiraishi),
  // --- 借金があると待ち伏せている ---
  {
    id: COLLECTOR,
    stage: 'akiba',
    name: '取り立て屋 鬼塚',
    x: -14,
    z: -35,
    dir: 0,
    pose: 'fold',
    model: LOOKS.collector,
    foe: 'collector',
    when: (l) => dunning(l),
    *talk(c) {
      const n = '取り立て屋 鬼塚',
        l = c.life;
      if (!dunning(l)) {
        yield say(n, '話はついた。……達者でな。');
        return;
      }
      yield say(
        n,
        l.repelled
          ? 'この前は世話になったな。今日は連れがいるぜ。'
          : 'よう。急な出費だったそうだな。気の毒に。で、返済だ。',
      );
      yield say(CAT, '待ってもらうと、1割増えるにゃ。返せるなら、返すにゃ。');
      const all = l.money >= l.debt,
        a = yield fist(
          `借金は${yen(l.debt)}。どうする？`,
          [all ? '全額返す' : `手持ちの${yen(l.money)}を渡す`, '待ってもらう（1割増し）', '殴って追い払う'],
          n,
        );
      if (a === 2) {
        c.after.hit = true;
        return;
      }
      c.after.debt = a === 0 ? 'pay' : 'wait';
      yield say(
        n,
        a === 0
          ? all
            ? '確かに。……あんた、律儀だな。'
            : '今日はこれで我慢してやる。続きはまた来る。'
          : '待ってやる。会社には、もう電話しておいた。',
      );
    },
  },
  // --- 帰り道の隠し強敵 ---
  ...JOKER.names.map((name, i): NpcDef => ({
    id: i ? 'joker2' : JOKER.id,
    stage: 'akiba',
    name,
    x: -131.5,
    z: -113.5,
    dir: -P * 0.7,
    pose: 'fold',
    model: i ? LOOKS.joker2 : LOOKS.joker,
    foe: 'joker',
    // 本筋の夜は、必ず西尾が待っている
    when: (l, e) =>
      e && sagaNow(l)?.who === JOKER.id ? !i : jokerOut(l.seed, l.day, e) && jokerOf(l.seed, l.day) === i,
    *talk(c) {
      const w = c.life.jokers ?? 0,
        other = JOKER.names[1 - i].split(' ')[1];
      yield say(
        name,
        w
          ? i
            ? `${other}から聞いたよ。${w}回も勝ったんだって？ 次は、こちらの番だ。`
            : `また会ったね。${w}敗では、まだ足りないらしい。`
          : i
            ? 'こんばんは。切り札が1枚だけだと、誰が決めた？'
            : 'こんばんは。社内の誰よりも強い人間が、なぜ外にいると思う？',
      );
      if (
        (yield ask(`勝てば賞金${yen(REWARD.joker.yen[0])}。勝負するかい？`, ['勝負する', '今日はやめておく'], name)) ===
        0
      )
        c.after.hit = true;
      else yield say(name, `賢明だ。4週に一度は、私か${other}が、必ずここにいるよ。`);
    },
  })),
  // --- 通勤路 ---
  {
    id: 'staff',
    stage: 'akiba',
    name: '駅員 駒田',
    x: -4.2,
    z: 9.4,
    dir: P * 0.75,
    model: LOOKS.staff,
    foe: 'mate',
    *talk(c) {
      yield say(
        '駅員 駒田',
        c.evening
          ? 'お疲れさまです。今日もご無事で何よりです。'
          : [
              'おはようございます。会社は中央通りを渡った先ですよ。',
              '今日は時間どおりに動いています。言い訳は別のものを。',
              'いってらっしゃいませ。足元にお気をつけて。',
            ][today(c, 3, 1)],
      );
    },
  },
  {
    id: 'mint',
    stage: 'akiba',
    name: 'ミント',
    x: -16.8,
    z: -45.4,
    dir: P / 2,
    model: LOOKS.mint,
    foe: 'maid',
    *talk(c) {
      yield say(
        'ミント',
        c.evening
          ? 'おかえりなさいませ、ご主人さま。今日も顔が疲れてます。'
          : 'おはようございます、ご主人さま。朝の一杯、試飲をどうぞ！',
      );
      c.heal(40);
      yield say(ME, '……ありがとう。少し元気が出た。');
    },
  },
  {
    id: 'alex',
    stage: 'akiba',
    name: '旅行者 アレックス',
    x: -100.4,
    z: -80,
    dir: P * 0.8,
    model: LOOKS.alex,
    foe: 'mate',
    when: (l, e) => roll(l.seed, l.day, e ? 31 : 30) < 0.5,
    *talk(c) {
      const n = '旅行者 アレックス',
        a = yield ask('スミマセン、エキは、ドッチデスカ？', ['大通りから東へ。鉄橋が目印です', '知りません'], n);
      if (a === 0) {
        yield say(n, 'アリガトウ！ シゴト、ガンバッテ！');
        c.spirit(15);
      } else yield say(n, 'オー……ニホンジン、イソガシイ……。');
    },
  },
  ...PESTS.map(pestNpc),
  // --- 駅ビル。駅を出て左手のビルの1階に、店が並ぶ ---
  {
    id: 'mall-guide',
    stage: 'akiba',
    name: '駅ビル案内 大塚',
    x: MALL.front + 2.2,
    z: 4.4,
    dir: P / 2,
    model: LOOKS.guide,
    foe: 'mate',
    *talk(c) {
      const lines = [
        'いらっしゃいませ。お薬も、便利な道具も、この中ですよ。',
        '出勤前のお買い物、間に合いますよ。奥の3軒は、お声を掛けるだけで買えます。',
        '雨の日も、喧嘩のあとも、駅ビルへどうぞ。',
      ];
      yield say('駅ビル案内 大塚', lines[today(c, lines.length, 21)]);
    },
  },
  ...(
    [
      ['買い物客 美咲', LOOKS.tourC, MALL.front - 5, -5.6, -1.2, '薬局、朝から開いてるの助かるなあ。'],
      [
        '買い物客 直人',
        LOOKS.tourB,
        MALL.front - 4.2,
        1.6,
        -1.8,
        'いちばん右の店、何を売ってるんだろう。……目が合った。',
      ],
    ] as const
  ).map(([name, model, x, z, dir, line], i): NpcDef => ({
    id: `mall-${i}`,
    stage: 'akiba',
    name,
    x,
    z,
    dir,
    model,
    foe: 'mate',
    *talk() {
      yield say(name, line);
    },
  })),
  // --- 店 ---
  clerk('drug', '薬局 早川', LOOKS.clerkA, [
    'いらっしゃいませ。二日酔いですか、喧嘩ですか。',
    '無理は禁物ですよ。……と、毎朝言っています。',
  ]),
  clerk('gadget', '店主 丸山', LOOKS.clerkC, [
    '煙幕に、閃光弾。……用途？ 防災ですよ、防災。',
    '技の連発で困ったら、冷却剤をどうぞ。頭も冷えます。',
    'お客さん、堅気の目じゃないね。いや、何も聞きませんよ。',
  ]),
  ...(WARDROBE
    ? [
        clerk(
          'wear',
          '店長 糸井',
          LOOKS.clerkD,
          [
            'いらっしゃいませ。スーツのまま帰る人生、もったいないですよ。',
            '試着は無料です。鏡の前では、みんな主役ですから。',
            '上も下も飾りも、別々に選べますよ。',
          ],
          '服を見る',
        ),
      ]
    : []),
  clerk(
    'dark',
    '闇商人',
    LOOKS.dealer,
    [
      '……見ない顔だね。いや、いい顔だ。力に飢えた顔だ。',
      '表の店じゃ扱えない石がある。値段？ 聞いてから腰を抜かしな。',
      'この石で会社が傾いたことがある。もちろん、買った側のね。',
    ],
    '石を見せてもらう',
  ),
  // --- ビルの1階と3階 ---
  {
    id: 'reception',
    stage: 'akiba',
    name: '受付 水沢',
    x: -152,
    z: -113.4,
    dir: P,
    model: LOOKS.reception,
    foe: 'mate',
    *talk(c) {
      yield say(
        '受付 水沢',
        c.evening
          ? 'お疲れさまでした。……お怪我はありませんか？'
          : [
              `おはようございます。${WORLD.company}は18階です。`,
              'エスカレーターで3階へ上がって、エレベーターにお乗り換えください。',
              '今日も18階から怒鳴り声が聞こえました。いつもどおりです。',
            ][today(c, 3, 2)],
      );
    },
  },
  {
    id: 'guard',
    stage: 'akiba',
    name: '警備 岩本',
    x: -186,
    z: -117.6,
    dir: P * 0.2,
    model: LOOKS.guard,
    foe: 'chief',
    *talk(c) {
      yield say('警備 岩本', c.evening ? '定時退社、確認。よい夜を。' : '社員証、よし。……拳の傷も、よし。通れ。');
    },
  },
  // --- 18階 ---
  {
    id: 'front',
    stage: 'office',
    name: '受付 白石',
    x: 0,
    z: FRONT.desk - 0.75,
    dir: 0,
    model: LOOKS.clerkA,
    foe: 'mate',
    talk: chat('受付 白石', 15, [
      `おはようございます。${WORLD.company}です。……あ、社員の方でしたか。`,
      '来客は10時から3件です。……お顔、見覚えがありませんね。新しい方ですか？',
      'オフィスは、壁の両脇からどうぞ。社員証はかざすだけです。',
      '昨日も、知らない会社の方が専務を訪ねていらっしゃいました。……内緒ですよ。',
    ]),
  },
  {
    id: 'sakura',
    stage: 'office',
    name: 'オフィサー 佐野',
    x: -5.25,
    z: 4.9,
    dir: -P / 2,
    pose: 'sitWork',
    model: LOOKS.sakura,
    foe: 'mate',
    talk: chat('オフィサー 佐野', 3, [
      'おはようございます。松浦さんの会議は、結論を先に言うと早く終わりますよ。',
      '断るなら、早いほうが傷は浅いです。経験上。',
      '昨日の議事録、まだ昨日が終わっていません。',
      '席、代わりましょうか？ ……冗談です。',
    ]),
  },
  {
    id: 'kuroki',
    stage: 'office',
    name: 'オフィサー 村瀬',
    x: 5.25,
    z: -11.3,
    dir: P / 2,
    pose: 'sitWork',
    model: LOOKS.kuroki,
    foe: 'mate',
    talk: chat('オフィサー 村瀬', 4, [
      '……サーバーは生きている。私は、どうだろう。',
      '……尾崎さんは、数字の根拠だけは聞いてくれる。',
      '……佐久間さんの声で、監視装置が鳴った。',
      '……殴ると、評価が下がる。たまに、上がる。',
    ]),
  },
  {
    id: 'noguchi',
    stage: 'office',
    name: 'リーダー 飯打',
    ...headAt('noguchi'),
    pose: 'sitWork',
    model: LOOKS.noguchi,
    foe: 'chief',
    talk: chat('リーダー 飯打', 5, [
      '私は何も見ていない。君も見ていない。いいね？',
      '仕事？ 席にいれば、向こうからやって来るよ。',
      'リーダーとは、先頭で謝る人のことだ。',
    ]),
  },
  {
    id: 'tamura',
    stage: 'office',
    name: 'オフィサー 坂巻',
    x: 5.25,
    z: 4.9,
    dir: P / 2,
    pose: 'sitWork',
    model: LOOKS.tamura,
    foe: 'mate',
    talk: chat('オフィサー 坂巻', 6, [
      '領収書って、なくすために存在するんですかね。',
      '集中ゲージは、リミットがあると緑が広がるんですよ。',
      '通勤中に暴れてきた日は、仕事がはかどるらしいです。',
    ]),
  },
  {
    id: 'hinata',
    stage: 'office',
    name: 'オフィサー 日向',
    x: 5.25,
    z: 1.5,
    dir: P / 2,
    pose: 'sitWork',
    model: LOOKS.hinata,
    foe: 'mate',
    talk: chat('オフィサー 日向', 7, [
      '先輩、定時って都市伝説ですか？',
      '先輩みたいに断れる大人になりたいです。',
      '昨日、寝言で「承知しました」と言ってたそうです。',
    ]),
  },
  {
    id: 'iiboshi',
    stage: 'office',
    name: 'リーダー 飯星',
    x: 5.25,
    z: -14.7,
    dir: P / 2,
    pose: 'sitWork',
    model: LOOKS.iiboshi,
    foe: 'chief',
    talk: chat('リーダー 飯星', 14, [
      '君のあの企画、私の名前で出しておいたから。感謝してね。',
      'え、もう帰るの？ いや、いいんだよ。評価するのは私だけど。',
      '怒ってないよ。君のために、がっかりしているだけ。',
    ]),
  },
  {
    id: 'kawabe',
    stage: 'office',
    name: 'リーダー 喜田村',
    x: -5.25,
    z: -14.7,
    dir: -P / 2,
    pose: 'sitWork',
    model: LOOKS.kawabe,
    foe: 'chief',
    talk: chat('リーダー 喜田村', 8, [
      '胃薬を切らしてね。君、持ってない？',
      '頼み事は、まとめて席に持っていくよ。',
      '評価？ 気分だよ。いや、総合的な判断だよ。',
    ]),
  },
  {
    id: 'morishita',
    stage: 'office',
    name: 'リーダー 前島',
    x: -5.25,
    z: 1.5,
    dir: -P / 2,
    pose: 'sitWork',
    model: LOOKS.morishita,
    foe: 'chief',
    talk: chat('リーダー 前島', 9, [
      '締切は昨日よ。何の、とは言ってないけど。',
      '相手の性格に合わせた一言が、お使いのコツよ。',
      '給料は毎週その週の分が出るわ。勉強に使うか、武器に使うかよ。',
    ]),
  },
  {
    id: 'kowaku',
    stage: 'office',
    name: 'オフィサー 小和朽',
    x: -5.25,
    z: -7.9,
    dir: -P / 2,
    pose: 'sitWork',
    model: LOOKS.kowaku,
    foe: 'mate',
    talk: chat('オフィサー 小和朽', 14, [
      '企画書の1枚目だけ、12回直しました。中身は、まだ白紙です。',
      '松浦さんの会議、始まる前の会議から出ると楽ですよ。',
      '通路ぎわの席なので、定時の足音が全部聞こえます。',
    ]),
  },
  {
    id: 'nagashima',
    stage: 'office',
    name: 'リーダー 長島',
    x: 5.25,
    z: 8.3,
    dir: P / 2,
    pose: 'sitWork',
    model: LOOKS.nagashima,
    foe: 'chief',
    talk: chat('リーダー 長島', 15, [
      '数字は後からついてくる。……まだ、来ていないがね。',
      '佐久間さんの朝礼は、耳栓より笑顔で乗り切るんだ。',
      '坂巻の領収書を見たら、教えてくれ。3枚ほど行方不明だ。',
    ]),
  },
  {
    id: 'president',
    stage: 'office',
    name: 'プレジデント 永井',
    x: 16,
    z: -36.75,
    dir: 0,
    pose: 'sit',
    model: LOOKS.president,
    foe: 'chief',
    talk: chat('プレジデント 永井', 13, [
      'うむ。……で、君は誰だったかな。',
      '最上階？ あそこは、私もまだ入れてもらえない。',
      '「早く帰れ」と額に入れたら、誰も帰らなくなってね。',
      'うちは140人いるそうだ。私が顔を知っているのは3人だ。',
    ]),
  },
  {
    id: 'M',
    stage: 'office',
    name: 'エグゼクティブ・オフィサー 松浦',
    ...headAt('M'),
    pose: 'sitWork',
    boss: 'M',
    model: () => bossModel('M'),
    foe: 'chief',
    talk: chat('エグゼクティブ・オフィサー 松浦', 10, [
      '今、立ち話をしたね。これは会議だ。議事録を頼む。',
      '会議室は空いているかね。いや、常に私が使っている。',
    ]),
  },
  {
    id: 'C',
    stage: 'office',
    name: 'エグゼクティブ・オフィサー 尾崎',
    ...headAt('C'),
    pose: 'sitWork',
    boss: 'C',
    model: () => bossModel('C'),
    foe: 'chief',
    talk: chat('エグゼクティブ・オフィサー 尾崎', 11, [
      'その靴、床を減らしています。静かに歩きなさい。',
      '私に話しかけると、時給から引きます。',
    ]),
  },
  {
    id: 'G',
    stage: 'office',
    name: 'エグゼクティブ・オフィサー 佐久間',
    ...headAt('G'),
    pose: 'sitWork',
    boss: 'G',
    model: () => bossModel('G'),
    foe: 'chief',
    talk: chat('エグゼクティブ・オフィサー 佐久間', 12, [
      '声が小さァい！！ もう一度！！',
      '熱があるだと？ それは情熱だァ！！',
    ]),
  },
  // --- 道をふさぐ集団 ---
  ...partyNpcs('tour'),
  ...partyNpcs('pack'),
];
export const nameOf = (id: string) => NPCS.find((n) => n.id === id)!.name;

export const SPOTS: SpotDef[] = [
  { id: 'seat', stage: 'office', x: MY_SEAT.x + 0.7, z: MY_SEAT.z, label: '座る' },
  { id: 'meet', stage: 'office', x: MEET.me.x, z: MEET.me.z + 1.1, label: '着席' },
];

// --- 仕事の会話 ---
const shuffle = <T>(a: T[]) =>
  a
    .map((v) => [Math.random(), v] as const)
    .sort((p, q) => p[0] - q[0])
    .map(([, v]) => v);
/** 依頼。引き受ける・断る・殴る */
export const offer = (job: Job) =>
  function* (c: Ctx): Talk {
    const who = nameOf(job.by);
    yield say(who, job.ask);
    const a = yield fist(`【${job.title}】`, [job.kind === 'meeting' ? '会議に出る' : '引き受ける', '断る', '殴る']);
    if (a === 0) {
      c.after.take = true;
      yield say(
        ME,
        job.kind === 'desk'
          ? '承知しました。すぐに。'
          : job.kind === 'meeting'
            ? '会議室へ伺います。'
            : `${nameOf(job.to!)}ですね。行ってきます。`,
      );
    } else if (a === 1) {
      c.after.take = false;
      yield say(ME, 'お断りします。');
    } else c.after.hit = true;
  };
export const refused = (job: Job, ok: boolean) =>
  function* (): Talk {
    yield say(
      nameOf(job.by),
      ok ? '……そうか。言われてみれば、要らない仕事だった。' : '断る、だと？ 覚えておくよ。査定の日まで。',
    );
  };
export const reaction = (job: Job, r: 'great' | 'ok' | 'fail', call = false) =>
  function* (): Talk {
    yield say(nameOf(job.by) + (call ? '（内線）' : ''), job[r]);
  };

/** お使いの相手ごとの、合う言い方 [台詞, 名案, 無難, 失言] */
const HAND: Record<string, [string, [string, string], [string, string], [string, string]][]> = {
  president: [
    [
      'うむ。私に、何の用かね。',
      ['要点を3行で伝える', '3行！ 君は話がわかる。通しなさい。'],
      ['書類を丁寧に差し出す', 'うむ、預かろう。'],
      ['「誰でしたっけ」と聞く', '……プレジデントだ。'],
    ],
    [
      'その書類は、長いのかね。',
      ['「1枚です」と答える', '素晴らしい。全社員に見習わせよう。'],
      ['「読めばわかります」', '……読もう。眼鏡はどこだ。'],
      ['その場で朗読を始める', '……もう、昼休みが終わったよ。'],
    ],
  ],
  sakura: [
    [
      'また私に、ですか……？',
      ['断ってもいいですよ、と添える', '……ありがとうございます。それなら、やります。'],
      ['すみません、と渡す', 'はい。慣れてますから。'],
      ['笑顔で3倍に盛る', '……今日は、帰ります。'],
    ],
    [
      '今、手が離せなくて。',
      ['終わるまで待つ', '待ってくれる人、初めてです。'],
      ['机に置いていく', 'あとで見ますね。'],
      ['大声で読み上げる', '全部、聞こえてます……。'],
    ],
  ],
  tamura: [
    [
      'うわ、嫌な予感しかしない。',
      ['領収書を一緒に数える', '神……！ すぐ直します！'],
      ['事実だけ伝える', 'ですよねー。直します。'],
      ['「却下」と3回言う', '3倍にして返しますよ！'],
    ],
    [
      '今月、もう後がないんですよ。',
      ['数字の見せ方を提案する', 'それ、いける気がする！'],
      ['頑張ってください、と言う', '頑張ります。はい。'],
      ['後ろを指さす', 'え、後ろに誰かいるんですか!?'],
    ],
  ],
  hinata: [
    [
      '先輩、これって怒られてます？',
      ['「期待されてるんだよ」', '頑張ります！ 声も出します！'],
      ['「読めばわかる」', '読みます。……読みました。'],
      ['「そうだよ」', '…………（無言）'],
    ],
    [
      '僕、向いてないんですかね。',
      ['昔の自分の失敗を話す', '先輩でも!? 元気出ました！'],
      ['肩をたたく', 'ありがとうございます。'],
      ['「うん」', '…………（無言）'],
    ],
  ],
  kowaku: [
    [
      '今、企画書の題名で悩んでいて。',
      ['題名を一緒に考える', 'それです！ 中身も書けそうです！'],
      ['横に置いておく', 'ありがとうございます。あとで見ますね。'],
      ['「中身は？」と聞く', '…………（目をそらされた）'],
    ],
    [
      'それ、締切はいつですか？',
      ['余裕のある日を伝える', 'その日までに、必ず。約束します。'],
      ['書いてあります、と言う', '本当だ。小さく書いてありますね。'],
      ['「昨日」と答える', '昨日の自分に、言ってください……。'],
    ],
  ],
  kuroki: [
    [
      '……何の用だ。',
      ['画面が終わるまで黙って待つ', '……わかっているな、君は。'],
      ['要件を一行で言う', '……受け取った。'],
      ['電源コードにつまずく', '……18階が、止まった。'],
    ],
    [
      '……それは、急ぎか。',
      ['急ぎません、と言う', '……では、今やろう。'],
      ['今日中に、と言う', '……努力する。'],
      ['3秒以内に、と言う', '……君の通信を切った。'],
    ],
  ],
  noguchi: [
    [
      '今、機嫌が悪いんだが。',
      ['先に謝っておく', '……私の仕事を取るな。気に入った。'],
      ['そっと置く', 'うむ。見なかったことにする。'],
      ['理由を聞く', '長くなるぞ。……聞いたな？'],
    ],
    [
      'また誰かの尻拭いか？',
      ['お茶も一緒に出す', '……君は出世するよ。'],
      ['うなずく', 'だろうな。貸しなさい。'],
      ['リーダーの件です、と言う', '私の!? 何の!?'],
    ],
  ],
  morishita: [
    [
      '手短にね。会議まで2分。',
      ['30秒で説明する', '完璧。余った90秒は休憩にするわ。'],
      ['2分で説明する', 'ちょうどね。了解。'],
      ['世間話から入る', '時間切れ。苦情として処理するわ。'],
    ],
    [
      'それ、私の仕事だっけ？',
      ['「リーダーの一押しで決まります」', '……上手ね。はい、押したわ。'],
      ['「お願いします」', 'まあ、いいけど。'],
      ['「違いますけど」', '違うなら持ってこないで。'],
    ],
  ],
};
/** 届け先での受け答え */
export const deliver = (job: Job) =>
  function* (c: Ctx): Talk {
    const who = nameOf(job.to!),
      set = HAND[job.to!],
      [line, ...o] = set[today(c, set.length, 60 + c.life.slot)];
    const opts = shuffle(o.map(([t, a], i) => ({ t, a, s: 2 - i })));
    yield say(ME, `${who}、${nameOf(job.by)}からです。`);
    const pick = yield fist(line, [...opts.map((q) => q.t), '殴る'], who);
    if (pick === 3) {
      c.after.hit = true;
      return;
    }
    yield say(who, opts[pick].a);
    c.after.score = opts[pick].s;
  };
/** 会議。2回の受け答えの合計で決まる */
export const meeting = (job: Job) =>
  function* (c: Ctx): Talk {
    let sum = 0;
    const boss = nameOf(job.by);
    yield say(boss, `では、「${job.title}」を始める。`);
    for (const r of job.rounds!) {
      const who = r.who ? nameOf(r.who) : boss,
        opts = shuffle(r.c),
        pick = yield fist(r.q, [...opts.map((q) => q.t), '殴る'], who);
      if (pick === opts.length) {
        c.after.hit = true;
        return;
      }
      sum += opts[pick].s;
      yield say(boss, opts[pick].a);
    }
    c.after.score = sum >= 4 ? 2 : sum >= 2 ? 1 : 0;
  };
/** 18時。帰ろうとすると声がかかることがある */
export const overtime = (by: string) =>
  function* (c: Ctx): Talk {
    const who = nameOf(by);
    yield say(who, '18時か。……ところで、帰る前に「ちょっとだけ」いいかな。');
    yield say(CAT, '（小声で）残業は受けないほうがいいにゃ。「ちょっと」で済んだこと、ないにゃ。');
    if ((yield fist('残業を頼まれた。', ['21時まで残業する', '断る'])) === 0) {
      c.after.take = true;
      return;
    }
    // 断れば、必ず力ずくで止めに来る
    yield say(ME, '断る。');
    yield say(who, OVERTIME[today(c, OVERTIME.length, 43)]);
    c.after.hit = true;
  };
const OVERTIME = [
  'みんな残っているんだ。……力ずくでも、座ってもらうよ。',
  '5分で終わると言っているだろう！ 帰すものか！',
  '君の代わりはいない。だから、ここは通さない。',
  '断る、だと？ いい度胸だ。体で覚えてもらおう。',
];
/** 下げられた評価に、納得がいかない */
export const protest = (by: string) =>
  function* (c: Ctx): Talk {
    yield say(ME, 'その評価、気に入らない。');
    yield say(nameOf(by), GRUDGE[today(c, GRUDGE.length, 47)]);
    c.after.hit = true;
  };
const GRUDGE = [
  '評価を決めるのは私だ。文句があるなら、かかってきなさい。',
  'ほう。では、その拳で証明してもらおうか。',
  '口だけは一人前だな。いいだろう、相手をしてやる。',
];
/** 18階のエレベーター前 */
export function* leaving(c: Ctx): Talk {
  if (
    dateOf(c.life.day).text &&
    (yield ask('どうやって帰る？', ['駅まで歩いて帰る', 'まっすぐ帰宅する（早送り）'])) === 1
  )
    c.after.home = true;
}
/** 朝の社内放送 */
export const MONTHLY: Record<number, string> = {
  4: '社内放送「新年度です。目標は昨年度の二倍です」',
  5: '社内放送「連休？ カレンダーの誤植です」',
  6: '社内放送「湿気で書類が膨らんでいます」',
  7: '社内放送「冷房は28度。体感で補ってください」',
  8: '社内放送「夏休みの申請は、秋に受け付けます」',
  9: '社内放送「半期が終わります。反省会は三日間です」',
  10: '社内放送「衣替えです。ネクタイを一段暗く」',
  11: '社内放送「年末調整の時期です。心も調整を」',
  12: '社内放送「忘年会は会議室で行います。議題あり」',
  1: '社内放送「あけまして、締切です」',
  2: '社内放送「予算が余りました。使い切ってください」',
  3: '社内放送「年度末です。三月は四十日まであります」',
};
