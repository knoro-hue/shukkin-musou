import type { Motif } from '../render/motif';
import { OUTFITS, type OutfitId } from './heroes';

/** 着せ替えを使うか。いまの主人公に合う服がまだ無いので、止めてある。体はいつもモデルの衣装のまま */
export const WARDROBE: boolean = false;

/**
 * 部位ごとの服。一式（heroes.ts の OUTFITS）の上に重ねて着る。
 * 形は一式の型紙（public/people）から借り、色と柄を塗り替える（render/closet.ts）。スカートと飾りは、その場で形を作る。
 * 効果は身につけた物の合計。画面の説明は、ここの数値から組み立てる（stats）ので、性能と食い違わない
 */
export type PartId = 'top' | 'bottom' | 'shoes' | 'face' | 'neck' | 'hand' | 'ring' | 'necklace' | 'ear';
export const PART_IDS: PartId[] = ['top', 'bottom', 'shoes', 'face', 'neck', 'hand', 'ring', 'necklace', 'ear'];
/** 柄 */
export type Print =
  | 'plain'
  | 'pin'
  | 'sleep'
  | 'sleep2'
  | 'stripe'
  | 'check'
  | 'tartan'
  | 'gingham'
  | 'dot'
  | 'camo'
  | 'denim'
  | 'leather'
  | 'flower'
  | 'side';
