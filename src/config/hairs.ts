/** 毛先の高さ（素材の座標、m）。あごが 1.30、肩が 1.20 あたり。curl は毛先を内へ巻く割合 */
export interface HairCut {
  /** 後ろ */ back: number;
  /** えり足 */ nape: number;
  /** 顔の横 */ side: number;
  curl: number;
}
/** スーツのときの短髪。戦うときは、元のモデルの長い髪になる */
export const SHORT: HairCut = { back: 1.315, nape: 1.285, side: 1.325, curl: 0.42 };
