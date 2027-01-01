import type { StyleId } from './moves';

/** 変身の流れと言葉 */
export interface Show {
  /** 構えるときの一言。録音のある、その武器の詠唱から選ぶ */ line: string;
  say: string;
}
export const SHOWS: Record<StyleId, Show> = {
  fists: { line: '裁きの時だ', say: 'chant-fists-2' },
  rulers: {
    line: '夜叉が笑う',
    say: 'chant-rulers-3',
  },
  harisen: { line: '参る', say: 'chant-harisen-1' },
  stapler: {
    line: '舐めるなよ',
    say: 'chant-stapler-3',
  },
  psy: { line: '開け、闇の門', say: 'chant-psy-6' },
};
/**
 * 変身の流れ（秒）。奥から back（m）だけ歩いて来て、walk で立ち止まる。
 * その間、rise から burst にかけて魔法陣が足元から頭の上まで上がり、通り過ぎた所から戦う姿に変わる。
 * arms から grown の間に、魔力が手の中で武器の形になる。構えは、戦いの構えそのもの。言葉を言い終えたら end で戦いが始まる
 */
export const MORPH = {
  back: 2.5,
  rise: 0.3,
  burst: 1.55,
  walk: 1.75,
  arms: 1.7,
  grown: 2.35,
  line: 2.45,
  end: 3.95,
  skip: 0.35,
};