export interface SkirtCut {
  /** 腰からの丈（m） */ long: number;
  /** 裾の広がり */ flare: number;
  /** ひだの数と深さ */ pleat?: [number, number];
  /** 段の数 */ tier?: number;
  /** 下にはくタイツの色 */ tights: string;
}
/** 一つで変わる能力。hp は足し算、ほかは割合（speed 0.03 なら3%増） */
export interface Gain {
  hp?: number;
  speed?: number;
  power?: number;
  /** 受けるダメージを減らす割合 */ guard?: number;
  /** 会心の出やすさ */ keen?: number;
  /** 喧嘩の始めにたまるリミット */ start?: number;
  /** 喧嘩でもらえるお金とカケラ */ yen?: number;
  shard?: number;
}
/** 靴の形 */
export interface ShoeCut {
  /** high は足首までの布靴、lace はひも革靴、pump は甲の開いた靴 */
  kind: 'sneaker' | 'high' | 'loafer' | 'lace' | 'boot' | 'pump';
  /** 底の色 */ sole: string;
  /** つま先と当て布の色。書かなければ付けない */ cap?: string;
  /** ひもの色 */ lace?: string;
}
/** くだけた上着の仕立て */
export interface Style {
  /** 前。open は開けて着る（留め具だけ付く）、zip はファスナー、snap はボタンで閉じる、half は胸までのボタン、none はかぶって着る */ front:
    'open' | 'zip' | 'snap' | 'half' | 'none';
  /** 襟。point は先のとがった折り襟、stand は立ち襟、rib はゴム編みの低い襟、crew は丸首 */ collar:
    'point' | 'stand' | 'rib' | 'crew';
  /** 半袖。腕の肌を見せる */ short?: boolean;
  /** 中にTシャツを着ない */ bare?: boolean;
  /** 折り襟の大きさ */ wide?: number;
  /** flap は腰のふた付き、chest は胸のふた付き、four はその両方、slant は斜めの切り込み、zips は斜めのファスナー、pouch は前掛け */
  pocket?: 'flap' | 'chest' | 'four' | 'slant' | 'zips' | 'pouch';
}
export interface Garment extends Gain {
  part: PartId;
  /** 売り場での分類 */ genre: string;
  name: string;
  /** 見た目の一言 */ cloth: string;
  price: number;
  /** 布の色。飾りでは主な色 */ dye: string;
  dye2?: string;
  print?: Print;
  /** 形を借りる一式 */ from?: OutfitId;
  /** そでだけ別の色 */ sleeve?: string;
  /** 中のシャツの色 */ shirt?: string;
  /** 前をファスナーで閉じる。値は歯の色 */ zip?: string;
  /** 裾を詰める。腰の関節から裾までの高さ（m）。腰でしぼった、丈の短いブルゾンになる */ short?: number;
  /** くだけた上着の仕立て。書くと、襟・前・ポケットを形から作る（render/blouson.ts） */ style?: Style;
  /** 裾をしぼらず、ゆったり落とす。大きめのシャツ */ loose?: boolean;
  /** 細い肩ひもで着る、そでの無い形 */ cami?: boolean;
  /** 襟の色 */ collar?: string;
  /** 首の後ろに下げたフード */ hood?: boolean;
  /** 前の合わせと襟をつやのある布にする色 */ satin?: string;
  /** ベルトと2列のボタンを付ける */ trench?: boolean;
  /** 肩だけ別の色 */ yoke?: string;
  /** 裾とそで口のゴム編みの色 */ rib?: string;
  /** 横に走る縫い目のふくらみ */ quilt?: boolean;
  /** 太もものポケット */ cargo?: boolean;
  /** バレル。ひざの外側が樽のように丸くふくらみ、裾もゆるい */ barrel?: boolean;
  /** 太さ。1 が型紙のまま、小さいほど細い */ width?: number;
  skirt?: SkirtCut;
  shoe?: ShoeCut;
  /** 指輪・首飾り・耳飾りの形。plain は石なし、wide は幅広、stone は大きめの石、drop は小さな石、plate は平たい板、bar は横棒、pearls は粒の列、hoop は輪、double は二連、eternity は石をひと回り、layer は長さの違う2本、triple は3本、curb はつなぎ目の細かい鎖、bold は太い鎖、ball は粒の鎖、twist はねじり鎖、long は長い鎖、ほかは透かしの形 */
  gem?:
    | 'plain'
    | 'curb'
    | 'bold'
    | 'ball'
    | 'twist'
    | 'triple'
    | 'wide'
    | 'stone'
    | 'drop'
    | 'plate'
    | 'bar'
    | 'pearls'
    | 'hoop'
    | 'double'
    | 'eternity'
    | 'layer'
    | 'long'
    | Motif;
  /** 頭の飾りと腕の物の形を、どの品から借りるか。書かなければ自分の形 */ like?: string;
  /** 手首に巻く物 */ wrist?: 'watch' | 'bangle' | 'beads' | 'chain' | 'strap';
  /** 部屋着。売り場と衣装棚には出さない */ home?: boolean;
}
/** 効き目の並び */
const GAIN_IDS = ['hp', 'speed', 'power', 'guard', 'keen', 'start', 'yen', 'shard'] as const;
const W = <T extends Record<string, Garment>>(t: T) => t;
// prettier-ignore
const WEAR = W({
  // --- ジャケット ---
  denim: { part: 'top', genre: 'カジュアル', name: 'デニムジャケット', cloth: '腰丈の藍。胸のポケットに銅のボタン', price: 9_800, dye: '#4a6f9e', print: 'denim', from: 'knit', hp: 10, speed: 0.02, short: 0.045, zip: '#d0a85c', style: { front: 'snap', collar: 'point', pocket: 'chest' } },
  leather: { part: 'top', genre: '革', name: 'レザージャケット', cloth: '黒い革。立ち襟で前を閉じる細身', price: 28_000, dye: '#24242a', print: 'leather', from: 'knit', shirt: '#e8e8ec', power: 0.04, guard: 0.03, short: 0.05, zip: '#c8ced6', style: { front: 'zip', collar: 'stand', pocket: 'zips' } },
  varsity: { part: 'top', genre: 'カジュアル', name: 'スタジャン', cloth: '腰丈。えんじの身ごろに、生成りのそで', price: 14_800, dye: '#7c2434', sleeve: '#e9e0cc', from: 'knit', shirt: '#f4f2ea', hp: 15, start: 5, short: 0.045, rib: '#e9e0cc', zip: '#e9e0cc', style: { front: 'snap', collar: 'rib', pocket: 'slant' } },
  army: { part: 'top', genre: 'ミリタリー', name: 'ミリタリージャケット', cloth: '深い緑。胸と腰に大きなポケット', price: 16_800, dye: '#59633f', from: 'knit', guard: 0.05, short: 0.0, collar: '#4c5636', zip: '#2c3022', style: { front: 'zip', collar: 'point', pocket: 'four' } },
  tux: { part: 'top', genre: '礼服', name: '黒のタキシード', cloth: '夜会の黒。襟だけに控えめなつや', price: 36_000, dye: '#1b1b22', from: 'suit', shirt: '#fbfbfd', power: 0.05, start: 5, satin: '#34343f' },
  wine: { part: 'top', genre: 'テーラード', name: 'ワインのダブル', cloth: '深い赤紫。広い襟の4つボタン', price: 24_000, dye: '#5a2434', from: 'double', shirt: '#f2f4f8', hp: 20, power: 0.02 },
  trench: { part: 'top', genre: 'コート', name: 'トレンチコート', cloth: '砂色の長い外套。ベルトと2列のボタン', price: 32_000, dye: '#c4a87c', from: 'coat', trench: true, hp: 15, guard: 0.05 },
  chester: { part: 'top', genre: 'コート', name: 'キャメルのコート', cloth: 'らくだ色の起毛。ひざ丈', price: 34_000, dye: '#a97842', from: 'coat', hp: 25, shard: 0.05 },
  noir: { part: 'top', genre: 'コート', name: '漆黒の外套', cloth: '光を吸う黒。裾がよく揺れる', price: 48_000, dye: '#16161c', from: 'coat', shirt: '#eceef2', power: 0.05, keen: 0.03 },
  pinstripe: { part: 'top', genre: 'テーラード', name: '縞の上着', cloth: '紺地に白の細い縞', price: 21_000, dye: '#26304e', print: 'pin', from: 'suit', yen: 0.08, power: 0.02 },
  cream: { part: 'top', genre: 'ニット', name: '生成りのカーディガン', cloth: 'やわらかい編み。長めの丈', price: 8_800, dye: '#eadfc8', from: 'knit', hp: 12, shard: 0.04 },
  rider: { part: 'top', genre: '革', name: '革ジャン', cloth: '腰丈の厚い黒革。大きな襟に銀の留め具', price: 38_000, dye: '#1c1c21', print: 'leather', from: 'knit', zip: '#c8ced6', shirt: '#f6f6f4', power: 0.06, guard: 0.04, short: 0.05, style: { front: 'open', collar: 'point', pocket: 'flap', wide: 1.45 } },
  mountain: { part: 'top', genre: 'アウトドア', name: 'マウンテンパーカー', cloth: '山吹に黒い肩。フード付きの風よけ', price: 26_000, dye: '#d59a2c', yoke: '#23252c', from: 'knit', zip: '#23252c', hood: true, shirt: '#3a3f4a', hp: 15, guard: 0.05, short: -0.045, collar: '#23252c', style: { front: 'zip', collar: 'stand', pocket: 'flap' } },
  shell: { part: 'top', genre: 'アウトドア', name: '白のシェルパーカー', cloth: '薄手の白い防水布。フード付き', price: 24_000, dye: '#e6e9ec', yoke: '#e6e9ec', from: 'knit', zip: '#3c78b8', hood: true, shirt: '#30343e', speed: 0.05, short: -0.045, collar: '#e6e9ec', style: { front: 'zip', collar: 'stand', pocket: 'slant' } },
  down: { part: 'top', genre: 'アウトドア', name: 'ダウンジャケット', cloth: '黒のふくらみ。縫い目が横に走る', price: 29_800, dye: '#2a2d36', from: 'knit', zip: '#8a929c', quilt: true, hood: true, shirt: '#e8e8ec', hp: 30, short: 0.01, collar: '#2a2d36', style: { front: 'zip', collar: 'stand', pocket: 'slant' } },
  hoodie: { part: 'top', genre: 'カジュアル', name: '灰色のパーカー', cloth: '杢グレーの裏起毛。フード付き', price: 7_800, dye: '#a3a7ae', from: 'knit', zip: '#e8eaee', rib: '#8e9299', hood: true, shirt: '#ffffff', hp: 10, speed: 0.02, short: 0.0, style: { front: 'zip', collar: 'rib', pocket: 'pouch' } },
  bomber: { part: 'top', genre: 'ミリタリー', name: 'フライトジャケット', cloth: '腰丈のくすんだ緑。裾とそで口はゴム編み', price: 22_000, dye: '#56603f', from: 'knit', zip: '#d0a85c', rib: '#3c4430', shirt: '#22242a', guard: 0.04, start: 4, short: 0.05, collar: '#3c4430', style: { front: 'zip', collar: 'rib', pocket: 'slant' } },
  coach: { part: 'top', genre: 'スポーツ', name: 'ジャージの上', cloth: '紺に白い肩の線', price: 6_800, dye: '#28365c', yoke: '#e8eaee', from: 'knit', zip: '#e8eaee', rib: '#1f2a48', shirt: '#ffffff', speed: 0.04, short: 0.03, collar: '#28365c', style: { front: 'zip', collar: 'stand', pocket: 'slant' } },
  dragonrider: { part: 'top', genre: '高級', name: '黒龍の革ジャン', cloth: '腰丈の漆黒の革。留め具だけが金', price: 380_000, dye: '#17171c', print: 'leather', from: 'knit', zip: '#e2bd5c', shirt: '#e9e9ea', short: 0.05, power: 0.16, guard: 0.08, keen: 0.05, style: { front: 'open', collar: 'point', pocket: 'flap', wide: 1.45 } },
  brocade: { part: 'top', genre: '高級', name: '深いワイン色の絹の上着', cloth: '無地の絹。光を抑えた深いワイン色', price: 450_000, dye: '#4a1e2c', from: 'suit', shirt: '#fbf8f0', power: 0.1, yen: 0.35, start: 15 },
  vicuna: { part: 'top', genre: '高級', name: '最高級の毛織りコート', cloth: '幻の獣毛。羽のように軽い砂金色', price: 620_000, dye: '#cfae7c', from: 'coat', shirt: '#fdfbf4', hp: 80, guard: 0.14, shard: 0.12 },
  emperor: { part: 'top', genre: '高級', name: '覇王の外套', cloth: '無地の漆黒の毛織り。飾りを省いた、静かな一着', price: 980_000, dye: '#131318', from: 'coat', shirt: '#f2f2f0', hp: 60, power: 0.2, guard: 0.12, keen: 0.06, start: 20 },
  aurora: { part: 'top', genre: '高級', name: '極光のシェル', cloth: '宇宙服の布。継ぎ目のない白銀。フード付き', price: 340_000, dye: '#dfe6ee', from: 'knit', zip: '#8fa6c4', hood: true, shirt: '#22304a', short: -0.045, collar: '#dfe6ee', speed: 0.14, guard: 0.1, style: { front: 'zip', collar: 'stand', pocket: 'slant' } },
  pajama: { part: 'top', genre: '部屋着', name: 'もこもこの上着', cloth: '生成りに桜色の太い縞。毛足の長い起毛', price: 0, dye: '#f8f3ea', dye2: '#f0b9c6', print: 'sleep', from: 'knit', shirt: '#fbf8f2', collar: '#f8f3ea', short: -0.03, home: true, style: { front: 'snap', collar: 'point' } },
  pajamapants: { part: 'bottom', genre: '部屋着', name: 'もこもこのズボン', cloth: '生成りに桜色の太い縞。ゆったりした形', price: 0, dye: '#f8f3ea', dye2: '#f0b9c6', print: 'sleep2', from: 'tweed', width: 1.16, home: true },
  pajamaM: { part: 'top', genre: '部屋着', name: 'もこもこの上着', cloth: '生成りに青灰の太い縞。毛足の長い起毛', price: 0, dye: '#f8f3ea', dye2: '#a9bdd6', print: 'sleep', from: 'knit', shirt: '#fbf8f2', collar: '#f8f3ea', short: -0.03, home: true, style: { front: 'snap', collar: 'point' } },
  pajamapantsM: { part: 'bottom', genre: '部屋着', name: 'もこもこのズボン', cloth: '生成りに青灰の太い縞。ゆったりした形', price: 0, dye: '#f8f3ea', dye2: '#a9bdd6', print: 'sleep2', from: 'tweed', width: 1.16, home: true },
  // --- 大きめのシャツ ---
  bigwhite: { part: 'top', genre: '春秋服', name: '白の大きめシャツ', cloth: '肩の落ちた綿のシャツ。前を開けて羽織る', price: 6_800, dye: '#f1f1ee', from: 'knit', shirt: '#aeb2b9', zip: '#dfdfda', hp: 6, speed: 0.02, short: -0.14, loose: true, style: { front: 'open', collar: 'point' } },
  bigblack: { part: 'top', genre: '春秋服', name: '黒の大きめシャツ', cloth: 'とろみのある黒。前を開けてTシャツに重ねる', price: 7_800, dye: '#2a2b31', from: 'knit', shirt: '#f2f2f0', zip: '#4a4c56', keen: 0.02, short: -0.14, loose: true, style: { front: 'open', collar: 'point' } },
  bigbeige: { part: 'top', genre: '春秋服', name: '砂色の大きめシャツ', cloth: '厚手の綿。上着のように前を開けて着る', price: 8_800, dye: '#c8b594', from: 'knit', shirt: '#f6f5f1', zip: '#8a7452', hp: 10, short: -0.14, loose: true, style: { front: 'open', collar: 'point', pocket: 'chest' } },
  // --- 春と秋の、1枚で着る長袖 ---
  oxfordshirt: { part: 'top', genre: '春秋服', name: '白のオックスフォードシャツ', cloth: '少し厚みのある綿。1枚でさらりと着る', price: 7_200, dye: '#f2f3f2', from: 'knit', zip: '#d6d8d6', speed: 0.03, keen: 0.01, short: -0.1, loose: true, style: { front: 'snap', collar: 'point', bare: true } },
  saxshirt: { part: 'top', genre: '春秋服', name: '水色の長袖シャツ', cloth: '細かい織りの水色。裾は出して着る', price: 7_200, dye: '#a9c2dc', from: 'knit', zip: '#f0f3f6', speed: 0.02, shard: 0.02, short: -0.1, loose: true, style: { front: 'snap', collar: 'point', bare: true } },
  stripeshirt: { part: 'top', genre: '春秋服', name: '青い縞のシャツ', cloth: '白と青の縦縞。すっきり見える', price: 7_800, dye: '#6f93c2', from: 'knit', print: 'stripe', zip: '#f0f3f6', speed: 0.02, yen: 0.02, short: -0.1, loose: true, style: { front: 'snap', collar: 'point', bare: true } },
  bandblack: { part: 'top', genre: '春秋服', name: '黒のバンドカラーシャツ', cloth: '低い立ち襟。とろみのある黒', price: 8_400, dye: '#26272d', from: 'knit', zip: '#4a4c56', keen: 0.02, power: 0.01, short: -0.1, loose: true, style: { front: 'snap', collar: 'stand', bare: true } },
  linensand: { part: 'top', genre: '春秋服', name: '砂色のリネンシャツ', cloth: '洗いざらしのリネン。風がよく通る', price: 8_200, dye: '#cfc0a4', from: 'knit', zip: '#8a7452', hp: 8, speed: 0.01, short: -0.1, loose: true, style: { front: 'snap', collar: 'point', bare: true } },
  dungaree: { part: 'top', genre: '春秋服', name: '濃紺のダンガリーシャツ', cloth: '色落ちした藍。胸にふた付きポケット', price: 8_800, dye: '#4d688f', from: 'knit', print: 'denim', zip: '#e6e2d6', hp: 6, guard: 0.01, short: -0.1, loose: true, style: { front: 'snap', collar: 'point', bare: true, pocket: 'chest' } },
  flannel: { part: 'top', genre: '春秋服', name: '赤い格子のネルシャツ', cloth: '起毛した綿。1枚でも暖かい', price: 7_800, dye: '#a04444', from: 'knit', print: 'tartan', zip: '#e6e2d6', hp: 10, short: -0.1, loose: true, style: { front: 'snap', collar: 'point', bare: true } },
  gingham: { part: 'top', genre: '春秋服', name: '紺のギンガムシャツ', cloth: '紺と白の小さな格子', price: 7_600, dye: '#3d4f7c', from: 'knit', print: 'gingham', zip: '#f0f3f6', start: 3, speed: 0.01, short: -0.1, loose: true, style: { front: 'snap', collar: 'point', bare: true } },
  overolive: { part: 'top', genre: '春秋服', name: 'くすんだ緑の羽織りシャツ', cloth: '厚手の綿。白いTシャツに重ねる', price: 9_200, dye: '#6c7354', from: 'knit', shirt: '#f4f3ef', zip: '#3c4030', guard: 0.02, hp: 5, short: -0.12, loose: true, style: { front: 'open', collar: 'point', pocket: 'chest' } },
  overcheck: { part: 'top', genre: '春秋服', name: '灰の格子の羽織りシャツ', cloth: '灰の格子。黒いTシャツに重ねる', price: 8_800, dye: '#7d838d', from: 'knit', print: 'check', shirt: '#26272d', zip: '#d6d8d6', keen: 0.01, speed: 0.01, short: -0.12, loose: true, style: { front: 'open', collar: 'point' } },
  longtee: { part: 'top', genre: '春秋服', name: '白の長袖Tシャツ', cloth: '厚手の白い綿。少し大きめ', price: 4_800, dye: '#f3f3f1', from: 'knit', zip: '#e2e2de', speed: 0.03, short: -0.07, loose: true, style: { front: 'none', collar: 'crew', bare: true } },
  sweatgrey: { part: 'top', genre: '春秋服', name: '灰のスウェット', cloth: '杢の灰。裏はやわらかい起毛', price: 6_800, dye: '#a3a7ad', from: 'knit', zip: '#8c8f95', rib: '#8f9399', hp: 10, speed: 0.01, short: -0.03, loose: true, style: { front: 'none', collar: 'crew', bare: true } },
  knitnavy: { part: 'top', genre: '春秋服', name: '紺の薄手ニット', cloth: '目の細かい編み。首もとは丸首', price: 8_800, dye: '#28345a', from: 'knit', zip: '#3c4a78', hp: 6, yen: 0.02, short: -0.04, loose: true, style: { front: 'none', collar: 'crew', bare: true } },
  knitmoss: { part: 'top', genre: '春秋服', name: '深緑の薄手ニット', cloth: '目の細かい編み。落ち着いた深緑', price: 8_800, dye: '#3e5348', from: 'knit', zip: '#54695d', hp: 6, shard: 0.02, short: -0.04, loose: true, style: { front: 'none', collar: 'crew', bare: true } },
  // --- 夏服 ---
  poloWhite: { part: 'top', genre: '夏服', name: '白の半袖ポロ', cloth: '細かい編み目の白。胸までのボタン', price: 5_800, dye: '#f2f2ef', from: 'knit', zip: '#dedfda', speed: 0.03, short: -0.07, loose: true, style: { front: 'half', collar: 'point', wide: 0.85, short: true, bare: true } },
  poloNavy: { part: 'top', genre: '夏服', name: '紺の半袖ポロ', cloth: '細かい編み目の紺。襟まで同じ色', price: 5_800, dye: '#28345a', from: 'knit', zip: '#4a5680', speed: 0.02, yen: 0.02, short: -0.07, loose: true, style: { front: 'half', collar: 'point', wide: 0.85, short: true, bare: true } },
  poloBlack: { part: 'top', genre: '夏服', name: '黒の半袖ポロ', cloth: 'さらりとした黒。ゆったりした形', price: 6_200, dye: '#26272d', from: 'knit', zip: '#4a4b55', speed: 0.02, keen: 0.01, short: -0.07, loose: true, style: { front: 'half', collar: 'point', wide: 0.85, short: true, bare: true } },
  poloSage: { part: 'top', genre: '夏服', name: '灰緑の半袖ポロ', cloth: 'くすんだ緑の細かい編み目', price: 6_200, dye: '#8b9a84', from: 'knit', zip: '#6d7a68', speed: 0.02, hp: 5, short: -0.07, loose: true, style: { front: 'half', collar: 'point', wide: 0.85, short: true, bare: true } },
  teeWhite: { part: 'top', genre: '夏服', name: '白の半袖Tシャツ', cloth: '厚手の白い綿。少し大きめ', price: 3_800, dye: '#f3f3f1', from: 'knit', zip: '#e2e2de', speed: 0.03, short: -0.07, loose: true, style: { front: 'none', collar: 'crew', short: true, bare: true } },
  teeGrey: { part: 'top', genre: '夏服', name: '灰の半袖Tシャツ', cloth: '杢の灰。やわらかい綿', price: 3_800, dye: '#a6a9ae', from: 'knit', zip: '#8c8f95', speed: 0.02, hp: 4, short: -0.07, loose: true, style: { front: 'none', collar: 'crew', short: true, bare: true } },
  teeBlack: { part: 'top', genre: '夏服', name: '黒の半袖Tシャツ', cloth: '厚手の黒い綿。少し大きめ', price: 3_800, dye: '#27282e', from: 'knit', zip: '#3c3d46', speed: 0.02, power: 0.01, short: -0.07, loose: true, style: { front: 'none', collar: 'crew', short: true, bare: true } },
  summerSax: { part: 'top', genre: '夏服', name: '水色の半袖シャツ', cloth: '薄手の綿。胸ポケット付き', price: 6_400, dye: '#aac3da', from: 'knit', zip: '#eef1f4', speed: 0.03, shard: 0.01, short: -0.07, loose: true, style: { front: 'snap', collar: 'point', short: true, bare: true, pocket: 'chest' } },
  summerBeige: { part: 'top', genre: '夏服', name: '砂色の半袖シャツ', cloth: 'さらりとした布。裾は出して着る', price: 6_800, dye: '#cbb999', from: 'knit', zip: '#8a7452', speed: 0.02, hp: 5, short: -0.07, loose: true, style: { front: 'snap', collar: 'point', short: true, bare: true, pocket: 'chest' } },
  camiWhite: { part: 'top', genre: '夏服', name: '白のキャミソール', cloth: '細い肩ひもの白い綿', price: 3_200, dye: '#f4f3ef', from: 'vest', cami: true, speed: 0.04 },
  camiBlack: { part: 'top', genre: '夏服', name: '黒のキャミソール', cloth: '細い肩ひもの黒。1枚で着られる', price: 3_200, dye: '#26262c', from: 'vest', cami: true, speed: 0.03, keen: 0.01 },
  camiSage: { part: 'top', genre: '夏服', name: '灰緑のキャミソール', cloth: 'さらりと落ちる、くすんだ緑', price: 3_800, dye: '#8f9d88', from: 'vest', cami: true, speed: 0.03, shard: 0.01 },
  // --- パンツ ---
  jeans: { part: 'bottom', genre: 'デニム', name: 'ジーンズ', cloth: '藍の綾織り。まっすぐな形', price: 6_800, dye: '#3d5f8e', print: 'denim', from: 'blazer', hp: 8 },
  leatherpants: { part: 'bottom', genre: '革', name: 'レザーパンツ', cloth: '黒い革。体に沿う', price: 19_800, dye: '#1f1f25', print: 'leather', from: 'suit', power: 0.03 },
  track: { part: 'bottom', genre: 'スポーツ', name: 'ワイドジャージ', cloth: '黒に白の横線。太くて動きやすい', price: 4_800, dye: '#23252e', print: 'side', from: 'tweed', width: 1.3, speed: 0.03 },
  slimslacks: { part: 'bottom', genre: 'スラックス', name: 'スリムスラックス', cloth: '黒の毛織り。折り目の立つ細身', price: 9_800, dye: '#24252d', from: 'suit', width: 0.74, speed: 0.04 },
  wideslacks: { part: 'bottom', genre: 'スラックス', name: 'ワイドスラックス', cloth: '黒の毛織り。腰からまっすぐ太い', price: 11_800, dye: '#282932', from: 'coat', width: 1.55, hp: 14 },
  beigewide: { part: 'bottom', genre: 'スラックス', name: '砂色のワイドスラックス', cloth: 'とろみのある砂色。太めに落ちる', price: 11_800, dye: '#c9b596', from: 'coat', width: 1.55, hp: 8, shard: 0.02 },
  easygrey: { part: 'bottom', genre: 'スラックス', name: '灰のゆったりスラックス', cloth: '折り目のある杢の灰。太めでも軽い', price: 8_800, dye: '#7f838b', from: 'coat', width: 1.5, hp: 10 },
  easybrown: { part: 'bottom', genre: 'スラックス', name: '焦げ茶のゆったりスラックス', cloth: '折り目のある焦げ茶。まっすぐ太い', price: 9_200, dye: '#4c3a30', from: 'coat', width: 1.5, guard: 0.02 },
  cargopants: { part: 'bottom', genre: 'カーゴ', name: 'ワイドカーゴ', cloth: 'くすんだ緑。太ももに大きなポケット', price: 9_200, dye: '#5f6746', from: 'tweed', width: 1.35, cargo: true, guard: 0.03, hp: 4 },
  widejeans: { part: 'bottom', genre: 'デニム', name: 'ワイドジーンズ', cloth: '色の落ちた藍。太い形', price: 8_800, dye: '#6d8db4', print: 'denim', from: 'tweed', width: 1.45, hp: 10 },
  barreljeans: { part: 'bottom', genre: 'デニム', name: 'バレルジーンズ', cloth: '濃い藍。ひざで丸くふくらみ、裾はゆったり落ちる', price: 9_800, dye: '#35527c', print: 'denim', from: 'tweed', barrel: true, hp: 8, speed: 0.01 },
  barrelblack: { part: 'bottom', genre: 'バレル', name: '黒のバレルパンツ', cloth: '黒の厚い綿。樽のような丸い形', price: 9_800, dye: '#25262c', from: 'coat', barrel: true, keen: 0.01, hp: 5 },
  barrelecru: { part: 'bottom', genre: 'バレル', name: '生成りのバレルパンツ', cloth: '生成りの綿。丸くふくらむ形', price: 9_800, dye: '#e6dfd0', from: 'coat', barrel: true, shard: 0.03 },
  barrelkhaki: { part: 'bottom', genre: 'バレル', name: 'カーキのバレルパンツ', cloth: 'くすんだ緑の綿。ひざが丸い', price: 9_800, dye: '#6b6f50', from: 'coat', barrel: true, guard: 0.03 },
  barrelgrey: { part: 'bottom', genre: 'バレル', name: '灰のバレルスラックス', cloth: '杢の灰の毛織り。折り目が弧を描く', price: 12_800, dye: '#7c8089', from: 'coat', barrel: true, speed: 0.02, yen: 0.02 },
  tailored: { part: 'bottom', genre: '高級', name: '極上のスリムスラックス', cloth: '一人の職人が縫った、吸い付く黒', price: 220_000, dye: '#1a1b22', from: 'suit', width: 0.72, speed: 0.12, keen: 0.05 },
  silkwide: { part: 'bottom', genre: '高級', name: '絹のワイドスラックス', cloth: 'とろりと落ちる、象牙色の絹', price: 240_000, dye: '#ece4d2', from: 'coat', width: 1.6, hp: 60, shard: 0.12 },
  goldpants: { part: 'bottom', genre: '高級', name: '濃紺の絹のパンツ', cloth: '無地の濃紺の絹。前に折り目の立つ細身', price: 320_000, dye: '#151c36', from: 'suit', width: 0.84, power: 0.1, yen: 0.2 },
  // --- スカート ---
  tight: { part: 'bottom', genre: 'きれいめ', name: 'タイトスカート', cloth: '黒。ひざ上のまっすぐな形', price: 7_800, dye: '#25262e', skirt: { long: 0.42, flare: -0.01, tights: '#3a3034' }, keen: 0.02 },
  pleats: { part: 'bottom', genre: 'プリーツ', name: 'プリーツスカート', cloth: '紺のひだ。よく揺れる', price: 8_800, dye: '#2b3a60', skirt: { long: 0.36, flare: 0.08, pleat: [20, 0.011], tights: '#22222a' }, speed: 0.03 },
  checkpleats: { part: 'bottom', genre: 'プリーツ', name: 'チェックのプリーツ', cloth: '赤い格子のひだ', price: 9_800, dye: '#9c3a3c', print: 'tartan', skirt: { long: 0.34, flare: 0.08, pleat: [20, 0.011], tights: '#22222a' }, shard: 0.04 },
  flare: { part: 'bottom', genre: 'フレア', name: 'フレアスカート', cloth: '生成り。ふわりと広がる', price: 8_200, dye: '#e6dac2', skirt: { long: 0.46, flare: 0.14, pleat: [9, 0.016], tights: '#e2b79c' }, hp: 8, start: 3 },
  mini: { part: 'bottom', genre: 'ミニ', name: 'デニムのミニ', cloth: '短い藍のスカート', price: 6_800, dye: '#44689a', print: 'denim', skirt: { long: 0.28, flare: 0.03, tights: '#2a2a34' }, speed: 0.03 },
  longskirt: { part: 'bottom', genre: 'ロング', name: 'ロングスカート', cloth: '深緑。くるぶしの上まで', price: 10_800, dye: '#33564a', skirt: { long: 0.68, flare: 0.1, pleat: [12, 0.014], tights: '#2a2a30' }, hp: 14 },
  leatherskirt: { part: 'bottom', genre: 'ミニ', name: 'レザースカート', cloth: '黒い革。短く硬い', price: 16_800, dye: '#1f1f25', print: 'leather', skirt: { long: 0.32, flare: 0.02, tights: '#26222a' }, power: 0.03 },
  tiered: { part: 'bottom', genre: 'フレア', name: 'ティアードスカート', cloth: '桜色の3段フリル', price: 12_800, dye: '#e3aab6', skirt: { long: 0.42, flare: 0.15, pleat: [16, 0.012], tier: 3, tights: '#f0ece6' }, start: 6 },
  flower: { part: 'bottom', genre: 'フレア', name: '花柄のスカート', cloth: '紺地に小さな花', price: 11_800, dye: '#2c3558', print: 'flower', skirt: { long: 0.5, flare: 0.12, pleat: [10, 0.013], tights: '#e2b79c' }, yen: 0.05 },
  dotted: { part: 'bottom', genre: 'フレア', name: '水玉のスカート', cloth: '黒地に白い水玉', price: 9_200, dye: '#24242c', print: 'dot', skirt: { long: 0.4, flare: 0.12, pleat: [12, 0.012], tights: '#e2b79c' }, keen: 0.01, speed: 0.01 },
  silkskirt: { part: 'bottom', genre: '高級', name: '夜会のロングスカート', cloth: '深い瑠璃の絹。床すれすれまで', price: 260_000, dye: '#1c2f6a', skirt: { long: 0.74, flare: 0.13, pleat: [14, 0.013], tights: '#22222a' }, hp: 50, start: 15, shard: 0.08 },
  goldskirt: { part: 'bottom', genre: '高級', name: '深いワイン色の絹のスカート', cloth: '無地の絹。大きなひだが静かに揺れる', price: 300_000, dye: '#4a1e2c', skirt: { long: 0.44, flare: 0.1, pleat: [10, 0.012], tights: '#22222a' }, power: 0.09, keen: 0.05, speed: 0.04 },
  // --- 頭と顔 ---
  glasses: { part: 'face', genre: 'めがね', name: '黒縁めがね', cloth: '太い黒の四角', price: 4_800, dye: '#1c1c22', shard: 0.04 },
  silver: { part: 'face', genre: 'めがね', name: '銀縁めがね', cloth: '細い銀の丸', price: 6_800, dye: '#b9c0c8', keen: 0.02 },
  shades: { part: 'face', genre: 'めがね', name: 'サングラス', cloth: '黒いレンズ', price: 9_800, dye: '#121216', power: 0.03 },
  redglasses: { part: 'face', genre: 'めがね', name: '赤縁めがね', cloth: '赤い楕円', price: 5_800, dye: '#a82832', shard: 0.02, keen: 0.01 },
  phones: { part: 'face', genre: '頭の飾り', name: 'ヘッドホン', cloth: '白い大きな耳あて', price: 12_800, dye: '#c6ccd6', dye2: '#3c78b8', speed: 0.03 },
  catears: { part: 'face', genre: '頭の飾り', name: '猫耳', cloth: 'もちゃとおそろいのきなこ色', price: 8_800, dye: '#e0b27a', dye2: '#f4b8b4', start: 8 },
  ribbon: { part: 'face', genre: '頭の飾り', name: '赤いリボン', cloth: '頭の横に大きな蝶結び', price: 3_800, dye: '#b8283a', hp: 6 },
  flowerpin: { part: 'face', genre: '頭の飾り', name: '花の髪飾り', cloth: '白い花を3つ', price: 5_200, dye: '#f6f2ec', dye2: '#e8b84a', hp: 4, shard: 0.02 },
  minihat: { part: 'face', genre: '帽子', name: 'ミニハット', cloth: '斜めにのせた黒い帽子', price: 9_800, dye: '#1e1e26', dye2: '#a82832', yen: 0.05 },
  beret: { part: 'face', genre: '帽子', name: 'ベレー帽', cloth: 'えんじの丸い帽子', price: 6_800, dye: '#7a2436', hp: 6, start: 3 },
  goldglasses: { part: 'face', genre: 'めがね', name: '金縁めがね', cloth: '細い金の丸', price: 9_800, dye: '#d9b25a', like: 'silver', yen: 0.03 },
  tortoise: { part: 'face', genre: 'めがね', name: 'べっ甲めがね', cloth: '飴色の太い縁', price: 8_800, dye: '#7a4a24', like: 'glasses', hp: 8 },
  whiteglasses: { part: 'face', genre: 'めがね', name: '白縁めがね', cloth: '白い楕円', price: 6_800, dye: '#eceef0', like: 'redglasses', speed: 0.02 },
  blackribbon: { part: 'face', genre: '頭の飾り', name: '黒いリボン', cloth: '頭の横に大きな蝶結び', price: 3_800, dye: '#1e1e26', like: 'ribbon', keen: 0.01 },
  blueflower: { part: 'face', genre: '頭の飾り', name: '青い花の髪飾り', cloth: '青い花を3つ', price: 5_800, dye: '#6f95d2', dye2: '#f4e9b0', like: 'flowerpin', speed: 0.02 },
  blackphones: { part: 'face', genre: '頭の飾り', name: '黒いヘッドホン', cloth: '黒い大きな耳あて', price: 13_800, dye: '#2b2d35', dye2: '#c8ced6', like: 'phones', power: 0.02 },
  blackberet: { part: 'face', genre: '帽子', name: '黒いベレー帽', cloth: '黒の丸い帽子', price: 6_800, dye: '#23242b', like: 'beret', guard: 0.02 },
  platinum: { part: 'face', genre: '高級', name: '白金のめがね', cloth: '鼻に乗せたことを忘れる軽さ', price: 180_000, dye: '#d5dbe2', keen: 0.08, shard: 0.08 },
  // --- 首もと ---
  scarf: { part: 'neck', genre: 'マフラー', name: '赤いマフラー', cloth: '毛糸の朱。片方を前に垂らす', price: 6_800, dye: '#b8323a', hp: 10 },
  whitescarf: { part: 'neck', genre: 'マフラー', name: '白いマフラー', cloth: '毛糸の白', price: 6_800, dye: '#eceae4', guard: 0.02 },
  greyscarf: { part: 'neck', genre: 'マフラー', name: '灰のマフラー', cloth: '毛糸の杢の灰', price: 6_800, dye: '#8b8f97', guard: 0.02 },
  greenscarf: { part: 'neck', genre: 'マフラー', name: '深緑のマフラー', cloth: '毛糸の深い緑', price: 6_800, dye: '#2f5344', shard: 0.02 },
  // --- 靴 ---
  whitesneaker: { part: 'shoes', genre: 'スニーカー', name: '白いスニーカー', cloth: '白い革に白い底。何にでも合う', price: 7_800, dye: '#f0f0ee', shoe: { kind: 'sneaker', sole: '#fbfbf8', lace: '#ffffff' }, speed: 0.02 },
  blacksneaker: { part: 'shoes', genre: 'スニーカー', name: '黒いスニーカー', cloth: '黒い布に白い底', price: 7_800, dye: '#26272d', shoe: { kind: 'sneaker', sole: '#f1f0ea', lace: '#e8e8ea' }, speed: 0.02 },
  runner: { part: 'shoes', genre: 'スニーカー', name: 'ランニングシューズ', cloth: '灰と紺の軽い網。よく走れる', price: 12_800, dye: '#8d96a4', shoe: { kind: 'sneaker', sole: '#f4f5f6', cap: '#2c3a5c', lace: '#2c3a5c' }, speed: 0.05 },
  canvas: { part: 'shoes', genre: 'スニーカー', name: '赤い布のハイカット', cloth: '足首までの赤い布。つま先は白いゴム', price: 6_800, dye: '#a8322f', shoe: { kind: 'high', sole: '#f2efe6', cap: '#f2efe6', lace: '#f6f4ee' }, speed: 0.02, start: 2 },
  blackcanvas: { part: 'shoes', genre: 'スニーカー', name: '黒い布のハイカット', cloth: '足首までの黒い布。つま先は白いゴム', price: 6_800, dye: '#25262c', shoe: { kind: 'high', sole: '#f2efe6', cap: '#f2efe6', lace: '#f6f4ee' }, speed: 0.02, keen: 0.01 },
  loafer: { part: 'shoes', genre: '革靴', name: '茶のローファー', cloth: '甲に帯を渡した、ひもの無い革靴', price: 13_800, dye: '#5e3420', shoe: { kind: 'loafer', sole: '#2a1c16' }, yen: 0.03 },
  blackloafer: { part: 'shoes', genre: '革靴', name: '黒のローファー', cloth: '甲に帯を渡した、黒い革靴', price: 13_800, dye: '#212127', shoe: { kind: 'loafer', sole: '#141418' }, yen: 0.02, hp: 4 },
  oxford: { part: 'shoes', genre: '革靴', name: '黒のひも革靴', cloth: 'つま先に一本線。磨いた黒', price: 19_800, dye: '#1e1e24', shoe: { kind: 'lace', sole: '#121216', cap: '#1e1e24', lace: '#101014' }, yen: 0.05 },
  brownoxford: { part: 'shoes', genre: '革靴', name: '茶のひも革靴', cloth: 'つま先に一本線。明るい茶', price: 19_800, dye: '#7a4a2a', shoe: { kind: 'lace', sole: '#33211a', cap: '#6c4024', lace: '#3a2418' }, yen: 0.03, shard: 0.02 },
  engineer: { part: 'shoes', genre: 'ブーツ', name: '黒の革ブーツ', cloth: '厚い底に、足首の帯。革ジャンに合う', price: 26_000, dye: '#1f1f25', shoe: { kind: 'boot', sole: '#141418', cap: '#26262d' }, power: 0.03, guard: 0.02 },
  workboots: { part: 'shoes', genre: 'ブーツ', name: '小麦色のワークブーツ', cloth: '起毛の革をひもで締める', price: 22_000, dye: '#b98348', shoe: { kind: 'boot', sole: '#e6dcc8', lace: '#6a4a2c' }, hp: 12, guard: 0.02 },
  pumps: { part: 'shoes', genre: 'パンプス', name: '黒のパンプス', cloth: '甲の開いた低い靴', price: 9_800, dye: '#22222a', shoe: { kind: 'pump', sole: '#16161a' }, keen: 0.02 },
  beigepumps: { part: 'shoes', genre: 'パンプス', name: '肌なじみのパンプス', cloth: '甲の開いた低い靴。薄い砂色', price: 9_800, dye: '#d2b596', shoe: { kind: 'pump', sole: '#8a6a4c' }, shard: 0.03 },
  masterpiece: { part: 'shoes', genre: '高級', name: '一枚革の革靴', cloth: '継ぎ目のない焦げ茶の革。職人が半年かけた', price: 280_000, dye: '#3a2018', shoe: { kind: 'lace', sole: '#1c120e', lace: '#1c120e' }, speed: 0.08, yen: 0.15 },
  // --- 指輪 ---
  silverring: { part: 'ring', genre: '指輪', name: '銀の指輪', cloth: '細い無地の輪', price: 6_800, dye: '#c8cfd6', gem: 'plain', keen: 0.01 },
  goldring: { part: 'ring', genre: '指輪', name: '金の指輪', cloth: '細い無地の輪', price: 18_800, dye: '#d9b25a', gem: 'plain', yen: 0.03 },
  widering: { part: 'ring', genre: '指輪', name: '幅広の銀の指輪', cloth: '厚みのある無地', price: 9_800, dye: '#aab2ba', gem: 'wide', power: 0.02 },
  onyx: { part: 'ring', genre: '指輪', name: '黒石の指輪', cloth: '銀の台に、平らな黒い石', price: 14_800, dye: '#c0c7ce', dye2: '#1a1b22', gem: 'plate', guard: 0.02 },
  sapphire: { part: 'ring', genre: '指輪', name: '青い石の指輪', cloth: '小さな青い石を1つ', price: 32_000, dye: '#d3d9df', dye2: '#2f5fc0', gem: 'drop', shard: 0.04 },
  goldwide: { part: 'ring', genre: '指輪', name: '幅広の金の指輪', cloth: '厚みのある無地の金', price: 24_800, dye: '#d9b25a', gem: 'wide', yen: 0.04 },
  doublesilver: { part: 'ring', genre: '指輪', name: '二連の銀の指輪', cloth: '細い輪を2本重ねる', price: 12_800, dye: '#c8cfd6', gem: 'double', speed: 0.02 },
  doublegold: { part: 'ring', genre: '指輪', name: '二連の金の指輪', cloth: '細い輪を2本重ねる', price: 26_800, dye: '#d9b25a', gem: 'double', start: 4 },
  blackring: { part: 'ring', genre: '指輪', name: '黒い指輪', cloth: 'つやを消した黒の輪', price: 11_800, dye: '#2b2c33', gem: 'wide', keen: 0.02 },
  ruby: { part: 'ring', genre: '指輪', name: '赤い石の指輪', cloth: '金の輪に、小さな赤い石', price: 34_000, dye: '#d9b25a', dye2: '#b3202f', gem: 'drop', power: 0.03 },
  emerald: { part: 'ring', genre: '指輪', name: '緑の石の指輪', cloth: '金の輪に、深い緑の石', price: 42_000, dye: '#d9b25a', dye2: '#1f7a55', gem: 'stone', hp: 14 },
  moonstone: { part: 'ring', genre: '指輪', name: '乳白の石の指輪', cloth: '銀の輪に、青みの差す白い石', price: 22_000, dye: '#c8cfd6', dye2: '#dfe8f4', gem: 'stone', shard: 0.03 },
  eternity: { part: 'ring', genre: '高級', name: '金剛石を巡らせた指輪', cloth: '白金の輪を、小粒の石が一周する', price: 280_000, dye: '#dde3ea', dye2: '#e4f5ff', gem: 'eternity', keen: 0.05, speed: 0.05 },
  diamondring: { part: 'ring', genre: '高級', name: '金剛石の指輪', cloth: '白金の輪に、透明な石を1つ', price: 360_000, dye: '#dde3ea', dye2: '#d9f1ff', gem: 'stone', keen: 0.06, power: 0.05 },
  // --- 首飾り ---
  chain: { part: 'necklace', genre: '首飾り', name: '銀の鎖', cloth: 'ほどよい太さの、つなぎ目の細かい鎖', price: 14_800, dye: '#c4ccd4', gem: 'curb', keen: 0.02 },
  plainchain: { part: 'necklace', genre: '首飾り', name: '細い銀の鎖', cloth: '石の無い、ごく細い鎖', price: 7_800, dye: '#cdd4da', gem: 'plain', speed: 0.01 },
  goldbar: { part: 'necklace', genre: '首飾り', name: '太めの金の鎖', cloth: '厚みのある鎖。1本で決まる', price: 19_800, dye: '#d9b25a', gem: 'bold', yen: 0.03 },
  coin: { part: 'necklace', genre: '首飾り', name: '銀の粒の鎖', cloth: '小さな丸い粒をつないだ鎖', price: 11_800, dye: '#c0c8cf', gem: 'ball', guard: 0.01, hp: 4 },
  pearls: { part: 'necklace', genre: '首飾り', name: 'パールの首飾り', cloth: '小粒のパールをひと連', price: 38_000, dye: '#f4efe8', gem: 'pearls', shard: 0.05 },
  goldchain: { part: 'necklace', genre: '首飾り', name: '細い金の鎖', cloth: '石の無い、ごく細い鎖', price: 16_800, dye: '#d9b25a', gem: 'plain', start: 3 },
  layergold: { part: 'necklace', genre: '首飾り', name: '二連の金の鎖', cloth: '長さの違う2本の鎖', price: 28_800, dye: '#d9b25a', gem: 'layer', yen: 0.02, start: 3 },
  layersilver: { part: 'necklace', genre: '首飾り', name: '二連の銀の鎖', cloth: '長さの違う2本の鎖', price: 18_800, dye: '#c8cfd6', gem: 'layer', speed: 0.02 },
  moonneck: { part: 'necklace', genre: '首飾り', name: '金の粒の鎖', cloth: '小さな金の粒をつないだ鎖', price: 16_800, dye: '#d9b25a', gem: 'ball', shard: 0.03 },
  starneck: { part: 'necklace', genre: '首飾り', name: '銀のねじり鎖', cloth: '2本の細い線をねじった鎖', price: 14_800, dye: '#c8cfd6', gem: 'twist', keen: 0.02 },
  crossneck: { part: 'necklace', genre: '首飾り', name: '黒い銀の鎖', cloth: 'いぶした黒。細く沿う', price: 14_800, dye: '#3c3f48', gem: 'curb', guard: 0.02 },
  ringneck: { part: 'necklace', genre: '首飾り', name: '太めの銀の鎖', cloth: '厚みのある銀の鎖', price: 13_800, dye: '#c8cfd6', gem: 'bold', hp: 8 },
  rubyneck: { part: 'necklace', genre: '首飾り', name: '赤い金の鎖', cloth: '赤みのある金。細く光る', price: 32_000, dye: '#d69a86', gem: 'curb', power: 0.03 },
  amber: { part: 'necklace', genre: '首飾り', name: '金のねじり鎖', cloth: '2本の金の線をねじった鎖', price: 24_800, dye: '#d9b25a', gem: 'twist', hp: 12 },
  blackpearls: { part: 'necklace', genre: '首飾り', name: '黒い粒の首飾り', cloth: '小粒の黒い石をひと連', price: 26_000, dye: '#26272e', gem: 'pearls', power: 0.02, keen: 0.01 },
  diamond: { part: 'necklace', genre: '高級', name: '白金の三連の鎖', cloth: '長さの違う3本の白金の鎖', price: 480_000, dye: '#dde3ea', gem: 'triple', keen: 0.07, power: 0.06, yen: 0.1 },
  // --- 耳飾り ---
  studs: { part: 'ear', genre: '耳飾り', name: '銀の耳飾り', cloth: '小さな丸い粒', price: 5_800, dye: '#cdd4da', gem: 'plain', keen: 0.01 },
  pearlstuds: { part: 'ear', genre: '耳飾り', name: 'パールの耳飾り', cloth: 'パールを1粒ずつ', price: 14_800, dye: '#f4efe8', gem: 'pearls', shard: 0.03 },
  hoops: { part: 'ear', genre: '耳飾り', name: '金の輪の耳飾り', cloth: '細くて小ぶりな輪', price: 12_800, dye: '#d9b25a', gem: 'hoop', start: 4 },
  bardrops: { part: 'ear', genre: '耳飾り', name: '銀の棒の耳飾り', cloth: '細い棒がゆれる', price: 9_800, dye: '#c8cfd6', gem: 'bar', speed: 0.02 },
  bluedrops: { part: 'ear', genre: '耳飾り', name: '青いしずくの耳飾り', cloth: '短い鎖に、青い石', price: 16_800, dye: '#d3d9df', dye2: '#3c7ac8', gem: 'drop', keen: 0.02 },
  goldstuds: { part: 'ear', genre: '耳飾り', name: '金の耳飾り', cloth: '小さな丸い粒', price: 11_800, dye: '#d9b25a', gem: 'plain', yen: 0.02 },
  blackstuds: { part: 'ear', genre: '耳飾り', name: '黒い石の耳飾り', cloth: 'つやのある黒を1粒ずつ', price: 8_800, dye: '#26272e', gem: 'pearls', guard: 0.01 },
  silverhoops: { part: 'ear', genre: '耳飾り', name: '銀の輪の耳飾り', cloth: '細くて小ぶりな輪', price: 9_800, dye: '#c8cfd6', gem: 'hoop', speed: 0.02 },
  moonear: { part: 'ear', genre: '耳飾り', name: '三日月の耳飾り', cloth: '透かしの三日月がゆれる', price: 13_800, dye: '#d9b25a', gem: 'moon', shard: 0.03 },
  starear: { part: 'ear', genre: '耳飾り', name: '星の耳飾り', cloth: '透かしの星がゆれる', price: 12_800, dye: '#c8cfd6', gem: 'star', keen: 0.02 },
  crossear: { part: 'ear', genre: '耳飾り', name: '十字の耳飾り', cloth: '透かしの十字がゆれる', price: 12_800, dye: '#c8cfd6', gem: 'cross', power: 0.02 },
  longdrops: { part: 'ear', genre: '耳飾り', name: '長い鎖の耳飾り', cloth: '細い金の鎖の先に、小さな粒', price: 17_800, dye: '#d9b25a', gem: 'long', start: 5 },
  rubydrops: { part: 'ear', genre: '耳飾り', name: '赤いしずくの耳飾り', cloth: '短い鎖に、赤い石', price: 19_800, dye: '#d9b25a', dye2: '#b3202f', gem: 'drop', power: 0.02 },
  greendrops: { part: 'ear', genre: '耳飾り', name: '緑のしずくの耳飾り', cloth: '短い鎖に、緑の石', price: 19_800, dye: '#d9b25a', dye2: '#1f7a55', gem: 'drop', hp: 8 },
  diamondstuds: { part: 'ear', genre: '高級', name: '金剛石の耳飾り', cloth: '白金の台に、透明な石', price: 240_000, dye: '#dde3ea', dye2: '#d9f1ff', gem: 'stone', keen: 0.05, shard: 0.06 },
  // --- 小物 ---
  watch: { part: 'hand', wrist: 'watch', genre: '腕', name: '腕時計', cloth: '銀の文字盤に黒い革', price: 19_800, dye: '#c8ced6', dye2: '#22222a', speed: 0.02 },
  goldwatch: { part: 'hand', wrist: 'watch', genre: '腕', name: '金の腕時計', cloth: '全部が金', price: 58_000, dye: '#d8ac48', dye2: '#d8ac48', yen: 0.12 },
  bangle: { part: 'hand', wrist: 'bangle', genre: '腕', name: '銀の腕輪', cloth: '両手首に太い輪', price: 8_800, dye: '#bcc4cc', power: 0.02 },
  band: { part: 'hand', genre: '腕', name: '赤い腕章', cloth: '左腕に巻く', price: 3_200, dye: '#b8283a', dye2: '#f4f2ec', start: 4 },
  brownwatch: { part: 'hand', genre: '腕時計', name: '茶革の腕時計', cloth: '白い文字盤に茶の革', price: 22_800, dye: '#d9b25a', dye2: '#6a4028', wrist: 'watch', yen: 0.04 },
  blackwatch: { part: 'hand', genre: '腕時計', name: '黒い腕時計', cloth: '全部が黒', price: 26_800, dye: '#34353d', dye2: '#1c1d22', wrist: 'watch', keen: 0.02 },
  goldbangle: { part: 'hand', genre: '腕輪', name: '金の腕輪', cloth: '両手首に太い輪', price: 28_800, dye: '#d9b25a', wrist: 'bangle', power: 0.02, yen: 0.02 },
  onyxbeads: { part: 'hand', genre: '腕輪', name: '黒い玉の腕輪', cloth: 'つやのある黒い玉をひと巻き', price: 9_800, dye: '#26272e', wrist: 'beads', guard: 0.02 },
  tigerbeads: { part: 'hand', genre: '腕輪', name: '飴色の玉の腕輪', cloth: '縞のある飴色の玉をひと巻き', price: 9_800, dye: '#9a6428', wrist: 'beads', shard: 0.02 },
  chainbrace: { part: 'hand', genre: '腕輪', name: '銀の鎖の腕輪', cloth: '細い鎖をゆるく巻く', price: 12_800, dye: '#c8cfd6', wrist: 'chain', speed: 0.02 },
  strapbrace: { part: 'hand', genre: '腕輪', name: '革ひもの腕輪', cloth: '焦げ茶の革を三重に巻く', price: 6_800, dye: '#4a2c1c', wrist: 'strap', hp: 8 },
  tourbillon: { part: 'hand', wrist: 'watch', genre: '高級', name: '超複雑機構の時計', cloth: '金と青。家が買える値段の、半分くらい', price: 1_200_000, dye: '#dcb04c', dye2: '#1c2f6a', speed: 0.1, start: 25, yen: 0.25 },
  pack: { part: 'hand', genre: 'かばん', name: 'リュック', cloth: '黒い四角。よく入る', price: 11_800, dye: '#2a2c34', dye2: '#8a929c', hp: 12 },
  sling: { part: 'hand', genre: 'かばん', name: 'ななめ掛けかばん', cloth: '茶色の革。小ぶり', price: 9_800, dye: '#7a4c2c', dye2: '#d0a85c', hp: 6, yen: 0.03 },
});
export type WearId = keyof typeof WEAR;
/** 表に書いた値に掛ける倍率。服だけでも、武器や結晶盤と並ぶ伸びになる。高級品は元の値が大きいので控えめ */
const LIFT: Required<Gain> = { hp: 3, speed: 2.5, power: 3, guard: 2.5, keen: 5, start: 2.5, yen: 3, shard: 3 };
const LIFT_LUX: Required<Gain> = { hp: 3, speed: 2, power: 2.5, guard: 2, keen: 4, start: 2, yen: 2, shard: 2.5 };
/** 会心も上がる服。会心率をそのまま書く */
// prettier-ignore
const KEEN: Partial<Record<WearId, number>> = {
  leather: 0.1, rider: 0.12, tux: 0.1, wine: 0.08, bomber: 0.08, denim: 0.05, coach: 0.05,
  leatherpants: 0.1, slimslacks: 0.08, track: 0.05, pleats: 0.06, mini: 0.06, leatherskirt: 0.1,
  shades: 0.1, phones: 0.05, runner: 0.08, engineer: 0.08, canvas: 0.05, blackcanvas: 0.05, oxford: 0.06,
  widering: 0.08, goldring: 0.06, onyx: 0.08, plainchain: 0.06, goldbar: 0.06, hoops: 0.06, bardrops: 0.06,
  watch: 0.1, goldwatch: 0.1, bangle: 0.08,
  dragonrider: 0.25, brocade: 0.15, aurora: 0.2, goldpants: 0.18, goldskirt: 0.15, masterpiece: 0.15, tourbillon: 0.2,
};
const lifted = new Map<WearId, Garment>(
  (Object.keys(WEAR) as WearId[]).map((id) => {
    const g: Garment = { ...WEAR[id] },
      k = g.genre === '高級' ? LIFT_LUX : LIFT;
    for (const q of GAIN_IDS)
      if (g[q])
        g[q] =
          Math.round(g[q] * k[q] * (q === 'hp' || q === 'start' ? 1 : 100)) / (q === 'hp' || q === 'start' ? 1 : 100);
    const more = KEEN[id];
    if (more) g.keen = Math.max(g.keen ?? 0, more);
    return [id, g];
  }),
);
export const garment = (id: WearId): Garment => lifted.get(id)!;
/** 店と衣装棚に並ぶ服 */
export const WEAR_IDS = (Object.keys(WEAR) as WearId[]).filter((id) => !garment(id).home);
export const isWear = (id: string): id is WearId => id in WEAR;
/** 取り扱いをやめた服と、その値段。持っていた人には、買値を返す */
export const RETIRED: Record<string, number> = {
  camo: 18_800,
  white: 36_000,
  tartan: 19_800,
  mint: 9_200,
  pink: 15_800,
  sky: 13_800,
  redvest: 12_800,
  blackvest: 12_800,
  brownrider: 34_000,
  bluemountain: 26_000,
  blackhoodie: 7_800,
  greyset: 19_800,
  bigolive: 8_800,
  biggrey: 7_800,
  bigsax: 7_200,
  blackjeans: 7_800,
  chino: 5_800,
  whitepants: 8_800,
  cargo: 9_800,
  tartanpants: 11_800,
  wide: 9_200,
  winepants: 8_200,
  pinpants: 9_800,
  olive: 6_200,
  greyslim: 9_800,
  checkslacks: 10_800,
  easyblack: 8_800,
  easygreige: 9_200,
  blackcargo: 9_200,
  redtie: 3_800,
  goldtie: 9_800,
  blacktie: 3_800,
  bow: 4_800,
  redbow: 5_200,
  navytie: 4_800,
  silvertie: 7_800,
  navybow: 4_800,
};
/** 一式は売るのをやめた。買ってあった人には、この値段を返す */
export const SUIT_PRICE: Record<OutfitId, number> = {
  suit: 0,
  knit: 24_000,
  vest: 26_000,
  blazer: 32_000,
  tweed: 34_000,
  coat: 42_000,
  double: 46_000,
  three: 52_000,
};
/** 売り場と衣装棚の分け方 */
export type ShelfId =
  'top' | 'spring' | 'summer' | 'pants' | 'skirt' | 'shoes' | 'ring' | 'necklace' | 'ear' | 'hand' | 'face' | 'neck';
