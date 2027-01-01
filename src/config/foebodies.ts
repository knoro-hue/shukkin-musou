/**
 * 名のある敵の、近くで見せるモデル（public/foes、作り方は tools/vrm/foe.py）。
 * own は元のモデルの衣装のまま、own でなければ頭だけを載せ、体には仕立てた服（tools/people/cast.py の同じ id）を着せる。
 * 遠くでは src/people の軽い姿になるので、髪と目の色を cast.py とそろえること
 */
export interface FoeBody {
  file: 'darkness' | 'vita' | 'fumi' | 'male' | 'b' | 'c';
  own?: boolean;
  hair?: string;
  eye?: string;
}
export const FOE_BODIES: Record<string, FoeBody> = {
  // 黒幕とプレジデント
  mido: { file: 'c', hair: '#2a2438', eye: '#b070ff' },
  hiruma: { file: 'male', hair: '#e8c060', eye: '#a03020' },
  hiruma2: { file: 'male', hair: '#e8c060', eye: '#a03020' },
  president: { file: 'c', hair: '#d8dce8', eye: '#c02030' },
  // エグゼクティブ・オフィサー
  M: { file: 'fumi', hair: '#c9a050', eye: '#3060c0' },
  C: { file: 'darkness', own: true },
  G: { file: 'male', hair: '#f07818', eye: '#30a060' },
  // リーダー
  kawabe: { file: 'fumi', hair: '#9aa4b4', eye: '#5080c0' },
  noguchi: { file: 'male', hair: '#c03028', eye: '#f0a020' },
  iiboshi: { file: 'fumi', hair: '#7a4ac0', eye: '#e0a030' },
  nagashima: { file: 'male', hair: '#1f4a50', eye: '#40c0b0' },
  morishita: { file: 'b', own: true },
  // ジョーカー（2人目は、名前で見分ける）
  joker: { file: 'vita' },
  joker2: { file: 'c', hair: '#e8e8f0', eye: '#40ff90' },
  // 街のチンピラの、名のある人たち
  smoke: { file: 'c', own: true },
  champ: { file: 'male', own: true },
  film: { file: 'fumi', own: true },
};
