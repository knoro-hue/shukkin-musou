/** もちゃが吹き出しで言う言葉。はじめて会ったときの1つだけで、声は付けない */
export const WORDS = {
  hello: 'オレはもちゃ。今日から相棒だにゃ。画面の端の三角を押せば、行き先まで自動で歩けるにゃ。',
} as const;
export type WordId = keyof typeof WORDS;

export const GUIDE = {
  /** 吹き出しを出しておく長さ：基本と、1文字ごと */ hold: 2.4,
  perChar: 0.16,
};