export const SHELVES: Record<ShelfId, string> = {
  top: '上着',
  spring: '春秋服',
  summer: '夏服',
  pants: 'パンツ',
  skirt: 'スカート',
  shoes: '靴',
  ring: '指輪',
  necklace: 'ネックレス',
  ear: 'イヤリング',
  hand: '手もと',
  face: 'めがね・頭',
  neck: '首もと',
};
export const SHELF_IDS = Object.keys(SHELVES) as ShelfId[];
export const shelfOf = (id: WearId): ShelfId => {
  const g = garment(id);
  if (g.genre === '夏服') return 'summer';
  if (g.genre === '春秋服') return 'spring';
  if (g.part === 'bottom') return g.skirt ? 'skirt' : 'pants';
  return g.part;
};

/** 持っている服と、いま重ねている部位 */
export interface Closet {
  sets: OutfitId[];
  items: WearId[];
  on: Partial<Record<PartId, WearId>>;
}
export const freshCloset = (): Closet => ({
  sets: ['suit'],
  // はじめは、だれも白いシャツを着ている。上着を脱いだ姿で、スーツへもいつでも着替えられる
  items: ['oxfordshirt'],
  on: { top: 'oxfordshirt' },
});
/** 家での部屋着姿。体の型紙（f / m）ごとに、色違いを着る */
export const PAJAMA: Record<'f' | 'm', { outfit: OutfitId; on: Closet['on'] }> = {
  f: { outfit: 'knit', on: { top: 'pajama', bottom: 'pajamapants' } },
  m: { outfit: 'knit', on: { top: 'pajamaM', bottom: 'pajamapantsM' } },
};
/** 着ている物の並びを、1つの文字にする。形と貼り絵の鍵になる */
export const lookCode = (outfit: OutfitId, on: Closet['on'] = {}) =>
  [outfit, ...PART_IDS.flatMap((p) => (on[p] ? [on[p]] : []))].join('+');
