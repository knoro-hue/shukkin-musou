import { audio } from '../audio/audio';
import { FINALES } from '../config/finales';
import type { MoveDef } from '../config/moves';
import { GRAND } from '../config/turns';
import { dirTo, rand } from '../core/math';
import { finale } from '../render/finale';
import type { Fight } from './fight';
import type { Foe } from './foe';

/** 締めの光が続く長さ（秒）。この間に、multi 回に分けて当てる */
export const showTime = (m: MoveDef) =>
  !m.fx ? 0 : m.fx === 'storm' ? 0.55 : ['pillar', 'bloom', 'end', 'quake', 'wave'].includes(m.fx) ? 0.25 : 0.45;
/** 締めの光が相手に届くまで */
export const showLag = (m: MoveDef) =>
  (m.way === 'stay' ? GRAND.fly : 0) + (m.fx === 'meteor' ? 0.26 : m.fx === 'spear' ? 0.12 : 0);

/** 技の締めの光。技ごとに形を変え、同じ見た目を続けない */
export function showpiece(F: Fight, m: MoveDef, f: Foe) {
  const { p, w } = F,
    B = w.fx.blaze,
    el = p.element,
    foes = m.area === 'all' ? w.living : [f],
    dir = dirTo(p.x, p.z, f.x, f.z),
    far = Math.hypot(f.x - p.x, f.z - p.z),
    y = Math.min(1.7, f.model.height * 0.55),
    along = (d: number, side = 0) => ({
      x: p.x + Math.sin(dir) * d + Math.cos(dir) * side,
      z: p.z + Math.cos(dir) * d - Math.sin(dir) * side,
    }),
    sec = showTime(m);
  switch (m.fx) {
    case 'storm':
      // 四方八方からの斬撃を、少しずつずらして重ねる
      for (let i = 0; i < 12; i++)
        F.later((i / 12) * sec, () => {
          const o = foes[i % foes.length],
            up = y + o.y + rand(-0.35, 0.45);
          B.slash(o.x, up, o.z, rand(0, 6.28), rand(1.5, 2.5), 1.6, rand(-1.5, 1.5), el, 0.3, 0.8);
          B.streak(o.x, up, o.z, rand(3.4, 6), i * 0.85 + rand(-0.2, 0.2), el, 0.26);
          if (i % 3 === 0) audio.sfx('swing');
        });
      F.later(sec, () => B.dome(f.x, y, f.z, 2.6, el, 0.4));
      break;
    case 'spear':
    case 'needle':
    case 'card':
    case 'arrow':
    case 'meteor': {
      const big = m.fx === 'meteor',
        n = big ? 1 : 10,
        shape = m.fx;
      for (let i = 0; i < n; i++)
        F.later(big ? 0 : (i / n) * sec, () => {
          const o = foes[i % foes.length],
            x = o.x + (big ? 0 : rand(-0.9, 0.9)),
            z = o.z + (big ? 0 : rand(-0.9, 0.9)),
            size = big ? 2.4 : shape === 'spear' ? 1.2 : 0.8;
          B.drop(
            shape,
            [x + rand(-2, 2), big ? 9 : 6.5, z + rand(-2, 1)],
            [x, 0.2, z],
            big ? 0.26 : 0.14,
            size,
            el,
            () => {
              B.flare(x, 0.5, z, size, el, 0.18);
              B.sparks(x, 0.3, z, big ? 24 : 6, el, big ? 14 : 8, 1.3);
              if (big) {
                B.slam(x, z, 2.2, el);
                w.fx.addShake(0.5);
                audio.sfx('heavy');
              }
            },
          );
        });
      break;
    }
    case 'bolt':
      for (let i = 0; i < 6; i++)
        F.later((i / 6) * sec, () => {
          const o = foes[i % foes.length],
            x = o.x + rand(-0.6, 0.6),
            z = o.z + rand(-0.6, 0.6);
          B.bolt(x, z, 10, el, 2.2, 0.3);
          B.flare(x, 0.4, z, 1.4, el, 0.16);
          B.sparks(x, 0.2, z, 8, el, 9, 1.2);
          if (i % 2 === 0) audio.sfx('shoot');
        });
      B.crack(f.x, f.z, 1.6, el, 1);
      break;
    case 'beam': {
      const a = along(0.8);
      B.beam(a.x, 1.15, a.z, dir, Math.max(10, far + 5), 0.75, el, sec + 0.25);
      B.flare(a.x, 1.15, a.z, 1.7, el, sec + 0.2);
      B.dome(a.x, 1.15, a.z, 1.6, el, 0.4);
      w.fx.flash = Math.max(w.fx.flash, 0.4);
      audio.sfx('copier');
      break;
    }
    case 'wave':
      // 三日月の刃が、床を走って相手を抜ける
      for (const o of foes) {
        const a = dirTo(p.x, p.z, o.x, o.z),
          d = Math.hypot(o.x - p.x, o.z - p.z) + 1.4,
          lag = m.way === 'stay' ? GRAND.fly : 0.12;
        for (let i = 0; i < 5; i++)
          F.later((i / 4) * lag * (d / Math.max(1, d - 1.4)), () => {
            const k = 0.6 + (d - 0.6) * (i / 4),
              x = p.x + Math.sin(a) * k,
              z = p.z + Math.cos(a) * k;
            B.slash(x, 0.95, z, a, 1.1 + i * 0.22, 1.25, 1.35, el, 0.24, 0.7);
            B.smoke(x, 0.15, z, 3, el, 0.4, 0.7, 1);
          });
      }
      audio.sfx('swingHeavy');
      break;
    case 'quake':
      // 地割れが、足元から相手へ走る
      for (let i = 0; i < 5; i++)
        F.later((i / 5) * (m.way === 'stay' ? GRAND.fly : 0.1), () => {
          const q = along(0.8 + (far - 0.4) * (i / 4), i % 2 ? 0.25 : -0.25);
          B.crack(q.x, q.z, 1.1 + i * 0.15, el, 1.3);
          B.pillar(q.x, q.z, 0.35, 1.8 + i * 0.35, el, 0.4);
          w.fx.debris(q.x, q.z, 0.3, 4, 0xd8ccb8);
        });
      F.later(0.12, () => foes.forEach((o) => B.slam(o.x, o.z, 1.5, el)));
      audio.cue('crack', 0.9);
      break;
    case 'twister':
      B.twister(f.x, f.z, m.area === 'all' ? 2.6 : 1.5, 6, el, sec + 0.35);
      for (let i = 0; i < 5; i++)
        F.later((i / 5) * sec, () => {
          B.slash(f.x, 0.5 + i * 0.4, f.z, i * 1.7, 2.3, 2.8, 0.2, el, 0.34, 0.76);
          B.smoke(f.x, 0.3, f.z, 3, el, 1, 1.2, 4);
        });
      audio.sfx('inhale');
      break;
    case 'pillar':
      B.pillar(f.x, f.z, 1.1, 11, el, 0.9);
      B.circle(f.x, 0, f.z, 2.6, el, 0.8, 3);
      B.sparks(f.x, 0.6, f.z, 30, el, 13, 1.7);
      w.fx.flash = Math.max(w.fx.flash, 0.22);
      break;
    case 'bloom':
      // 内側から花のように弾ける
      for (let i = 0; i < 6; i++) B.streak(f.x, y, f.z, 4.4, (i / 6) * Math.PI, el, 0.34);
      B.flare(f.x, y, f.z, 2.2, el, 0.3);
      B.dome(f.x, y, f.z, 2.1, el, 0.36);
      B.shards(f.x, y, f.z, 34, el, 11);
      break;
    case 'end':
      // 武器ごとの締め。必殺技と同じ形を、小さく出す
      for (const o of foes)
        finale(
          FINALES[p.styleId].kind,
          w.fx,
          { ...along(0.72), y: 1.3 + p.y },
          { x: o.x, y: y + o.y, z: o.z },
          foes.length > 1 ? 1.8 : 2.6,
          el,
          (s, f) => F.later(s, f),
        );
      w.fx.flash = Math.max(w.fx.flash, 0.4);
      w.fx.addShake(0.5);
      audio.sfx('heavy');
      break;
  }
}
