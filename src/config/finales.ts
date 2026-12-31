import type { StyleId } from './moves';

/** 奥義・最終奥義で、相手がどう飛ぶか。光の形と止める長さは config/finish.ts */
export interface Finale {
  /** 奥義の間の、空の色 */ dark: number;
  /** 相手の飛び方：押し出す勢いと打ち上げる勢い（m/秒） */ knock: number;
  lift: number;
  /** 自分から見て真横へ飛ばす */ side?: boolean;
  /** 打ち上げた後、床へ叩きつける */ slam?: boolean;
  /** 痺れて、次の番が遅れる */ numb?: boolean;
  /** 締めの後の、ゆっくりの長さ（秒） */ slow: number;
}
export const FINALES: Record<StyleId, Finale> = {
  fists: { dark: 0x5a1a08, knock: 17, lift: 3.4, side: true, slow: 0.6 },
  harisen: { dark: 0x20242c, knock: 7, lift: 4, slow: 0.95 },
  rulers: { dark: 0x2c1460, knock: 8, lift: 5.4, slow: 0.7 },
  stapler: { dark: 0x083c48, knock: 9, lift: 3, slow: 0.5 },
  psy: { dark: 0x2a1a5c, knock: 10, lift: 6.4, slow: 0.7 },
};
