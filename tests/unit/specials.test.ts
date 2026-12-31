import { KEYS } from '../../src/config/keys';
import { describe, expect, it } from 'vitest';
import { UNITS } from '../../src/config/units';
import { SWINGS } from '../../src/config/swings';
import { ARTES } from '../../src/config/artes';
import { ELEMENTS } from '../../src/config/look';
import { STYLES } from '../../src/config/moves';
import { EsperCastController } from '../../src/battle/esper';
import { CASTS, type CastKey, type CastLine } from '../../src/config/esper';
import { RITES, riteOf } from '../../src/config/rites';
import { lastHit, SPECIALS, totalDamage } from '../../src/config/specials';
import { MOVES, MOVING } from '../../src/render/motion';
import { glyph } from '../../src/ui/glyphs';

const all = [...Object.entries(SPECIALS), ...Object.entries(ARTES)];
describe('奥義', () => {
  it('どの武器にも奥義と最終奥義が1つずつあり、名前が重ならない', () => {
    for (const L of [SPECIALS, ARTES]) expect(Object.keys(L).sort()).toEqual(Object.keys(STYLES).sort());
    expect(new Set(all.map(([, d]) => d.name)).size).toBe(all.length);
  });
  it('決めの一撃は1回で、時間内に終わる', () => {
    for (const [, d] of all) {
      expect(
        d.beats.filter((b) => 'last' in b && b.last),
        d.name,
      ).toHaveLength(1);
      expect(lastHit(d), d.name).toBeLessThan(d.time - 0.3);
      for (const b of d.beats) {
        if (b.do === 'rain') expect(b.t + b.n * b.gap + 0.3, d.name).toBeLessThan(lastHit(d) + 0.35);
        if (b.do === 'realm') expect(b.t + b.sec, d.name).toBeLessThan(d.time);
      }
      // 長く唱える技だけは、放つまでの詠唱の分だけ長い
      expect(d.time).toBeLessThanOrEqual(d.cry ? 7 : 5);
    }
  });
  it('決めの一撃まで、知らない姿勢や逆戻りする姿勢がない', () => {
    for (const [, d] of all)
      for (const [, n] of d.pose)
        expect(
          MOVES.includes(n) || MOVING.has(n) || n.startsWith('swing:') || (n.startsWith('key:') && n.slice(4) in KEYS),
          `${d.name} ${n}`,
        ).toBe(true);
  });
  it('強さの差は小さい', () => {
    for (const d of Object.values(SPECIALS)) {
      expect(totalDamage(d), d.name).toBeGreaterThanOrEqual(100);
      expect(totalDamage(d), d.name).toBeLessThanOrEqual(112);
    }
  });
  it('飛ぶ技は、決めの一撃までに着地する', () => {
    for (const [, d] of all)
      if (d.fly) {
        expect(d.fly.at(-1)![1], d.name).toBe(0);
        expect(d.fly.at(-1)![0], d.name).toBeLessThan(d.time);
      }
  });
  it('時刻は順番に並ぶ', () => {
    for (const [, d] of all)
      for (const L of [d.pose, d.cam, d.fly ?? []] as number[][][])
        for (let i = 1; i < L.length; i++) expect(L[i][0], d.name).toBeGreaterThan(L[i - 1][0]);
  });
  it('光は1つずつ専用で、共通の爆発を使わない', () => {
    const arts = all.map(([, d]) => d.beats.filter((b) => b.do === 'finish')).flat();
    expect(arts.length).toBe(all.length);
    // 重ねる細い光は、使い回さない。中心へ縮んで消える虚空と、黒い龍には重ねない
    const ids = arts.map((b) => b.id).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
    const src = import.meta.glob('/src/**/*.ts', { query: '?raw', import: 'default', eager: true });
    for (const [k, t] of Object.entries(src)) {
      expect(t as string, k).not.toMatch(/spawnExplosion|\.boom\(|do: 'boom'/);
      // 技の光は、足し算の合成と紙吹雪に頼らない
      if (/render\/(blaze|arts|finish\w+|dragon|trail|realm)\.ts$|heroturn\.ts$|special\.ts$/.test(k))
        expect(t as string, k).not.toMatch(/AdditiveBlending|\.papers\(|\.confetti\(/);
      if (/arts\.ts$/.test(k)) expect(t as string, k).not.toMatch(/\.dome\(|\.smoke\(/);
    }
  });
  it('天翔兜割で締める最終奥義は、頂点で0.15秒とどまり、着地した後は振らない', () => {
    const d = ARTES.harisen,
      top = d.fly!.filter((q) => q[1] === Math.max(...d.fly!.map((v) => v[1])));
    expect(top[1][0] - top[0][0]).toBeCloseTo(0.15);
    const land = lastHit(d);
    expect(d.fly!.at(-1)![0]).toBeCloseTo(land);
    const after = d.pose.filter((q) => q[0] > land);
    for (const q of after) expect([q[1], q[3] < 0.1]).toEqual(['swing:down', true]);
  });
  it('双影十字斬は、背後と側面の0.8〜1.2mへ回り込んでから斬る', () => {
    const steps = SPECIALS.rulers.beats.filter((b) => b.do === 'step');
    expect(steps.length).toBeGreaterThanOrEqual(3);
    for (const b of steps) {
      expect(b.r).toBeGreaterThanOrEqual(0.8);
      expect(b.r).toBeLessThanOrEqual(1.2);
      expect(Math.cos(b.a)).toBeLessThan(0);
    }
    // 敵が崩れるのは、0.15秒遅れ
    expect(SPECIALS.rulers.beats.find((b) => b.do === 'finish')).toMatchObject({ late: 0.15 });
  });
});
describe('魔導書の術', () => {
  const psy = STYLES.psy;
  it('動きは2つだけ：片手で放つ術と、両手を合わせてから両手で放つ大魔法', () => {
    for (const m of [psy.attack, ...psy.techs]) {
      const kinds = new Set<string>(m.hits);
      expect([...kinds], m.name).toEqual(['invoke']);
    }
    for (const d of [SPECIALS.psy, ARTES.psy, UNITS.psy])
      expect(new Set(d.pose.map(([, n]) => n)), d.name).toEqual(new Set(['seal', 'pray', 'well', 'unleash']));
  });
  it('ふつうの術は、右を向いて読み、体だけを20〜35度回して、左手だけを伸ばす', () => {
    const { chant, aim, release } = RITES,
      deg = 180 / Math.PI;
    for (const r of [chant, aim, release]) {
      expect(r.veer! * deg).toBeLessThan(-60);
      expect(r.veer! * deg).toBeGreaterThan(-100);
    }
    expect(chant.coil).toBeUndefined();
    for (const r of [aim, release]) {
      expect(r.coil! * deg).toBeGreaterThanOrEqual(20);
      expect(r.coil! * deg).toBeLessThanOrEqual(35);
      // 本を持つ右手は、体のそばに残る
      expect(Math.hypot(...r.R.at)).toBeLessThan(0.8);
    }
    // 左手は、相手の方角（体から見て左）へ伸びる
    const [x, , z] = release.L.at;
    expect(Math.abs(Math.atan2(x, z) + release.veer!) * deg).toBeLessThan(5);
  });
  it('奥義・最終奥義の形は、どれも正面を向く。横を向く角度は、ふつうの術だけが持つ', () => {
    for (const k of ['book', 'seal', 'pray', 'well', 'unleash'] as const) {
      const r = RITES[k];
      expect([r.square, r.veer, r.coil, r.look], k).toEqual([true, undefined, undefined, undefined]);
    }
    for (const k of ['chant', 'aim', 'release'] as const) expect(RITES[k].square, k).toBeUndefined();
  });
  it('時間割の合図は、詠唱 → カットイン → 回頭 → 左手 → 収束 → 溜め → 発動の順に、1度ずつ出る', () => {
    const run = (line: CastLine, step: number) => {
      const out: string[] = [],
        go = new EsperCastController(line, (q) => out.push(q.cue));
      for (let t = 0; t < line.sec; t += step) go.update(t);
      go.update(line.sec);
      expect(go.pose).toBe('release');
      return out;
    };
    const all = [
      'ON_CAST_START',
      'CHANT_VOICE',
      'CUTIN',
      'TORSO_TURN',
      'LEFT_HAND',
      'CONVERGE',
      'HOLD',
      'ON_SPECIAL_RELEASE',
    ];
    // コマ落ちして一度に進んでも、抜けず、増えない
    for (const step of [0.005, 0.25, 2]) expect(run(CASTS.tech, step)).toEqual(all);
    expect(run(CASTS.attack, 0.01)).toEqual(all.filter((c) => c !== 'CHANT_VOICE' && c !== 'CUTIN'));
    // カットインが終わる前に、構えへ移り終える時間がある。溜めは 0.08〜0.15 秒
    const at = (cue: string, L: CastLine = CASTS.tech) => L.keys.find((q) => q.cue === cue)!,
      cut = at('CUTIN'),
      open = cut.at + cut.sec!;
    expect(at('TORSO_TURN').at).toBeGreaterThan(cut.at + 0.2);
    expect(open - at('LEFT_HAND').at).toBeGreaterThanOrEqual(0.5);
    expect(at('CONVERGE').at).toBeCloseTo(open);
    for (const L of Object.values(CASTS)) {
      const still = at('ON_SPECIAL_RELEASE', L).at - at('HOLD', L).at;
      expect(still).toBeGreaterThanOrEqual(0.079);
      expect(still).toBeLessThanOrEqual(0.151);
    }
    for (const L of Object.values(CASTS)) {
      const t = L.keys.map((q) => q.at);
      expect(t).toEqual([...t].sort((a, b) => a - b));
      expect((L.keys.at(-1) as CastKey).socket).toBe('handL');
    }
  });
  it('岩・結晶・隕石など、浮かぶ物を出さない', () => {
    for (const m of psy.techs) expect([undefined, 'orb'], m.name).toContain(m.shot?.kind);
    for (const d of [SPECIALS.psy, ARTES.psy])
      for (const b of d.beats) expect(['press', 'rain', 'swarm'], d.name).not.toContain(b.do);
  });
  it('腕の形は、読む → 詠唱 → 片手の順に移る。奥義の形は、姿勢の名前がそのまま形になる', () => {
    expect([riteOf('mind', 0), riteOf('chant', 0), riteOf('swing:invoke', -0.25), riteOf('swing:invoke', 0)]).toEqual([
      'book',
      'chant',
      'chant',
      'release',
    ]);
    for (const k of ['seal', 'pray', 'well', 'unleash']) expect(riteOf(k, 0)).toBe(k);
  });
});
describe('台本の動き', () => {
  it('奥義と最終奥義の姿勢は、すべて用意された振りを使う', () => {
    for (const d of [...Object.values(SPECIALS), ...Object.values(ARTES)])
      for (const [, name] of d.pose)
        if (name.startsWith('swing:'))
          for (const k of name.slice(6).replace('~', '').split('+'))
            expect(Object.keys(SWINGS), `${d.name} ${k}`).toContain(k);
  });
});
describe('武器ごとの見た目', () => {
  it('属性の色がある', () => expect(Object.keys(ELEMENTS).sort()).toEqual(Object.keys(STYLES).sort()));
  it('弱・強・技・奥義の絵は武器ごとに違い、壊れた数字を含まない', () => {
    for (const k of ['light', 'heavy', 'skill', 'special'] as const) {
      const L = (Object.keys(STYLES) as (keyof typeof STYLES)[]).map((id) => glyph(id, k));
      expect(new Set(L).size).toBe(L.length);
      for (const s of L) expect(s).not.toMatch(/NaN|undefined/);
    }
  });
});

describe('奥義の当たる人数', () => {
  it('拳は両方1人、双刀・太刀・銃は奥義が1人で最終奥義が全員、魔導書は両方全員', () => {
    const of = (d: { area?: string }) => d.area ?? 'all';
    expect(Object.entries(SPECIALS).map(([k, d]) => [k, of(d), of(ARTES[k as keyof typeof ARTES])])).toEqual([
      ['fists', 'one', 'one'],
      ['harisen', 'one', 'all'],
      ['rulers', 'one', 'all'],
      ['stapler', 'one', 'all'],
      ['psy', 'all', 'all'],
    ]);
  });
});
