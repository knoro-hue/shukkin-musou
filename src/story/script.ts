import { STORES, type StoreId } from '../config/items';
import { EXEC, MEET } from '../config/office';
import { GYM_AT, MY_SEAT } from '../config/stages';
import { JOKER } from '../config/rivals';
import { REWARD } from '../config/battle';
import { PARTY, type PartyId } from '../config/street';
import { WORLD } from '../config/world';
import { sagaNow } from './saga';
import type { Job } from '../life/jobs';
import { dateOf, dunning, roll, weekOf, yen } from '../life/life';
import { bossModel, enemyModel } from '../render/models';
import { LOOKS } from './cast';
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

/** 初日の駅前 */
export function* opening(c: Ctx): Talk {
  yield say(ME, `${WORLD.station}、${WORLD.exit}。今日から新しい年度だ。`);
  yield say(ME, `会社は${WORLD.building}の18階。中央通りを渡って、歩いてすぐ。`);
  yield say(ME, '来年の3月31日まで、週の頭に働いて、週末は休む。気に入らないことがあれば……その時だ。');
  if ((yield ask('始業は9時。どうする？', ['このまま出勤する', '体を動かしておく（操作の練習）'])) === 1)
    c.after.practice = true;
}

/** 日によって入れ替わる、通り道の困った人 */
const JERKS = ['tout', 'phone', 'bump', 'loud', 'cutin'],
  JERK_N = 3;
export const jerksOf = (seed: number, day: number, evening: boolean) =>
  JERKS.map((id, i) => ({ id, r: roll(seed, day, 100 + i + (evening ? 50 : 0)) }))
    .sort((a, b) => a.r - b.r)
    .slice(0, JERK_N)
    .map((q) => q.id);
function* jerk(c: Ctx, name: string, hello: string, opts: [string, string][], punch: string): Talk {
  yield say(name, hello);
  const a = yield fist('どうする？', [...opts.map(([t]) => t), punch]);
  if (a === opts.length) c.after.hit = true;
  else yield say(name, opts[a][1]);
}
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
const jerkNpc = (
  id: string,
  name: string,
  x: number,
  z: number,
  dir: number,
  model: NpcDef['model'],
  hello: string,
  opts: [string, string][],
  punch: string,
  pose?: string,
): NpcDef => ({
  id,
  stage: 'akiba',
  name,
  x,
  z,
  dir,
  pose,
  model,
  foe: 'jerk',
  when: (l, e) => jerksOf(l.seed, l.day, e).includes(id),
  talk: (c) => jerk(c, name, hello, opts, punch),
});

/** 集団が今いる場所の番号。いなければ -1。2組は同じ場所に重ならない */
export function partyAt(id: PartyId, seed: number, day: number, evening: boolean) {
  const at = 200 + (evening ? 10 : 0),
    n = PARTY.spots.length;
  if (roll(seed, day, at + (id === 'tour' ? 1 : 2)) >= PARTY.chance[id]) return -1;
  const tour = Math.floor(roll(seed, day, at + 3) * n);
  return id === 'tour' ? tour : (tour + 1 + Math.floor(roll(seed, day, at + 4) * (n - 1))) % n;
}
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
/** 道いっぱいに広がる集団。どちらも、話して道をあけてもらうことも、実力でどかすこともできる */
function* tourTalk(c: Ctx, n: string): Talk {
  yield say(n, '（英語で）ここが秋葉原か！ みんな横に並んで、もう一枚撮ろう！');
  const a = yield fist(
    '道がふさがっている。どうする？',
    ['シャッターを押してあげる', '通してください', '実力でどかす'],
    n,
  );
  if (a === 2) c.after.hit = true;
  else if (a === 0) {
    yield say(n, '（英語で）ありがとう、最高の一枚だ！ これ、国のお菓子。朝ごはんにどうぞ。');
    c.heal(25);
    c.spirit(15);
    c.after.clear = true;
  } else yield say(n, '（笑顔で手を振っている。撮影は、まだ続くようだ）');
}
function* packTalk(c: Ctx, n: string): Talk {
  yield say(n, 'でさー、昨日のあれ見た？ （四人で横一列。道が埋まっている）');
  const a = yield fist(
    '道がふさがっている。どうする？',
    ['会社員の圧で、咳払いする', '通してください', '実力でどかす'],
    n,
  );
  if (a === 2) c.after.hit = true;
  else if (a === 0) {
    yield say(n, 'うわ、目がこわ……。す、すみません、どきます。');
    c.after.clear = true;
  } else yield say(n, 'え、別に広がってなくね？');
}
const partyNpcs = (id: PartyId): NpcDef[] =>
  PARTY.spots.flatMap(([x, z, turn], s) =>
    PARTY.row.map(([side, fore], i): NpcDef => {
      const [name, model, pose] = (id === 'tour' ? TOUR : PACK)[i],
        c = Math.cos(turn),
        k = Math.sin(turn);
      return {
        id: `${id}${s}${i}`,
        stage: 'akiba',
        name,
        x: x + side * c + fore * k,
        z: z + fore * c - side * k,
        // 隣の仲間の方へ、少し向き合う
        dir: turn - Math.sign(side) * 0.7,
        pose,
        model,
        foe: id === 'tour' ? 'tourist' : 'pack',
        party: id,
        when: (l, e) => partyAt(id, l.seed, l.day, e) === s,
        talk: (q) => (id === 'tour' ? tourTalk : packTalk)(q, name),
      };
    }),
  );