/** 鍵をほどく */
export function readCode(code: string): { outfit: OutfitId; on: Closet['on'] } {
  const [outfit, ...rest] = code.split('+'),
    on: Closet['on'] = {};
  for (const id of rest) if (isWear(id)) on[garment(id).part] = id;
  return { outfit: outfit as OutfitId, on };
}
/** 上着の形の元。持ち物の当たりや裾の揺れは、これで決まる */
export const topOf = (code: string): OutfitId => {
  const { outfit, on } = readCode(code);
  return (on.top && garment(on.top).from) || outfit;
};
/** 着ている物の効き目の合計 */
export function gainsOf(outfit: OutfitId, on: Closet['on']): Required<Gain> {
  const o = OUTFITS[outfit],
    t: Required<Gain> = {
      hp: o.hp,
      speed: o.speed - 1,
      power: o.power - 1,
      guard: 1 - o.taken,
      keen: outfit === 'coat' ? o.value : 0,
      start: outfit === 'three' ? o.value : 0,
      yen: outfit === 'blazer' ? o.value - 1 : 0,
      shard: outfit === 'knit' ? o.value - 1 : 0,
    };
  for (const p of PART_IDS) {
    const id = on[p];
    if (id) for (const k of GAIN_IDS) t[k] += garment(id)[k] ?? 0;
  }
  return t;
}
const LABEL: Record<(typeof GAIN_IDS)[number], [string, boolean]> = {
  hp: ['体力', false],
  speed: ['足の速さ', true],
  power: ['威力', true],
  guard: ['受けるダメージ', true],
  keen: ['会心', true],
  start: ['開始時のリミット', false],
  yen: ['喧嘩のお金', true],
  shard: ['カケラ', true],
};
/** 効き目を文字にする。変わる所だけを書く */
export const gainText = (g: Gain): string[] =>
  GAIN_IDS.flatMap((k) => {
    const [name, rate] = LABEL[k],
      v = Math.round((g[k] ?? 0) * (rate ? 100 : 1)) * (k === 'guard' ? -1 : 1);
    return v ? [`${name}${v > 0 ? '+' : '−'}${Math.abs(v)}${rate ? '%' : ''}`] : [];
  });
/** 一式の効き目。数値の増減と、着ている間の能力を、もれなく並べる */
export const suitText = (id: OutfitId): string[] => {
  const o = OUTFITS[id],
    t = gainText({ hp: o.hp, speed: o.speed - 1, power: o.power - 1, guard: 1 - o.taken });
  return [...t, o.note];
};
