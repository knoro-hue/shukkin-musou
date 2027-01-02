import type { Mood } from '../config/cutkeys';
import { CATS } from '../config/cats';
import { WORLD } from '../config/world';
import type { Life } from '../life/life';
import type { Ctx, Step, Talk } from './types';

/** メインストーリー「押していない判」。出勤した日に、向こうから始まる */
export interface Saga {
  /** 次の場面の番号 */ at: number;
  /** 最後に進んだ日 */ day: number;
  /** 場面の並びの版。並びを変えたら上げて、古い保存を読み替える */ v: number;
}
const VERSION = 3;
/** 古い版の場面の番号が、いまの何番目に当たるか。版1は戦いを足す前の14場面、版2は飯星との戦いを足す前 */
const MOVED: Record<number, number[]> = {
  1: [0, 1, 3, 5, 7, 8, 9, 11, 13, 16, 17, 19, 20, 21, 22],
  2: Array.from({ length: 22 }, (_, i) => i + +(i > 9)),
};
export const freshSaga = (): Saga => ({ at: 0, day: 1, v: VERSION });
export interface SagaStep {
  /** 章の番号（1から） */ ch: number;
  /** 話す相手 */ who: string;
  /** 18階は仕事の合間か定時後、街は帰り道 */ stage: 'office' | 'akiba';
  /** 0 なら前の場面と同じ日に続き、1 なら次の出勤日（翌週）から */ wait: number;
  goal: string;
  /** 手に入る証拠 [名前, 説明] */ clue?: [string, string];
  talk: (c: Ctx) => Talk;
  /** 会話の後に戦い、勝ったときの会話 */ won?: (c: Ctx) => Talk;
}
export const CHAPTERS: [string, string][] = [
  ['押していない判', '3億円が消えた。承認の判は、自分の名前だった。'],
  ['消えた倉庫', '3億円の行き先は、存在しない倉庫。'],
  ['味方の値段', '証拠を奪われた。それでも、隣に立つ人がいる。'],
  ['判を押した手', '本当に判を押したのは、誰か。'],
  ['裏の帳簿', '逃げる蛭間を、帰り道で捕まえる。'],
  ['定時の役員会', '全ての証拠を、御堂の前に並べる。'],
];
const ME = WORLD.hero,
  CAT = CATS.kinako.name,
  MIDO = 'バイスプレジデント 御堂',
  HIRU = '社長 蛭間',
  TAX = '税務調査官 白石',
  SANO = 'オフィサー 佐野',
  HINA = 'オフィサー 日向',
  IIBO = 'リーダー 飯星',
  MURA = 'オフィサー 村瀬',
  KITA = 'リーダー 喜田村',
  MESHI = 'リーダー 飯打',
  NAGA = 'リーダー 長島',
  MAE = 'リーダー 前島',
  MATSU = 'エグゼクティブ・オフィサー 松浦',
  OZA = 'エグゼクティブ・オフィサー 尾崎',
  SAKU = 'エグゼクティブ・オフィサー 佐久間',
  NAGAI = 'プレジデント 永井',
  JOKE = 'ジョーカー 西尾',
  IWA = '警備 岩本',
  MIZU = '受付 水沢';
const say = (who: string, text: string): Step => ({ k: 'say', who, text });
const ask = (text: string, options: string[], who = ME): Step => ({ k: 'ask', who, text, options });
/** 決め台詞。顔の映像と大きな文字で出す */
const shout = (title: string, text: string, mood: Mood = 'firm'): Step => ({ k: 'shout', who: ME, title, text, mood });

/** 御堂の言い分と、突きつける証拠。[言い分, 正しい証拠, 外れ2つ, 返す言葉] */
const TRIAL: [string, string, [string, string], [string, string]][] = [
  [
    '承認印は君のものだ。あの夜、君が自分の席で押した。それが全てだよ。',
    '退館の記録「18時02分」',
    ['二重の請求書', 'コインロッカーの鍵'],
    ['その夜、私は家にいました', '判が押されたのは23時47分。私は毎日、定時で帰ります'],
  ],
  [
    'ほう。だが相手は立派な会社だ。倉庫を建てる金を払って、何が悪い？',
    'コインロッカーの鍵',
    ['退館の記録「18時02分」', '佐野さんの証言'],
    ['倉庫は、ここにあります', '3億円の倉庫の正体は、駅前のコインロッカー、2つ分だ！'],
  ],
  [
    '……私は騙された側だ。判を押したのは、部下の誰かだろう。',
    '御堂の端末の記録',
    ['二重の請求書', 'コインロッカーの鍵'],
    ['押させたのは、あなただ', '承認に使われたのは御堂の部屋の端末。そして証言も、ここにある！'],
  ],
  [
    '証拠など、紙切れだ！ 金の行き先は、誰にも分からん！',
    '本物の裏帳簿',
    ['退館の記録「18時02分」', '3億円の承認書'],
    ['全部、書いてあります', '隠した売上12億、あなたの取り分3億。1円残らず、この帳簿に！'],
  ],
];

