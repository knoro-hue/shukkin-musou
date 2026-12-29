/** 用意した3Dモデル（public/models/<id>.vrm）。すべて VRoid 公式の CC0 サンプル */
export const AVATARS = {
  vivi: { name: 'ヴィヴィ', note: 'ふんわり内巻きの短い髪。森の仕立て服' },
  vita: { name: 'ヴィータ', note: '白い短髪に青の差し色。光る線の入った戦闘服' },
  victoria: { name: 'ビクトリア', note: '金からピンクへ変わる、横で結んだ長い髪' },
  shino: { name: 'シノ', note: '腰まで届く黒髪。長くなびく' },
  fumiriya: { name: 'フミリヤ', note: '毛先のはねた短髪の青年。制服姿' },
  shibu: { name: 'シブ', note: '赤紫の切りそろえた髪。夜色の衣装' },
} as const;
export type AvatarId = keyof typeof AVATARS;
export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[];
