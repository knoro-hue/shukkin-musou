import { GACHA } from '../config/gacha';
import type { Life } from '../life/life';
import { railGlyph } from './glyphs';

/** いつでも開ける4つの画面。街・会社・自宅で、同じ並びの縦の札にする */
export const RAIL = { arms: '武器', wear: '服装', board: '結晶盤', gacha: '福引' } as const;
export type RailKey = keyof typeof RAIL;
/** 福引を1回は引けるか */
export const canDraw = (l: Life) => l.gems >= GACHA.single;
/** attr は、押した札を見分ける属性の名前。l を渡すと、福引が引けるときに光らせる */
export const railHtml = (attr: 'data-k' | 'data-a', l?: Life) =>
  (Object.keys(RAIL) as RailKey[])
    .map(
      (k) =>
        `<button ${attr}="${attr === 'data-a' ? 'rail-' : ''}${k}"${k === 'gacha' && l && canDraw(l) ? ' class="lit"' : ''}>${railGlyph(k)}<b>${RAIL[k]}</b></button>`,
    )
    .join('');
