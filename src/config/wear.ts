import { OUTFIT_IDS, OUTFITS, type OutfitId } from './heroes';

/**
 * 部位ごとの服。一式（heroes.ts の OUTFITS）の上に重ねて着る。
 * 形は一式の型紙（public/people）から借り、色と柄を塗り替える（render/closet.ts）。スカートと飾りは、その場で形を作る。
 * 効果は身につけた物の合計。画面の説明は、ここの数値から組み立てる（stats）ので、性能と食い違わない
 */
export type PartId = 'top' | 'bottom' | 'face' | 'neck' | 'hand';
export const PART_IDS: PartId[] = ['top', 'bottom', 'face', 'neck', 'hand'];
export const PART_NAME: Record<PartId, string> = {
  top: 'ジャケット',
  bottom: 'パンツ・スカート',
  face: '頭と顔',
  neck: '首もと',
  hand: '小物',
};
/** 柄 */
export type Print =
  | 'plain'
  | 'pin'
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
  /** 喧嘩の始めにたまるやる気 */ start?: number;
  /** 喧嘩でもらえるお金と経験値 */ yen?: number;
  exp?: number;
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
  /** 首の後ろに下げたフード */ hood?: boolean;
  /** 肩だけ別の色 */ yoke?: string;
  /** 裾とそで口のゴム編みの色 */ rib?: string;
  /** 横に走る縫い目のふくらみ */ quilt?: boolean;
  /** 太もものポケット */ cargo?: boolean;
  /** 太さ。1 が型紙のまま、小さいほど細い */ width?: number;
  skirt?: SkirtCut;
}
const W = <T extends Record<string, Garment>>(t: T) => t;
// prettier-ignore
export const WEAR = W({
  // --- ジャケット ---
  denim: { part: 'top', genre: 'カジュアル', name: 'デニムジャケット', cloth: '洗いざらしの藍。金のボタン', price: 9_800, dye: '#4a6f9e', print: 'denim', from: 'blazer', hp: 10, speed: 0.02 },
  leather: { part: 'top', genre: '革', name: 'レザージャケット', cloth: '黒い革。照りのある細身', price: 28_000, dye: '#24242a', print: 'leather', from: 'suit', shirt: '#e8e8ec', power: 0.04, guard: 0.03 },
  varsity: { part: 'top', genre: 'カジュアル', name: 'スタジャン', cloth: 'えんじの身ごろに、生成りのそで', price: 14_800, dye: '#7c2434', sleeve: '#e9e0cc', from: 'knit', shirt: '#f4f2ea', hp: 15, start: 5 },
  army: { part: 'top', genre: 'ミリタリー', name: 'ミリタリージャケット', cloth: '深い緑。四角い肩と大きなポケット', price: 16_800, dye: '#59633f', from: 'tweed', guard: 0.05 },
  camo: { part: 'top', genre: 'ミリタリー', name: '迷彩ジャケット', cloth: '森の色のまだら', price: 18_800, dye: '#6d7550', print: 'camo', from: 'blazer', guard: 0.03, keen: 0.02 },
  white: { part: 'top', genre: '礼服', name: '白のタキシード', cloth: '真っ白な上着。胸に折り布', price: 36_000, dye: '#f1f0ec', from: 'suit', yen: 0.12, start: 5 },
  tux: { part: 'top', genre: '礼服', name: '黒のタキシード', cloth: '夜会の黒。張りのある肩', price: 36_000, dye: '#1b1b22', from: 'suit', shirt: '#fbfbfd', power: 0.05, start: 5 },
  wine: { part: 'top', genre: 'テーラード', name: 'ワインのダブル', cloth: '深い赤紫。広い襟に金ボタン', price: 24_000, dye: '#6a2338', from: 'double', hp: 20, power: 0.02 },
  trench: { part: 'top', genre: 'コート', name: 'トレンチコート', cloth: '砂色の長い外套', price: 32_000, dye: '#c4a87c', from: 'coat', hp: 15, guard: 0.05 },
  chester: { part: 'top', genre: 'コート', name: 'キャメルのコート', cloth: 'らくだ色の起毛。ひざ丈', price: 34_000, dye: '#a97842', from: 'coat', hp: 25, exp: 0.05 },
  noir: { part: 'top', genre: 'コート', name: '漆黒の外套', cloth: '光を吸う黒。裾がよく揺れる', price: 48_000, dye: '#16161c', from: 'coat', shirt: '#2a2a34', power: 0.05, keen: 0.03 },
  tartan: { part: 'top', genre: 'テーラード', name: 'タータンの上着', cloth: '赤と緑の格子', price: 19_800, dye: '#a23a34', print: 'tartan', from: 'tweed', hp: 10, exp: 0.06 },
  pinstripe: { part: 'top', genre: 'テーラード', name: '縞の上着', cloth: '紺地に白の細い縞', price: 21_000, dye: '#26304e', print: 'pin', from: 'suit', yen: 0.08, power: 0.02 },
  cream: { part: 'top', genre: 'ニット', name: '生成りのカーディガン', cloth: 'やわらかい編み。長めの丈', price: 8_800, dye: '#eadfc8', from: 'knit', hp: 12, exp: 0.04 },
  mint: { part: 'top', genre: 'ニット', name: 'ミントのカーディガン', cloth: '春の薄荷色', price: 9_200, dye: '#9fcdb8', from: 'knit', speed: 0.03, exp: 0.02 },
  pink: { part: 'top', genre: 'テーラード', name: '桜色のジャケット', cloth: 'うす桃色。短めの丈', price: 15_800, dye: '#e6adb8', from: 'blazer', yen: 0.06, start: 5 },
  sky: { part: 'top', genre: 'テーラード', name: '空色の夏ジャケット', cloth: '軽い布の明るい青', price: 13_800, dye: '#8fb9dc', from: 'suit', shirt: '#ffffff', speed: 0.04 },
  redvest: { part: 'top', genre: 'ベスト', name: '赤いベスト', cloth: '上着なし。朱のベスト', price: 12_800, dye: '#b43a34', from: 'vest', shirt: '#f6f6f8', speed: 0.05 },
  blackvest: { part: 'top', genre: 'ベスト', name: '黒いベスト', cloth: '上着なし。黒のベストに白いシャツ', price: 12_800, dye: '#22222a', from: 'vest', shirt: '#fafafc', speed: 0.03, keen: 0.02 },
  rider: { part: 'top', genre: '革', name: '革ジャン', cloth: '厚い黒革のダブル。斜めの銀ファスナー', price: 38_000, dye: '#1c1c21', print: 'leather', from: 'double', zip: '#c8ced6', shirt: '#e9e9ec', power: 0.06, guard: 0.04 },
  brownrider: { part: 'top', genre: '革', name: '茶の革ジャン', cloth: '着込んだ飴色の革。襟は起毛', price: 34_000, dye: '#6d4226', print: 'leather', from: 'knit', zip: '#c9a45a', rib: '#4a2c1a', shirt: '#efe8da', hp: 15, power: 0.04 },
  mountain: { part: 'top', genre: 'アウトドア', name: 'マウンテンパーカー', cloth: '山吹に黒い肩。フード付きの風よけ', price: 26_000, dye: '#d59a2c', yoke: '#23252c', from: 'knit', zip: '#23252c', hood: true, shirt: '#3a3f4a', hp: 15, guard: 0.05 },
  bluemountain: { part: 'top', genre: 'アウトドア', name: '青のマウンテンパーカー', cloth: '群青に灰の肩。フード付き', price: 26_000, dye: '#2f5fa6', yoke: '#4c535f', from: 'knit', zip: '#e4e8ee', hood: true, shirt: '#e8eaee', speed: 0.03, guard: 0.04 },
  shell: { part: 'top', genre: 'アウトドア', name: '白のシェルパーカー', cloth: '薄手の白い防水布。フード付き', price: 24_000, dye: '#e6e9ec', yoke: '#e6e9ec', from: 'knit', zip: '#3c78b8', hood: true, shirt: '#30343e', speed: 0.05 },
  down: { part: 'top', genre: 'アウトドア', name: 'ダウンジャケット', cloth: '黒のふくらみ。縫い目が横に走る', price: 29_800, dye: '#2a2d36', from: 'knit', zip: '#8a929c', quilt: true, hood: true, shirt: '#e8e8ec', hp: 30 },
  hoodie: { part: 'top', genre: 'カジュアル', name: '灰色のパーカー', cloth: '杢グレーの裏起毛。フード付き', price: 7_800, dye: '#a3a7ae', from: 'knit', zip: '#e8eaee', rib: '#8e9299', hood: true, shirt: '#ffffff', hp: 10, speed: 0.02 },
  blackhoodie: { part: 'top', genre: 'カジュアル', name: '黒いパーカー', cloth: '黒の裏起毛。フード付き', price: 7_800, dye: '#26272e', from: 'knit', zip: '#c8ced6', rib: '#1c1d23', hood: true, shirt: '#e6e6ea', speed: 0.02, keen: 0.01 },
  bomber: { part: 'top', genre: 'ミリタリー', name: 'フライトジャケット', cloth: 'くすんだ緑。裾とそで口はゴム編み', price: 22_000, dye: '#56603f', from: 'knit', zip: '#d0a85c', rib: '#3c4430', shirt: '#22242a', guard: 0.04, start: 4 },
  coach: { part: 'top', genre: 'スポーツ', name: 'ジャージの上', cloth: '紺に白い肩の線', price: 6_800, dye: '#28365c', yoke: '#e8eaee', from: 'knit', zip: '#e8eaee', rib: '#1f2a48', shirt: '#ffffff', speed: 0.04 },
  greyset: { part: 'top', genre: 'テーラード', name: '灰のスーツ上着', cloth: '明るい灰の無地。細身', price: 19_800, dye: '#8d929b', from: 'suit', yen: 0.05, hp: 6 },
  // --- パンツ ---
  jeans: { part: 'bottom', genre: 'デニム', name: 'ジーンズ', cloth: '藍の綾織り。まっすぐな形', price: 6_800, dye: '#3d5f8e', print: 'denim', from: 'blazer', hp: 8 },
  blackjeans: { part: 'bottom', genre: 'デニム', name: 'ブラックジーンズ', cloth: '黒の綾織り。細身', price: 7_800, dye: '#2a2b32', print: 'denim', from: 'coat', speed: 0.02 },
  chino: { part: 'bottom', genre: 'カジュアル', name: 'チノパン', cloth: '砂色の綿', price: 5_800, dye: '#cdb68c', from: 'blazer', exp: 0.03 },
  whitepants: { part: 'bottom', genre: 'スラックス', name: '白いパンツ', cloth: '汚せない白', price: 8_800, dye: '#efeee9', from: 'suit', start: 4 },
  cargo: { part: 'bottom', genre: 'カーゴ', name: '迷彩パンツ', cloth: '太めのまだら模様', price: 9_800, dye: '#6d7550', print: 'camo', from: 'tweed', guard: 0.03 },
  leatherpants: { part: 'bottom', genre: '革', name: 'レザーパンツ', cloth: '黒い革。体に沿う', price: 19_800, dye: '#1f1f25', print: 'leather', from: 'suit', power: 0.03 },
  tartanpants: { part: 'bottom', genre: 'スラックス', name: 'タータンのパンツ', cloth: '緑と紺の格子', price: 11_800, dye: '#3b5a4e', print: 'tartan', from: 'double', hp: 6, exp: 0.02 },
  wide: { part: 'bottom', genre: 'カジュアル', name: 'ワイドパンツ', cloth: '灰色の太い形。裾がゆれる', price: 9_200, dye: '#8b8f99', from: 'tweed', hp: 12 },
  track: { part: 'bottom', genre: 'スポーツ', name: 'ジャージ', cloth: '黒に白の横線。動きやすい', price: 4_800, dye: '#23252e', print: 'side', from: 'knit', speed: 0.03 },
  winepants: { part: 'bottom', genre: 'スラックス', name: 'ワインのパンツ', cloth: '深い赤紫の細身', price: 8_200, dye: '#642539', from: 'suit', keen: 0.01 },
  pinpants: { part: 'bottom', genre: 'スラックス', name: '縞のパンツ', cloth: '紺地に白の細い縞', price: 9_800, dye: '#26304e', print: 'pin', from: 'three', yen: 0.04 },
  olive: { part: 'bottom', genre: 'カジュアル', name: 'オリーブのパンツ', cloth: 'くすんだ緑の綿', price: 6_200, dye: '#6a7048', from: 'tweed', guard: 0.02 },
  slimslacks: { part: 'bottom', genre: 'スラックス', name: 'スリムスラックス', cloth: '黒の毛織り。折り目の立つ細身', price: 9_800, dye: '#24252d', from: 'suit', width: 0.74, speed: 0.04 },
  greyslim: { part: 'bottom', genre: 'スラックス', name: '灰のスリムスラックス', cloth: '明るい灰の毛織り。細身', price: 9_800, dye: '#8d929b', from: 'suit', width: 0.74, speed: 0.02, yen: 0.02 },
  wideslacks: { part: 'bottom', genre: 'スラックス', name: 'ワイドスラックス', cloth: '黒の毛織り。腰からまっすぐ太い', price: 11_800, dye: '#282932', from: 'tweed', width: 1.28, hp: 14 },
  beigewide: { part: 'bottom', genre: 'スラックス', name: '砂色のワイドスラックス', cloth: 'とろみのある砂色。太めに落ちる', price: 11_800, dye: '#c9b596', from: 'tweed', width: 1.28, hp: 8, exp: 0.02 },
  checkslacks: { part: 'bottom', genre: 'スラックス', name: '格子のスラックス', cloth: '灰の細かい格子', price: 10_800, dye: '#868b95', print: 'check', from: 'blazer', yen: 0.03, exp: 0.01 },
  cargopants: { part: 'bottom', genre: 'カーゴ', name: 'カーゴパンツ', cloth: 'くすんだ緑。太ももに大きなポケット', price: 9_200, dye: '#5f6746', from: 'tweed', width: 1.12, cargo: true, guard: 0.03, hp: 4 },
  blackcargo: { part: 'bottom', genre: 'カーゴ', name: '黒のカーゴパンツ', cloth: '黒の綿。太ももに大きなポケット', price: 9_200, dye: '#25262d', from: 'tweed', width: 1.12, cargo: true, guard: 0.02, power: 0.01 },
  widejeans: { part: 'bottom', genre: 'デニム', name: 'ワイドジーンズ', cloth: '色の落ちた藍。太い形', price: 8_800, dye: '#6d8db4', print: 'denim', from: 'tweed', width: 1.25, hp: 10 },
  // --- スカート ---
  tight: { part: 'bottom', genre: 'きれいめ', name: 'タイトスカート', cloth: '黒。ひざ上のまっすぐな形', price: 7_800, dye: '#25262e', skirt: { long: 0.42, flare: -0.01, tights: '#3a3034' }, keen: 0.02 },
  pleats: { part: 'bottom', genre: 'プリーツ', name: 'プリーツスカート', cloth: '紺のひだ。よく揺れる', price: 8_800, dye: '#2b3a60', skirt: { long: 0.36, flare: 0.08, pleat: [20, 0.011], tights: '#22222a' }, speed: 0.03 },
  checkpleats: { part: 'bottom', genre: 'プリーツ', name: 'チェックのプリーツ', cloth: '赤い格子のひだ', price: 9_800, dye: '#9c3a3c', print: 'tartan', skirt: { long: 0.34, flare: 0.08, pleat: [20, 0.011], tights: '#22222a' }, exp: 0.04 },
  flare: { part: 'bottom', genre: 'フレア', name: 'フレアスカート', cloth: '生成り。ふわりと広がる', price: 8_200, dye: '#e6dac2', skirt: { long: 0.46, flare: 0.14, pleat: [9, 0.016], tights: '#e2b79c' }, hp: 8, start: 3 },
  mini: { part: 'bottom', genre: 'ミニ', name: 'デニムのミニ', cloth: '短い藍のスカート', price: 6_800, dye: '#44689a', print: 'denim', skirt: { long: 0.28, flare: 0.03, tights: '#2a2a34' }, speed: 0.03 },
  longskirt: { part: 'bottom', genre: 'ロング', name: 'ロングスカート', cloth: '深緑。くるぶしの上まで', price: 10_800, dye: '#33564a', skirt: { long: 0.68, flare: 0.1, pleat: [12, 0.014], tights: '#2a2a30' }, hp: 14 },
  leatherskirt: { part: 'bottom', genre: 'ミニ', name: 'レザースカート', cloth: '黒い革。短く硬い', price: 16_800, dye: '#1f1f25', print: 'leather', skirt: { long: 0.32, flare: 0.02, tights: '#26222a' }, power: 0.03 },
  tiered: { part: 'bottom', genre: 'フレア', name: 'ティアードスカート', cloth: '桜色の3段フリル', price: 12_800, dye: '#e3aab6', skirt: { long: 0.42, flare: 0.15, pleat: [16, 0.012], tier: 3, tights: '#f0ece6' }, start: 6 },
  flower: { part: 'bottom', genre: 'フレア', name: '花柄のスカート', cloth: '紺地に小さな花', price: 11_800, dye: '#2c3558', print: 'flower', skirt: { long: 0.5, flare: 0.12, pleat: [10, 0.013], tights: '#e2b79c' }, yen: 0.05 },
  dotted: { part: 'bottom', genre: 'フレア', name: '水玉のスカート', cloth: '黒地に白い水玉', price: 9_200, dye: '#24242c', print: 'dot', skirt: { long: 0.4, flare: 0.12, pleat: [12, 0.012], tights: '#e2b79c' }, keen: 0.01, speed: 0.01 },
  // --- 頭と顔 ---
  glasses: { part: 'face', genre: 'めがね', name: '黒縁めがね', cloth: '太い黒の四角', price: 4_800, dye: '#1c1c22', exp: 0.04 },
  silver: { part: 'face', genre: 'めがね', name: '銀縁めがね', cloth: '細い銀の丸', price: 6_800, dye: '#b9c0c8', keen: 0.02 },
  shades: { part: 'face', genre: 'めがね', name: 'サングラス', cloth: '黒いレンズ', price: 9_800, dye: '#121216', power: 0.03 },
  redglasses: { part: 'face', genre: 'めがね', name: '赤縁めがね', cloth: '赤い楕円', price: 5_800, dye: '#a82832', exp: 0.02, keen: 0.01 },
  phones: { part: 'face', genre: '頭の飾り', name: 'ヘッドホン', cloth: '白い大きな耳あて', price: 12_800, dye: '#c6ccd6', dye2: '#3c78b8', speed: 0.03 },
  catears: { part: 'face', genre: '頭の飾り', name: '猫耳', cloth: 'もちゃとおそろいのきなこ色', price: 8_800, dye: '#e0b27a', dye2: '#f4b8b4', start: 8 },
  ribbon: { part: 'face', genre: '頭の飾り', name: '赤いリボン', cloth: '頭の横に大きな蝶結び', price: 3_800, dye: '#b8283a', hp: 6 },
  flowerpin: { part: 'face', genre: '頭の飾り', name: '花の髪飾り', cloth: '白い花を3つ', price: 5_200, dye: '#f6f2ec', dye2: '#e8b84a', hp: 4, exp: 0.02 },
  minihat: { part: 'face', genre: '帽子', name: 'ミニハット', cloth: '斜めにのせた黒い帽子', price: 9_800, dye: '#1e1e26', dye2: '#a82832', yen: 0.05 },
  beret: { part: 'face', genre: '帽子', name: 'ベレー帽', cloth: 'えんじの丸い帽子', price: 6_800, dye: '#7a2436', hp: 6, start: 3 },
  // --- 首もと ---
  redtie: { part: 'neck', genre: 'ネクタイ', name: '赤いネクタイ', cloth: '無地の朱', price: 3_800, dye: '#b02430', power: 0.02 },
  goldtie: { part: 'neck', genre: 'ネクタイ', name: '金のネクタイ', cloth: '光る金茶', price: 9_800, dye: '#c49a3c', yen: 0.06 },
  blacktie: { part: 'neck', genre: 'ネクタイ', name: '黒いネクタイ', cloth: '無地の黒', price: 3_800, dye: '#1a1a20', keen: 0.01 },
  bow: { part: 'neck', genre: 'ネクタイ', name: '蝶ネクタイ', cloth: '黒の蝶結び', price: 4_800, dye: '#1a1a20', start: 5 },
  redbow: { part: 'neck', genre: 'ネクタイ', name: '赤い蝶ネクタイ', cloth: '声は変わらない', price: 5_200, dye: '#c02434', exp: 0.03 },
  scarf: { part: 'neck', genre: 'マフラー', name: '赤いマフラー', cloth: '毛糸の朱。片方を前に垂らす', price: 6_800, dye: '#b8323a', hp: 10 },
  whitescarf: { part: 'neck', genre: 'マフラー', name: '白いマフラー', cloth: '毛糸の白', price: 6_800, dye: '#eceae4', guard: 0.02 },
  chain: { part: 'neck', genre: '首飾り', name: '銀の首飾り', cloth: '細い鎖に青い石', price: 14_800, dye: '#c4ccd4', dye2: '#3c7ac8', keen: 0.02 },
  // --- 小物 ---
  watch: { part: 'hand', genre: '腕', name: '腕時計', cloth: '銀の文字盤に黒い革', price: 19_800, dye: '#c8ced6', dye2: '#22222a', speed: 0.02 },
  goldwatch: { part: 'hand', genre: '腕', name: '金の腕時計', cloth: '全部が金', price: 58_000, dye: '#d8ac48', dye2: '#d8ac48', yen: 0.12 },
  bangle: { part: 'hand', genre: '腕', name: '銀の腕輪', cloth: '両手首に太い輪', price: 8_800, dye: '#bcc4cc', power: 0.02 },
  band: { part: 'hand', genre: '腕', name: '赤い腕章', cloth: '左腕に巻く', price: 3_200, dye: '#b8283a', dye2: '#f4f2ec', start: 4 },
  pack: { part: 'hand', genre: 'かばん', name: 'リュック', cloth: '黒い四角。よく入る', price: 11_800, dye: '#2a2c34', dye2: '#8a929c', hp: 12 },
  sling: { part: 'hand', genre: 'かばん', name: 'ななめ掛けかばん', cloth: '茶色の革。小ぶり', price: 9_800, dye: '#7a4c2c', dye2: '#d0a85c', hp: 6, yen: 0.03 },
});
export type WearId = keyof typeof WEAR;
export const garment = (id: WearId): Garment => WEAR[id];
export const WEAR_IDS = Object.keys(WEAR) as WearId[];
export const isWear = (id: string): id is WearId => id in WEAR;
/** 一式の値段 */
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
export type ShelfId = 'set' | 'top' | 'pants' | 'skirt' | 'acc';
export const SHELVES: Record<ShelfId, string> = {
  set: '一式',
  top: '上着',
  pants: 'パンツ',
  skirt: 'スカート',
  acc: '飾り',
};
export const SHELF_IDS = Object.keys(SHELVES) as ShelfId[];
export const shelfOf = (id: WearId): ShelfId => {
  const g = garment(id);
  return g.part === 'top' ? 'top' : g.part !== 'bottom' ? 'acc' : g.skirt ? 'skirt' : 'pants';
};

/** 持っている服と、いま重ねている部位 */
export interface Closet {
  sets: OutfitId[];
  items: WearId[];
  on: Partial<Record<PartId, WearId>>;
}
export const freshCloset = (outfit: OutfitId): Closet => ({
  sets: [...new Set<OutfitId>(['suit', outfit])],
  items: [],
  on: {},
});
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
      exp: outfit === 'knit' ? o.value - 1 : 0,
    };
  for (const p of PART_IDS) {
    const id = on[p];
    if (id) for (const k of GAIN_IDS) t[k] += garment(id)[k] ?? 0;
  }
  return t;
}
export const GAIN_IDS = ['hp', 'speed', 'power', 'guard', 'keen', 'start', 'yen', 'exp'] as const;
const LABEL: Record<(typeof GAIN_IDS)[number], [string, boolean]> = {
  hp: ['体力', false],
  speed: ['足の速さ', true],
  power: ['威力', true],
  guard: ['受けるダメージ', true],
  keen: ['会心', true],
  start: ['開始時のやる気', false],
  yen: ['喧嘩のお金', true],
  exp: ['経験値', true],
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
export { OUTFIT_IDS };
