import { canBrew } from '../life/alchemy';
import type { Life } from '../life/life';
import { WARDROBE } from '../config/wear';
import { railGlyph } from './glyphs';

/** いつでも開ける4つの画面。街・会社・自宅で、同じ並びの縦の札にする */
const ALL = { arms: '武器', wear: '服装', board: '結晶盤', brew: '錬金' } as const;
export type RailKey = keyof typeof ALL;
export const RAIL = Object.fromEntries(Object.entries(ALL).filter(([k]) => WARDROBE || k !== 'wear')) as Partial<
  Record<RailKey, string>
>;
/** attr は、押した札を見分ける属性の名前。l を渡すと、武器の枠が空いていて錬金できるときに光らせる */
export const railHtml = (attr: 'data-k' | 'data-a', l?: Life) =>
  (Object.keys(RAIL) as RailKey[])
    .map(
      (k) =>
        `<button ${attr}="${attr === 'data-a' ? 'rail-' : ''}${k}"${k === 'brew' && l && canBrew(l) ? ' class="lit"' : ''}>${railGlyph(k)}<b>${RAIL[k]}</b></button>`,
    )
    .join('');