export const SAGA: SagaStep[] = [
  // --- 第一章 ---
  {
    ch: 1,
    who: 'mido',
    stage: 'office',
    wait: 1,
    goal: '御堂に呼ばれている',
    clue: ['3億円の承認書', '見覚えのない書類に、自分の判が押してある'],
    *talk() {
      yield say(MIDO, '来たか。……ドロン倉庫が倒産した。先月、前払いした3億円と一緒にな。');
      yield say(ME, '3億……。それが、自分と何の関係が？');
      yield say(MIDO, 'その支払いを承認したのが、君だ。ほら、判もある。');
      yield say(
        ME,
        '（……見たことのない書類だ。だが、この判は確かに私のもの。潜入が割れたか？ ……いや、罪をかぶせる相手を探していただけだ）',
      );
      yield say(CAT, '（小声で）こいつは信用ならないにゃ。目が、泳いでるにゃ。');
      yield say(ME, '押した覚えがありません。調べさせてください。');
      yield say(MIDO, '年度末までに3億円を取り戻せ。できなければ懲戒解雇。もちろん、全額弁償してもらう。');
      const a = yield ask('全員が、こちらを見ている。', [
        'その判は、押していません',
        '……申し訳ありません',
        '3億って、分割できます？',
      ]);
      if (a === 1) {
        yield say(MIDO, 'よろしい。では、この「責任を認める書」にも判を押したまえ。');
        yield say(ME, '（……違う。ここで頭を下げたら、本当に自分がやったことになる）');
      } else if (a === 2) yield say(MIDO, '月給から引けば、100年だな。長生きしたまえ。');
      yield shout('下げる頭は、ありません', '押していない判のために謝るほど、暇じゃないんです', 'calm');
      yield say(MIDO, '……面白い。では探してみるといい。君の味方が、この会社に一人でもいるのならな。');
    },
  },
  {
    ch: 1,
    who: 'sakura',
    stage: 'office',
    wait: 0,
    goal: '佐野に、承認書のことを聞く',
    clue: ['承認の時刻「23時47分」', '判が押されたのは、先月10日の深夜だった'],
    *talk() {
      yield say(ME, '佐野さん。3億円の承認書のことで、聞きたいことがあるんです。');
      yield say(SANO, '……承認書、ですか。控えなら、あります。……これです。');
      yield say(ME, '承認の時刻……先月10日の、23時47分？');
      yield say(SANO, '深夜です。……あの、私、これ以上は。御堂さんに、誰とも話すなと。');
      yield say(ME, '（手が震えている。何かを知っている顔だ。……今は、聞かないでおこう）');
      yield say(CAT, 'この人は、うそつきのにおいはしないにゃ。こわがってるだけだにゃ。');
      yield say(ME, 'ありがとう。23時47分。それだけで十分です。');
      yield say(SANO, '……どうして、怒らないんですか。');
      yield say(ME, '怒る相手は、ほかにいる気がするので。');
      yield say(SANO, '……気をつけて。その控えのこと、喜田村さんも探していました。');
    },
  },
  {
    ch: 1,
    who: 'kawabe',
    stage: 'office',
    wait: 0,
    goal: '喜田村が、承認書の控えを取り上げに来た',
    clue: ['喜田村の承認記録', '3億円の申請だけ、審査が3分で終わっている'],
    *talk(c) {
      yield say(KITA, '君。その紙を、こちらへ渡しなさい。正式な手続きが、まだだからね。');
      yield say(ME, '控えを見るのに、手続きが要るんですか。');
      yield say(KITA, '要るとも。申請書を書いて、私が判を押す。……早ければ、千年後かな。');
      yield say(ME, 'この3億円は、ひと晩で通っていますよ。あなたの判で。');
      yield say(KITA, '………………。');
      yield say(CAT, '図星だにゃ。汗のにおいがするにゃ。');
      yield say(KITA, '……御堂さんに言われたのだ。「考えるな、押せ」と。私の判は、そういう判だ！');
      yield say(ME, '考えずに押すなら、判だけ置いておけばいい。あなたが座っている意味がない。');
      yield say(KITA, '黙れ。その口ごと、差し戻しだ！');
      yield ask('喜田村が、人の背丈ほどの判子を担いだ。', ['受けて立つ']);
      c.after.hit = true;
    },
    *won() {
      yield say(KITA, 'ぐ……。私の、判が……割れた……。');
      yield say(ME, '割れてよかったんです。次は、読んでから押してください。');
      yield say(KITA, '……あの申請の審査は、3分だった。私は、金額すら見ていない。記録を、持っていけ。');
      yield say(ME, '喜田村さん。');
      yield say(KITA, '早く行け。……今のは、承認だ。生まれて初めての、即決だよ。');
    },
  },
  {
    ch: 1,
    who: 'guard',
    stage: 'akiba',
    wait: 0,
    goal: '帰りに3階で、警備の岩本に会う',
    clue: ['退館の記録「18時02分」', '判が押された夜、自分はとっくに帰っていた'],
    *talk() {
      yield say(ME, '岩本さん。先月10日の、退館の記録を見せてください。');
      yield say(IWA, '規則では見せられん。');
      yield say(ME, '自分の記録だけでいいんです。人生が、かかっています。');
      yield say(IWA, '……見なくても分かる。18時02分だ。');
      yield say(ME, 'どうして、覚えているんですか。');
      yield say(IWA, '君は毎日、定時の2分後にここを通る。私はそれで、時計を合わせている。');
      yield shout('定時退社、万歳', '23時47分に、自分がここにいるはずがない', 'soft');
      yield say(IWA, '写しだ。……私は何も渡していない。いいな？ それと、明日も2分後に通れ。');
      yield say(ME, 'もちろんです。遅れたことは、ありません。');
    },
  },
  {
    ch: 1,
    who: 'M',
    stage: 'office',
    wait: 1,
    goal: '松浦に、終わらない会議へ呼び出された',
    clue: ['松浦の議事録', '先月10日の夜、御堂は会議を抜けて23時半に自室へ戻った'],
    *talk(c) {
      yield say(MATSU, '座りたまえ。君の処分を決める会議……の、日程を決める会議を始める。');
      yield say(ME, '結論から、お願いします。');
      yield say(MATSU, '結論？ 出したら、会議が終わってしまうではないか。');
      yield say(ME, '先月10日の夜も、会議をしていましたね。御堂さんも、そこにいた。');
      yield say(MATSU, '……ああ。だが御堂君は、23時半に抜けた。「判を1つ、押してくる」と言ってな。');
      yield say(CAT, '大当たりだにゃ！');
      yield say(ME, 'それ、議事録に残っていますか。');
      yield say(MATSU, '残っているとも。だが渡さん。渡せば、この件は「解決」してしまう。私の会議が、死ぬ。');
      yield say(ME, '……定時までに終わらせます。力ずくでも。');
      yield say(MATSU, 'よかろう。永遠の議題に、沈むがいい！');
      c.after.hit = true;
    },
    *won() {
      yield say(MATSU, '……会議が……終わった……。何年ぶりだろう。外が、明るい。');
      yield say(ME, 'みんな、早く帰りたかっただけなんですよ。');
      yield say(MATSU, '……議事録だ。持っていけ。次の議題は、御堂君の件にしよう。今度は、結論を出す。');
    },
  },
  // --- 第二章 ---
  {
    ch: 2,
    who: 'mint',
    stage: 'akiba',
    wait: 1,
    goal: '帰り道で、ドロン倉庫の住所を確かめる',
    clue: ['コインロッカーの鍵', 'ドロン倉庫の住所にあったのは、ロッカー2つだけ'],
    *talk() {
      yield say(ME, 'この住所を探しているんです。「ドロン倉庫」という、大きな倉庫のはずで。');
      yield say('ミント', '倉庫……？ その番地なら、うちのお店の裏ですけど。');
      yield say(ME, '裏に、大きな建物がありますか？');
      yield say('ミント', 'コインロッカーしか、ありませんよ？');
      yield say(ME, '…………3億円の、倉庫。');
      yield say(CAT, 'オレの寝床より、せまいにゃ。');
      yield say('ミント', '24番と25番です。借りた人、もう来ないみたいで。忘れ物の鍵、預かってます。');
      yield say(ME, '（会社ごと、作り話だ。それを御堂が知らないはずがない）');
      yield say('ミント', 'ご主人さま、いま、すごくいい顔してます。怖いほうの、いい顔。');
      yield say(ME, '……鍵、お借りします。必ず返しに来ます。');
    },
  },
  {
    ch: 2,
    who: 'noguchi',
    stage: 'office',
    wait: 1,
    goal: '倉庫を「確認済み」にした飯打に、話を聞く',
    clue: ['倉庫の確認書', '「現地を見た」とある署名は、飯打のもの。見に行ってはいない'],
    *talk(c) {
      yield say(ME, '飯打さん。ドロン倉庫を「現地で確認した」と書いたのは、あなたですね。');
      yield say(MESHI, 'ああ、あれ？ 部下に任せた。その部下は、外注に任せた。外注は……誰だったかな。');
      yield say(ME, 'つまり、誰も見ていない。');
      yield say(MESHI, '見ていないものは、存在しない。責任も、だ。いい言葉だろう？');
      yield say(ME, '見に行きましたよ。コインロッカーが、2つでした。');
      yield say(MESHI, '……。そうか。なら君が確認者だ。署名は、君の名前に書き換えておく。');
      yield say(CAT, 'こいつ、息をするように押し付けてくるにゃ！');
      yield say(ME, 'お断りします。その責任は、あなたのです。');
      yield say(MESHI, '困るな。受け取り手のいない責任は……斬って捨てるしかない。');
      c.after.hit = true;
    },
    *won() {
      yield say(MESHI, 'ま、待て……。今の負けは、部下が……。');
      yield say(ME, 'ここには、あなたと私しかいません。');
      yield say(MESHI, '……そうか。これが、自分の責任というやつか。重いな。……案外、悪くない。');
      yield say(MESHI, '確認書の本物だ。命じたのは御堂さん。証言が要るなら、今度は自分で行くよ。');
      yield say(ME, 'ありがとうございます。「任せた」とは、言いませんから。');
    },
  },
  {
    ch: 2,
    who: 'C',
    stage: 'office',
    wait: 1,
    goal: '経費の鬼、尾崎に請求書を見てもらう',
    clue: ['二重の請求書', '同じ番号の請求書が2枚。金額だけが違う'],
    *talk(c) {
      yield say(OZA, '私の時間は1分あたり83円です。手短に。');
      yield say(ME, 'ドロン倉庫の請求書を、見てほしいんです。');
      yield say(OZA, '………………。');
      yield say(OZA, '同じ番号の請求書が、2枚。片方は3千万、片方は3億。差額は、どこへ消えたのです？');
      const a = yield ask('尾崎の目が光った。', ['御堂さんの懐だと思います', '一緒に取り返しませんか'], OZA);
      yield say(
        OZA,
        a
          ? '……誘い方は60点。ですが、行き先の分からない1円ほど、嫌いなものはありません。'
          : '証拠のない発言は減点です。……ですが、減点は後にしましょう。',
      );
      yield say(ME, 'では、その写しを預けてもらえますか。');
      yield say(OZA, '条件があります。弱い者に証拠を渡しても、奪われて終わる。それは、無駄な支出です。');
      yield say(ME, '……強さを、見せろと。');
      yield say(OZA, '貴方の価値を査定します。全額否認されたくなければ、抗いなさい。');
      c.after.hit = true;
    },
    *won() {
      yield say(OZA, '……査定、完了。貴方は、黒字です。');
      yield say(ME, '褒められたんでしょうか。');
      yield say(OZA, '私が人を褒めるのは、入社以来、初めてです。この写し、持っていきなさい。コピー代は私が払います。');
      yield say(ME, '（尾崎さんが、コピー代を……！？）');
      yield say(OZA, '私はケチです。だからこそ、盗む者は許さない。必ず、取り返しなさい。');
    },
  },
  {
    ch: 2,
    who: 'hiruma',
    stage: 'akiba',
    wait: 0,
    goal: '帰り道に、怪しい男が立っている',
    clue: ['破れた帳簿の表紙', '「裏」とだけ書いてある。中身は蛭間が持ち去った'],
    *talk(c) {
      yield say(HIRU, 'よう。うちの倉庫を、かぎ回ってる社員ってのは、あんたかい。');
      yield say(ME, 'ドロン倉庫の、蛭間社長。……倒産したわりに、いい靴ですね。');
      yield say(HIRU, '税金ってのはな、払うやつが損をするんだ。会社を畳めば、借りも税も、ドロンよ。');
      yield say(ME, '払っている側から見ると、ただの泥棒ですよ。');
      yield say(HIRU, '御堂さんからの伝言だ。「これ以上働くな」。……おい、お前ら！');
      yield say(CAT, 'やる気だにゃ。まとめて、ぶっ飛ばしちゃえ！');
      yield ask('囲まれた。', ['殴り倒して、話を聞く']);
      c.after.hit = true;
    },
    *won() {
      yield say(HIRU, 'ぐっ……！ なんで平社員が、こんなに強いんだ……！');
      yield say(ME, '毎日、通勤しているので。');
      yield say(HIRU, 'お、覚えてろ！（懐から何かが落ちた。帳簿の……表紙だけ？）');
      yield say(ME, '「裏」。……中身があるはずだ。税金をごまかした、本当の数字が。');
    },
  },
  // --- 第三章 ---
  {
    ch: 3,
    who: 'hinata',
    stage: 'office',
    wait: 1,
    goal: '後輩の日向が、青い顔で待っている',
    *talk() {
      yield say(HINA, '先輩、大変です！ 先輩の引き出しが、空っぽです！');
      yield say(ME, '……証拠が、全部ない。');
      yield say(HINA, '夜中に、御堂さんが来たって。それと、掲示板に……先輩を、地下の資料室へ異動させるって。');
      yield say(ME, '（退館記録も、請求書も。振り出しどころか、もっと後ろだ）');
      yield say(CAT, '……御堂のにおいなら、覚えてるにゃ。オレに、まかせるにゃ。');
      const a = yield ask('言葉が出てこない。', ['……もう、終わりかもしれない', 'まだ、終わっていない']);
      if (a === 0) {
        yield say(HINA, '先輩。僕、先輩が断るところを、毎日見てました。');
        yield say(HINA, '「お断りします」って言える人が、いちばんかっこいいって、思ってたんです。');
      } else yield say(HINA, 'ですよね！ 先輩が謝って終わるところ、想像できませんもん！');
      yield say(ME, '（……潜り込んだだけの人間を、見ていてくれたのか）');
      yield say(HINA, 'だから……今度も、断ってください。負けるのを。');
      yield shout('負けるのは、お断りします', '断ることだけは、誰にも負けたことがない', 'brave');
      yield say(HINA, '……あ。まずいです。飯星さんが、こっちを見て笑ってます。');
    },
  },
  {
    ch: 3,
    who: 'iiboshi',
    stage: 'office',
    wait: 0,
    goal: '嫌な上司の飯星が、薄笑いで手招きしている',
    clue: ['飯星の密告メモ', '「引き出しの二段目」。証拠の隠し場所を、御堂に売っていた'],
    *talk(c) {
      yield say(IIBO, 'やあ。地下の資料室、行くんだって？ よかったねえ。静かで、君にぴったりだ。');
      yield say(ME, '……飯星さん。引き出しのことを、御堂さんに教えたのは、あなたですか。');
      yield say(IIBO, '人聞きが悪いなあ。君のためを思って、預けてあげたんだよ。危ない物を持っていたら、心配だろう？');
      yield say(CAT, '笑ってるのに、目が全然笑ってないにゃ。いちばん嫌な顔だにゃ。');
      yield say(
        IIBO,
        'それとね。君が集めた証拠、「私が見つけた不正」として報告しておいたよ。手柄は、輝ける人が持つべきだから。',
      );
      yield say(ME, '日向の企画書も、そうやって自分の名前にしましたね。');
      yield say(IIBO, '部下の手柄は、上司のもの。上司の失敗は、部下のもの。……会社って、そういうものだろう？');
      yield say(ME, 'いいえ。ただの、泥棒です。');
      yield say(IIBO, '……ふうん。最後まで、かわいげがないね。評価を、下げておくよ。君の、命の評価を。');
      c.after.hit = true;
    },
    *won() {
      yield say(IIBO, 'う、うそだ……。私が、部下なんかに……。これは、誰かの失敗だ。そうだ、日向君の……。');
      yield say(ME, 'あなたが、負けたんです。その失敗だけは、誰にも渡せません。');
      yield say(IIBO, '………………。');
      yield say(HINA, '（遠くから）飯星さん！ あの企画書、僕の名前に戻しておきましたから！');
      yield say(IIBO, '……ちっ。このメモを持っていけ。御堂さんは、証拠をまだ処分しきれていない。……外に、捨てたはずだ。');
      yield say(ME, '初めて、役に立つことを教えてくれましたね。');
    },
  },
  {
    ch: 3,
    who: 'reception',
    stage: 'akiba',
    wait: 0,
    goal: '帰りに1階の受付へ。猫のことで呼ばれた',
    clue: ['猫が掘り出した記録', '破棄されたはずの写しと、鍵のかかった記録媒体'],
    *talk() {
      yield say(MIZU, 'あの、お連れの猫さんが……1階の植え込みを、ずっと掘っているんです。');
      yield say(ME, 'す、すみません！ こら、何を……。');
      yield say(ME, '……これ、引き出しから消えた証拠の写しだ。それに、小さな記録媒体。');
      yield say(MIZU, 'ゆうべ遅く、御堂さんがそこに何かを捨てていました。鈴の音がして、慌てて逃げて。');
      yield say(ME, '（見ていたのか。……ひと晩中、ここで見張っていたのか）');
      yield say(ME, '……帰ったら、特上まぐろだ。財布は痛むけど。');
      yield say(CAT, '約束だにゃ。2切れだにゃ。');
      yield shout('猫の手、借りました', '猫の手も借りたい、とはよく言ったものだ', 'soft');
      yield say(MIZU, 'ふふ。……植え込みは、私が直しておきますね。');
    },
  },
  {
    ch: 3,
    who: 'nagashima',
    stage: 'office',
    wait: 1,
    goal: '長島が、村瀬の席の前で待ち構えている',
    *talk(c) {
      yield say(NAGA, 'やあ。村瀬君のところへ行くのかね。その前に、少し、いいかね。');
      yield say(ME, '急いでいるので。');
      yield say(NAGA, '急ぐ、か。そもそも「急ぐ」という言葉はだね、平安の昔までさかのぼると……。');
      yield say(ME, '……御堂さんに、足止めを頼まれましたね。');
      yield say(NAGA, '話の腰を折るものではないよ。私の話を最後まで聞いた者は、一人もいない。なぜだか分かるかね？');
      yield say(CAT, 'みんな寝ちゃうからだにゃ。ふわあ……。');
      yield say(NAGA, '終わらないからだよ。私の話は、聞いた者の時間を、命を、飲み込む。');
      yield say(ME, '悪いけど、話の長い人の断り方なら、知っています。');
      yield say(NAGA, 'ほう？ では聞かせてもらおう。……断末魔で、な。');
      c.after.hit = true;
    },
    *won() {
      yield say(NAGA, '……参った。……以上だ。');
      yield say(ME, '短いですね。');
      yield say(NAGA, '本当に言いたいことは、いつも短い。長い話は……言えないことがある者の、癖だよ。');
      yield say(NAGA, '御堂君は、この先のことを恐れている。急ぎなさい。村瀬君は、席にいる。');
    },
  },
  {
    ch: 3,
    who: 'kuroki',
    stage: 'office',
    wait: 0,
    goal: '村瀬に、記録媒体を開いてもらう',
    clue: ['御堂の端末の記録', '23時47分の承認は、御堂の部屋の端末から行われていた'],
    *talk() {
      yield say(MURA, '……肉球の跡が付いている。証拠として、強い。');
      yield say(ME, '開けられますか。');
      yield say(MURA, '……もう開いた。合言葉は「mido1ban」だった。');
      yield say(ME, '……自分のことが、好きすぎる。');
      yield say(MURA, '……23時47分。御堂の部屋の端末から、君の名前で承認している。');
      yield say(
        MURA,
        '……それだけじゃない。ドロン倉庫は、毎年12億の売上を隠している。税を払わず、一部を御堂へ戻していた。',
      );
      yield say(ME, '脱税の手伝いをして、分け前をもらう。3億は、その口止め料……。');
      yield say(MURA, '……だが、これは写しだ。本物の帳簿が要る。……それと、押した「手」の証言も。');
      yield say(ME, 'どちらも、必ず見つけます。');
    },
  },
  {
    ch: 3,
    who: 'G',
    stage: 'office',
    wait: 1,
    goal: '佐久間が、異動の話で呼んでいる',
    clue: ['取り消された異動命令', '御堂の独断だったと、佐久間が認めた'],
    *talk(c) {
      yield say(SAKU, '来たかァ！ 地下の資料室へ異動だ！ 御堂さんの命令である！');
      yield say(ME, 'お断りします。身に覚えのないことで、飛ばされるつもりはありません。');
      yield say(SAKU, '声が小さァい！！');
      yield shout('お断りします！', '異動も、残業も、根性論も！', 'brave');
      yield say(SAKU, '……ほう。いい声だ。だが、言葉だけなら誰でも言える！');
      yield say(ME, 'では、どうすれば信じてもらえますか。');
      yield say(SAKU, '決まっている。魂で語れッ！ 本物の無実なら、倒れても、立ち上がるはずだァ！');
      yield say(CAT, '理屈が通じないにゃ。……でも、うそもついてないにゃ。');
      yield say(ME, '……分かりました。定時までに、終わらせましょう。');
      c.after.hit = true;
    },
    *won() {
      yield say(SAKU, 'ぐおお……ッ！ 見事！ 貴様の拳には、うそがない！');
      yield say(ME, '……異動の話は。');
      yield say(SAKU, '破り捨てたァ！ 俺は、汗をかかない男の命令は聞かん。御堂さんは、ひとつも汗をかいていなかった。');
      yield say(SAKU, '役員会には、俺も出る。そこで叫べ。……声で負けたら、俺が代わりに叫んでやる！');
      yield say(ME, '（それは、少し、うるさそうだ）');
    },
  },
  // --- 第四章 ---
  {
    ch: 4,
    who: 'morishita',
    stage: 'office',
    wait: 1,
    goal: '前島が、全員の口を封じて回っている',
    clue: ['前島の根回し表', '「佐野には、何も話させるな」と、御堂の字で書いてある'],
    *talk(c) {
      yield say(MAE, '君の味方になりそうな人には、全員、先に挨拶を済ませておいたよ。');
      yield say(ME, '……挨拶？');
      yield say(MAE, '「口を開けば、席がなくなる」とね。根回しは、始まる前に終わらせるものさ。');
      yield say(ME, '佐野さんにも、言ったんですか。');
      yield say(MAE, '真っ先にね。あの子が、いちばん危ない。……おっと。今のは、聞かなかったことに。');
      yield say(CAT, '自分でしゃべったにゃ。');
      yield say(ME, '佐野さんが、何を知っているのか。本人に、聞いてきます。');
      yield say(MAE, '行かせないよ。君の逃げ道も、進む道も、先週のうちに潰してある。');
      yield say(ME, 'なら、ここから新しく作ります。');
      c.after.hit = true;
    },
    *won() {
      yield say(MAE, '……計算外だ。君の強さだけは、根回しのしようがなかった。');
      yield say(ME, '脅した人たちに、もう一度挨拶してきてください。今度は、頭を下げて。');
      yield say(MAE, '……やれやれ。大仕事だな。この紙を持っていけ。御堂さんの字だ。');
      yield say(MAE, '佐野さんは、ずっと君に話したがっていたよ。……早く行ってあげなさい。');
    },
  },
  {
    ch: 4,
    who: 'sakura',
    stage: 'office',
    wait: 0,
    goal: '佐野が、話があるという',
    clue: ['佐野さんの証言', '御堂に命じられ、判を押した。その一部始終'],
    *talk(c) {
      yield say(SANO, '……私です。');
      yield say(ME, '佐野さん？');
      yield say(SANO, 'あなたの判を押したのは、私です。御堂さんに、押さなければ部署ごとなくすと言われて。');
      yield say(SANO, '怖かったんです。毎日、あなたが定時で帰る背中を見るたびに、ごめんなさいって。');
      yield say(CAT, 'この人を責めても、しかたないにゃ。悪いのは、御堂だにゃ。');
      const a = yield ask('佐野さんが、頭を下げている。', [
        'どうして黙っていたんですか',
        '顔を上げてください',
        '一緒に、定時で帰りませんか',
      ]);
      if (a === 0) yield say(SANO, '……言えば、終わると思ったんです。あなたも、私も。');
      yield say(ME, '悪いのは、判を押した手じゃない。その手を、つかんで押させた人間だ。');
      yield shout('謝る相手が、違います', 'あなたに頭を下げさせた人を、必ずここに立たせます');
      yield say(SANO, '……証言します。全部、私の言葉で。もう、残業はしません。');
      yield say(ME, 'その一言が、いちばん心強いです。');
      c.spirit(40);
    },
  },
  {
    ch: 4,
    who: 'shiraishi',
    stage: 'akiba',
    wait: 0,
    goal: '1階の受付の前に、見慣れない人がいる',
    *talk() {
      yield say(TAX, '税務調査官の白石です。ドロン倉庫を、3年追っています。');
      yield say(ME, '3年も……。');
      yield say(TAX, '蛭間は、調べが入る前に必ず会社を畳む。まさに、ドロンです。あと一歩が、いつも届かない。');
      yield say(ME, '何があれば、届きますか。');
      yield say(TAX, '本物の裏帳簿です。それさえあれば、私たちは動けます。');
      const a = yield ask('協力してもらえませんか。', ['取り返してきます', '危なくないですか'], TAX);
      yield say(
        TAX,
        a
          ? '危ないです。ですから、普通の会社員の方には頼みません。……先日、蛭間を殴り飛ばしたのは、どなたです？'
          : '……不思議ですね。会社員のほうが、警官より頼もしく見える日が来るとは。',
      );
      yield say(ME, '（……潜入中の身だ。これ以上、目立つのはまずい）');
      yield say(TAX, '気をつけて。御堂は、裏の仕事人を雇ったようです。……トランプの札を、持つ男だと。');
    },
  },
  {
    ch: 4,
    who: 'joker',
    stage: 'akiba',
    wait: 1,
    goal: '帰り道で、道化の男が待っている',
    clue: ['道化の残した札', '「蛭間は来週、帳簿を持って逃げる」と書いてある'],
    *talk(c) {
      yield say(JOKE, 'こんばんは。君の帰り道は、今夜で終わりだそうだよ。');
      yield say(ME, '……御堂さんに、いくらで雇われました？');
      yield say(JOKE, '金額は忘れた。私が欲しいのは、退屈しない夜だけでね。');
      yield say(ME, 'すみませんが、こちらは定時で上がったところです。');
      yield say(
        JOKE,
        'いいね。では、賭けをしよう。君が勝てば、蛭間の行き先を教える。私が勝てば……君の命を、札に変える。',
      );
      yield say(CAT, '毛が逆立つにゃ。こいつ、今までの誰とも違うにゃ……！');
      yield say(ME, '賭け事は嫌いなんです。だから、確実に勝ちます。');
      yield say(JOKE, 'ふふ。それを人は、切り札と呼ぶのさ。');
      c.after.hit = true;
    },
    *won() {
      yield say(JOKE, '……はは。ババを引いたのは、私だったか。');
      yield say(ME, '約束です。蛭間の行き先を。');
      yield say(JOKE, '来週の夕方、君の帰り道を通って空港へ向かう。帳簿を、鞄に詰めてね。この札をあげよう。');
      yield say(ME, '……雇い主を、売っていいんですか。');
      yield say(JOKE, '強いほうの味方をする。それが、ジョーカーという札だよ。また遊ぼう。4週に一度は、ここにいる。');
    },
  },
  // --- 第五章 ---
  {
    ch: 5,
    who: 'hiruma2',
    stage: 'akiba',
    wait: 1,
    goal: '帰り道で蛭間を捕まえ、裏帳簿を取り返す',
    clue: ['本物の裏帳簿', '隠した売上12億円と、御堂へ渡った3億円の記録'],
    *talk(c) {
      yield say(HIRU, 'ちっ、またあんたか！ いま忙しいんだ、飛行機の時間がな！');
      yield say(ME, 'その鞄、置いていってください。12億円の売上と、3億円の裏金が入っている鞄です。');
      yield say(HIRU, '金なら分けてやる！ 5千万だ！ 平社員が一生かけても、見られん金だぞ！');
      yield say(CAT, 'まぐろ何匹分か知らないけど、受け取っちゃだめだにゃ！');
      const a = yield ask('5千万円。', ['断る', 'お断りします', '断固、断る'], HIRU);
      yield say(ME, ['断る。', 'お断りします。', '断固、お断りします。'][a]);
      yield say(HIRU, 'な、なぜだ！？ 金で動かない人間なんて、いるわけがねえ！');
      yield shout('私の給料は、働いた分だけ', '汗をかいていない金に、頭は下げない', 'calm');
      yield say(HIRU, 'なら力ずくだ！ 今度の俺は、本気だぞォ！');
      c.after.hit = true;
    },
    *won() {
      yield say(HIRU, 'か……金で動かないやつが、いちばん、怖え……。');
      yield say(ME, '……これが、本物の裏帳簿。御堂の名前も、日付も、金額も、全部ある。');
      yield say(TAX, '（物陰から）……見事でした。蛭間社長、署でゆっくり、計算し直しましょうか。');
      yield say(ME, '白石さん。この帳簿、少しだけ貸してください。突きつけたい相手がいます。');
      yield say(TAX, 'どうぞ。原本は、あなたの手で。その後で、私が受け取ります。');
    },
  },
  // --- 第六章 ---
  {
    ch: 6,
    who: 'president',
    stage: 'office',
    wait: 1,
    goal: 'プレジデント室へ行き、永井プレジデントに直談判する',
    clue: ['永井の許し', '役員会で、3分だけ話してよい'],
    *talk(c) {
      yield say(NAGAI, 'うむ。……で、君は誰だったかな。');
      yield say(ME, '3億円の判を押したことになっている、平社員です。');
      yield say(NAGAI, '……ああ。御堂君が、次の役員会でクビにすると言っていた。');
      yield say(ME, 'その役員会で、3分だけください。会社に3億円と、本当のことを、お返しします。');
      yield say(NAGAI, '3分か。……うちの会議で、3分で終わったものは、一つもない。');
      yield say(ME, '終わらせます。定時なので。');
      yield say(NAGAI, '……よかろう。ただし、この部屋から願いを持って帰った者は、いまだ一人もおらん。');
      yield say(CAT, '空気が、重くなったにゃ……！');
      yield say(NAGAI, '王に3分をねだるなら、王の前で、3分立っていてみせよ。');
      yield say(ME, '……失礼のないように、全力でいきます。');
      c.after.hit = true;
    },
    *won() {
      yield say(NAGAI, '……見事。この私が、膝をつくとはな。');
      yield say(ME, '3分、いただけますか。');
      yield say(NAGAI, 'やろう。だが、証拠で決めよ。拳で決めれば、君も御堂君と同じになる。');
      yield say(ME, 'はい。全部、そろっています。');
      yield say(NAGAI, 'うむ。……君の顔は覚えた。私が顔を覚えた、4人目の社員だ。');
    },
  },
  {
    ch: 6,
    who: 'mido',
    stage: 'office',
    wait: 1,
    goal: '役員会が始まる。御堂と対決する',
    *talk(c) {
      yield say(MIDO, 'では、この者の懲戒解雇を決議する。異議のある者は？　……いるわけがないな。');
      yield shout('異議、あります', '3分で終わらせます。定時なので');
      yield say(MIDO, '……平社員が、誰の許しでここにいる。');
      yield say(NAGAI, '私が呼んだ。続けなさい。');
      yield say(CAT, '言い分をよく聞くにゃ。それを崩せる証拠を、突きつけるにゃ！');
      for (const [claim, right, wrong, [title, text]] of TRIAL) {
        const list = [right, ...wrong].sort(
          (a, b) => ((a.length * 7 + claim.length) % 5) - ((b.length * 7 + claim.length) % 5),
        );
        for (;;) {
          const pick = list[yield ask(`「${claim}」　突きつける証拠は？`, list, MIDO)];
          if (pick === right) break;
          yield say(MIDO, 'ふん。それが、どうした？ 関係のない紙を出すな。');
          yield say(ME, '（違う。いまの言い分を崩せる証拠は、別にある）');
        }
        yield shout(title, text);
      }
      yield say(SANO, '……私が証言します。御堂さんに命じられて、判を押しました。もう、怖くありません。');
      yield say(OZA, '請求書の差額、2億7千万円。1円残らず、返していただきます。');
      yield say(MATSU, '議事録にも残っている。……私の会議で、初めて結論が出たな。');
      yield say(SAKU, '声が小さいぞ、御堂ォ！ 言い訳なら、腹から叫べェ！');
      yield say(KITA, '私の審査も、3分でした。……あれは、承認ではない。ただの、恐れです。');
      yield say(MESHI, '倉庫を見ていないのは、私の責任だ。……そして、命じたのは、あなただ。');
      yield say(NAGA, '要するに。……あなたの、負けですよ。');
      yield say(MAE, '根回しは済んでいます。ここに、あなたの味方は、もう一人もいない。');
      yield say(MURA, '……記録は、全員の画面に送った。');
      yield say(HINA, '僕も、証人です！ 先輩は、一度も逃げなかった！');
      yield say(IIBO, '……私は、何も。……分かったよ。証拠を売れと言ったのは、御堂さんだ。これは、私の失敗だ。');
      yield say(MIDO, 'だ、黙れ黙れ黙れェ！！ 会社とは私だ！ お前らは、私の、判子だァ！！');
      yield say(ME, '……最初に、あなたは言いましたね。味方が一人でもいるのなら、と。');
      yield say(CAT, 'もう遠慮はいらないにゃ。ぶっ飛ばしちゃえ！！');
      yield shout('その判、お返しします', '人は、判子じゃない。……ここからは、残業なしで片づける');
      c.after.hit = true;
    },
    *won(c) {
      yield say(MIDO, 'ば……馬鹿な……。私が、平社員に……。');
      yield say(TAX, '税務調査官の白石です。御堂さん、ドロン倉庫の脱税の件で、ご同行願います。');
      yield say(ME, '御堂さん。最後に、一つだけ。');
      yield say(MIDO, '……な、何だ。');
      yield shout('明日から、来なくて結構です', 'お疲れさまでした。どうぞ、定時でお帰りください', 'calm');
      yield say(NAGAI, '……3分、ちょうどだ。見事だった。3億円も、戻ってくる。');
      yield say(NAGAI, '望むものを言いなさい。役職か？ 部屋か？');
      const a = yield ask('18階の全員が、こちらを見ている。', [
        '全員を、定時で帰してください',
        '猫に、役職をください',
        '給料を上げてください',
      ]);
      yield say(
        NAGAI,
        [
          'うむ。……本日は、全員、定時退社とする！（18階が、揺れた）',
          'うむ。……では本日付で「相談役」とする。猫君、よろしく頼む。',
          'うむ。……正直でよろしい。君の顔は、もう忘れんよ。',
        ][a],
      );
      yield say(CAT, a === 1 ? '相談役だにゃ。まずは、会議を全部なくすにゃ。' : 'オレの分の、まぐろは？');
      yield say(HINA, '先輩……！ 最高に、かっこよかったです！');
      yield say(ME, '……見ていてくれる人が、いたからね。');
      yield say(SANO, '……お先に、失礼します。ふふ。言えました。初めて。');
      yield say(ME, 'お疲れさまでした。……また明日。');
      yield say(ME, '（任務完了。……なのに、明日も出勤する気でいる。悪くない会社だと、知ったからか）');
      c.after.end = true;
    },
  },
];
/** 結末のごほうび */
export const REWARD = { money: 400_000, pay: 50_000, trump: 3, lr: 3 };