export const COLLECTOR = 'collector';
/** ジョーカーがいる夜か。4週に一度は必ず */
export const jokerOut = (seed: number, day: number, evening: boolean) =>
  evening && (weekOf(day) % 4 === 0 || roll(seed, day, 77) < JOKER.chance);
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
  sagaNpc('mido', '専務 御堂', 'office', 0, -21, 0, LOOKS.mido, 'fold'),
  sagaNpc('hiruma', '社長 蛭間', 'akiba', -66, -83, -P / 2, LOOKS.hiruma, 'fold'),
  sagaNpc('hiruma2', '社長 蛭間', 'akiba', -66, -83, -P / 2, LOOKS.hiruma),
  sagaNpc('shiraishi', '税務調査官 白石', 'akiba', -148.5, -113.4, P, LOOKS.shiraishi),
  // --- 借金があると待ち伏せている ---
  {
    id: COLLECTOR,
    stage: 'akiba',
    name: '取り立て屋 鬼塚',
    x: -5,
    z: -13,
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
  {
    id: JOKER.id,
    stage: 'akiba',
    name: JOKER.name,
    x: -131.5,
    z: -113.5,
    dir: -P * 0.7,
    pose: 'fold',
    model: LOOKS.joker,
    foe: 'joker',
    when: (l, e) => jokerOut(l.seed, l.day, e),
    *talk(c) {
      const n = JOKER.name,
        w = c.life.jokers ?? 0;
      yield say(
        n,
        w
          ? `また会ったね。${w}敗では、まだ足りないらしい。`
          : 'こんばんは。社内の誰よりも強い人間が、なぜ外にいると思う？',
      );
      if (
        (yield ask(`勝てば賞金${yen(REWARD.joker.yen[0])}。勝負するかい？`, ['勝負する', '今日はやめておく'], n)) === 0
      )
        c.after.hit = true;
      else yield say(n, '賢明だ。4週に一度は、必ずここにいるよ。');
    },
  },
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
    x: -13.8,
    z: -48,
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
    x: -97.4,
    z: -80.6,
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
  jerkNpc(
    'tout',
    '強引な客引き',
    -3.4,
    -25,
    0,
    () => enemyModel('tout'),
    'お兄さんお兄さん！ 朝から一杯どう？ 逃がさないよ〜。',
    [
      ['仕事なので', 'マジメだねぇ。帰りも待ってるよ！'],
      ['条例違反ですよ', 'うっ……今日は、風が強いな……。'],
    ],
    '殴って黙らせる',
  ),
  jerkNpc(
    'phone',
    '歩きスマホの男',
    -8.4,
    -66,
    P * 0.2,
    () => enemyModel('phone'),
    '……（ドン）あ？ 今いいとこなんだけど。',
    [
      ['すみません', '……（見てもいない）'],
      ['前を見てください', '見てるよ。画面を。'],
    ],
    '前を見せてやる',
    'phone',
  ),
  jerkNpc(
    'bump',
    'ぶつかってくる男',
    -44,
    -82.6,
    P / 2,
    LOOKS.uncle,
    'チッ。どこ見て歩いてんだ。（わざとぶつかってきた）',
    [
      ['無視する', '腰抜けめ。'],
      ['今、わざとですよね', '……さあ？ 道が狭いんでね。'],
    ],
    'ぶつかり返す',
  ),
  jerkNpc(
    'loud',
    '大声で電話する男',
    -88,
    -84.4,
    -P * 0.3,
    LOOKS.oda,
    'だから！ その件は！ 極秘だって！ 言ってるだろう！！',
    [
      ['静かに通り過ぎる', '極秘だからな！！ 誰にも言うなよ！！'],
      ['全部聞こえてます', '聞くな！！ 極秘だ！！'],
    ],
    '電話ごと黙らせる',
    'call',
  ),
  jerkNpc(
    'cutin',
    '割り込みの若者',
    -133.4,
    -98.6,
    P * 0.1,
    LOOKS.student,
    '信号待ちの列？ 知らない。先、行くね。',
    [
      ['譲る', 'どーも。ちょろいね。'],
      ['並んでください', '並ぶとか、昭和？'],
    ],
    '列の最後尾まで飛ばす',
  ),
  // --- 店 ---
  clerk('drug', '薬局 早川', LOOKS.clerkA, [
    'いらっしゃいませ。二日酔いですか、喧嘩ですか。',
    '無理は禁物ですよ。……と、毎朝言っています。',
  ]),
  clerk('burger', '店員 丸山', LOOKS.clerkB, [
    'ご一緒に、有休はいかがですか？',
    '定時までに食べきれるサイズ、ございます。',
  ]),
  clerk('cafe', '店主 織部', LOOKS.clerkC, [
    '急ぎの人ほど、座っていくものですよ。',
    '今日の豆は深煎りです。あなたの目の下と同じ色。',
  ]),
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
    x: -167.6,
    z: -116.4,
    dir: -P / 2,
    model: LOOKS.guard,
    foe: 'chief',
    *talk(c) {
      yield say('警備 岩本', c.evening ? '定時退社、確認。よい夜を。' : '社員証、よし。……拳の傷も、よし。通れ。');
    },
  },
  // --- 18階 ---
  {
    id: 'sakura',
    stage: 'office',
    name: '佐倉',
    x: -5.25,
    z: -10,
    dir: -P / 2,
    pose: 'sitWork',
    model: LOOKS.sakura,
    foe: 'mate',
    talk: chat('佐倉', 3, [
      'おはようございます。長田さんの会議は、結論を先に言うと早く終わりますよ。',
      '断るなら、早いほうが傷は浅いです。経験上。',
      '昨日の議事録、まだ昨日が終わっていません。',
      '席、代わりましょうか？ ……冗談です。',
    ]),
  },
  {
    id: 'kuroki',
    stage: 'office',
    name: '黒木',
    x: -5.25,
    z: -13.5,
    dir: -P / 2,
    pose: 'sitWork',
    model: LOOKS.kuroki,
    foe: 'mate',
    talk: chat('黒木', 4, [
      '……サーバーは生きている。私は、どうだろう。',
      '……尾崎さんは、数字の根拠だけは聞いてくれる。',
      '……西村さんの声で、監視装置が鳴った。',
      '……殴ると、評価が下がる。たまに、上がる。',
    ]),
  },
  {
    id: 'noguchi',
    stage: 'office',
    name: '飯干係長',
    x: -5.25,
    z: -17,
    dir: -P / 2,
    pose: 'sitWork',
    model: LOOKS.noguchi,
    foe: 'chief',
    talk: chat('飯干係長', 5, [
      '私は何も見ていない。君も見ていない。いいね？',
      '仕事？ 席にいれば、向こうからやって来るよ。',
      '係長とは、謝る係の長のことだ。',
    ]),
  },
  {
    id: 'tamura',
    stage: 'office',
    name: '営業 田村',
    x: 5.25,
    z: -6.5,
    dir: P / 2,
    pose: 'sitWork',
    model: LOOKS.tamura,
    foe: 'mate',
    talk: chat('営業 田村', 6, [
      '領収書って、なくすために存在するんですかね。',
      '集中ゲージは、やる気があると緑が広がるんですよ。',
      '通勤中に暴れてきた日は、仕事がはかどるらしいです。',
    ]),
  },
  {
    id: 'ichinose',
    stage: 'office',
    name: '新人 一ノ瀬',
    x: 5.25,
    z: -10,
    dir: P / 2,
    pose: 'sitWork',
    model: LOOKS.ichinose,
    foe: 'mate',
    talk: chat('新人 一ノ瀬', 7, [
      '先輩、定時って都市伝説ですか？',
      '先輩みたいに断れる大人になりたいです。',
      '昨日、寝言で「承知しました」と言ってたそうです。',
    ]),
  },
  {
    id: 'kawabe',
    stage: 'office',
    name: '木村課長',
    x: 5.25,
    z: -13.5,
    dir: P / 2,
    pose: 'sitWork',
    model: LOOKS.kawabe,
    foe: 'chief',
    talk: chat('木村課長', 8, [
      '胃薬を切らしてね。君、持ってない？',
      '頼み事は、まとめて席に持っていくよ。',
      '評価？ 気分だよ。いや、総合的な判断だよ。',
    ]),
  },
  {
    id: 'morishita',
    stage: 'office',
    name: '松浦主任',
    x: 5.25,
    z: -17,
    dir: P / 2,
    pose: 'sitWork',
    model: LOOKS.morishita,
    foe: 'chief',
    talk: chat('松浦主任', 9, [
      '締切は昨日よ。何の、とは言ってないけど。',
      '相手の性格に合わせた一言が、お使いのコツよ。',
      '給料は毎週その週の分が出るわ。勉強に使うか、武器に使うかよ。',
    ]),
  },
  {
    id: 'president',
    stage: 'office',
    name: '社長 永井',
    x: 14.5,
    z: -36.75,
    dir: 0,
    pose: 'sit',
    model: LOOKS.president,
    foe: 'chief',
    talk: chat('社長 永井', 13, [
      'うむ。……で、君は誰だったかな。',
      '最上階？ あそこは、私もまだ入れてもらえない。',
      '「早く帰れ」と額に入れたら、誰も帰らなくなってね。',
      'うちは150人いるそうだ。私が顔を知っているのは3人だ。',
    ]),
  },
  {
    id: 'M',
    stage: 'office',
    name: '幹部 長田',
    x: EXEC.x.M,
    z: EXEC.z - EXEC.back,
    dir: 0,
    pose: 'sitWork',
    boss: 'M',
    model: () => bossModel('M', false),
    foe: 'chief',
    talk: chat('幹部 長田', 10, [
      '今、立ち話をしたね。これは会議だ。議事録を頼む。',
      '会議室は空いているかね。いや、常に私が使っている。',
    ]),
  },
  {
    id: 'C',
    stage: 'office',
    name: '幹部 尾崎',
    x: EXEC.x.C,
    z: EXEC.z - EXEC.back,
    dir: 0,
    pose: 'sitWork',
    boss: 'C',
    model: () => bossModel('C', false),
    foe: 'chief',
    talk: chat('幹部 尾崎', 11, [
      'その靴、床を減らしています。静かに歩きなさい。',
      '私に話しかけると、時給から引きます。',
    ]),
  },
  {
    id: 'G',
    stage: 'office',
    name: '幹部 西村',
    x: EXEC.x.G,
    z: EXEC.z - EXEC.back,
    dir: 0,
    pose: 'sitWork',
    boss: 'G',
    model: () => bossModel('G', false),
    foe: 'chief',
    talk: chat('幹部 西村', 12, ['声が小さァい！！ もう一度！！', '熱があるだと？ それは情熱だァ！！']),
  },
  // --- 道をふさぐ集団 ---
  ...partyNpcs('tour'),
  ...partyNpcs('pack'),
];
export const nameOf = (id: string) => NPCS.find((n) => n.id === id)!.name;

