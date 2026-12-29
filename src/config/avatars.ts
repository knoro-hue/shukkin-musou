/** 用意した3Dモデル（public/models/<id>.vrm）。すべて VRoid 公式の CC0 サンプル */
export const AVATARS = {
  vivi: { name: 'ヴィヴィ', hair: 'ふんわり内巻きのボブ。赤い髪飾り', note: 'ふんわり内巻きの短い髪。森の仕立て服' },
  vita: {
    name: 'ヴィータ',
    hair: '毛先の軽い短髪。機械の耳が付く',
    note: '白い短髪に青の差し色。光る線の入った戦闘服',
  },
  victoria: {
    name: 'ビクトリア',
    hair: '横で高く結んだ長い髪。緑のリボン',
    note: '金からピンクへ変わる、横で結んだ長い髪',
  },
  shino: { name: 'シノ', hair: '前を切りそろえた、腰までの直毛', note: '腰まで届く黒髪。長くなびく' },
  fumiriya: { name: 'フミリヤ', hair: '毛先のはねた、男の子の短髪', note: '毛先のはねた短髪の青年。制服姿' },
  shibu: { name: 'シブ', hair: 'あごの線で切りそろえた髪。星の髪留め', note: '赤紫の切りそろえた髪。夜色の衣装' },
} as const;
/** 髪に付いた飾り（リボン・髪留め・耳）。髪の色を替えても染めない */
export const TRIMS = /^(shibu|shino)-.*HAIR_02|^(victoria|vita|vivi)-.*HAIR_03/;
export type AvatarId = keyof typeof AVATARS;
export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[];