/** いま進められる場面。日があいていなければ null */
export const sagaNow = (l: Life): SagaStep | null => {
  const s = SAGA[l.saga.at];
  return s && l.day >= l.saga.day + s.wait ? s : null;
};
/** いまは進められないとき、続きがいつ始まるか */
export const sagaWhen = (l: Life, theme: string, evening: boolean) => {
  const s = sagaNow(l),
    out = theme === 'akiba';
  if (s?.stage === 'akiba' && !(out && evening)) return '帰り道に続く';
  if (s?.stage === 'office' && out && !evening) return '会社に着くと続く';
  if (s?.stage === 'office' && !out && l.phase === 'job') return '仕事の後に続く';
  return '次の出勤日に続く';
};
export const cluesOf = (l: Life) => SAGA.slice(0, l.saga.at).flatMap((s) => (s.clue ? [s.clue] : []));
/** 終えた章の数 */
export const chaptersOf = (l: Life) => (SAGA[l.saga.at]?.ch ?? CHAPTERS.length + 1) - 1;
/** 章の始まりの場面か */
export const opens = (l: Life) => l.saga.at === 0 || SAGA[l.saga.at - 1].ch !== SAGA[l.saga.at].ch;
export function reviveSaga(l: Life) {
  const old: Partial<Saga> = l.saga ?? {};
  l.saga = { ...freshSaga(), ...old };
  const was = MOVED[old.v ?? 1];
  if (was) l.saga.at = was[l.saga.at] ?? 0;
  l.saga.v = VERSION;
  l.saga.at = Math.max(0, Math.min(SAGA.length, Math.floor(l.saga.at) || 0));
}