export const SPOTS: SpotDef[] = [
  ...(['power', 'tough'] as const).map((k): SpotDef => ({
    id: k,
    stage: 'home',
    x: GYM_AT[k].spot[0],
    z: GYM_AT[k].spot[1],
    label: '鍛える',
  })),
  { id: 'bed', stage: 'home', x: 1.95, z: -2.5, label: '寝る' },
  { id: 'shelf', stage: 'home', x: -2.55, z: -3.05, label: '学ぶ' },
  { id: 'sofa', stage: 'home', x: 0.55, z: 0.45, label: 'くつろぐ' },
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
      ['「誰でしたっけ」と聞く', '……社長だ。'],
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
  ichinose: [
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
      ['係長の件です、と言う', '私の!? 何の!?'],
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
      ['「主任の一押しで決まります」', '……上手ね。はい、押したわ。'],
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
    const who = nameOf(by),
      KO = '殴り倒して定時で帰る';
    yield say(who, '18時か。……ところで、帰る前に「ちょっとだけ」いいかな。');
    let a = yield fist('残業を頼まれた。', ['21時まで残業する', '定時なので帰る', KO]);
    // 断っても食い下がられる日がある
    if (a === 1 && today(c, 2, 42)) {
      yield say(who, OVERTIME[today(c, OVERTIME.length, 43)]);
      a = yield fist('食い下がられた。', ['仕方ない、残業する', 'それでも帰る', KO]);
    }
    if (a === 0) c.after.take = true;
    else if (a === 1) {
      c.after.take = false;
      yield say(ME, '定時なので。お先に失礼します。');
    } else {
      yield say(ME, '「ちょっとだけ」が、ちょっとで済んだことがありますか。');
      c.after.hit = true;
    }
  };
const OVERTIME = [
  'みんな残っているんだよ。空気を読んでほしいなあ。',
  '5分で終わる。前回は3時間かかったけど、5分だ。',
  '君の代わりはいない。だから帰らないでくれ。',
  '残業は心の栄養だよ。給料には出にくいけど。',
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
