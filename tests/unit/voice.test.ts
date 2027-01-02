import { afterEach, describe, expect, it, vi } from 'vitest';
import FILES from 'virtual:voices';
import { filesOf, swayOf, VoiceController } from '../../src/audio/voice';
import { ARTES } from '../../src/config/artes';
import { STYLES, type StyleId } from '../../src/config/moves';
import { RISES } from '../../src/config/flourish';
import { VERSES } from '../../src/config/verses';
import { HERO_IDS } from '../../src/config/heroes';
import { CAT, halted, MOBS, opening, patched, PESTS, provoked, wounded } from '../../src/story/script';
import { PROLOGUE } from '../../src/config/prologue';
import { newLife } from '../../src/life/life';
import type { Ctx } from '../../src/story/types';
import { TEXT } from '../../src/config/dialogue';
import { SPECIALS } from '../../src/config/specials';
import {
  CAST,
  castOf,
  CROWD,
  FOES,
  LINES,
  MEW,
  SCENE,
  lineOf,
  NAMED,
  SWAY,
  voiceKind,
  type Bus,
  type VoiceKind,
} from '../../src/config/voice';

/** 放つ瞬間の技名。始めの一言とは別の音源 */
const CRIES = [...NAMED.values()].map((k) => `${k}-cry`);
const KINDS = Object.keys(FOES) as VoiceKind[];

/** 音の装置の代わり。鳴らし始めた音と、つないだ先だけを覚える */
function rig() {
  const param = (value: number) => ({
    value,
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });
  const node = (kind: string) => {
    const n = {
      kind,
      to: [] as unknown[],
      gain: param(1),
      playbackRate: param(1),
      buffer: null as unknown,
      connect: (o: unknown) => (n.to.push(o), o),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    return n;
  };
  const buf = (_: number, n: number, rate: number) => {
    const d = new Float32Array(n).fill(0.5);
    return { duration: n / rate, sampleRate: rate, getChannelData: () => d };
  };
  const played: ReturnType<typeof node>[] = [];
  const ctx = {
    state: 'running',
    currentTime: 0,
    sampleRate: 8000,
    createGain: () => node('gain'),
    createConvolver: () => node('hall'),
    createBuffer: buf,
    createBufferSource: () => {
      const n = node('source');
      played.push(n);
      return n;
    },
  };
  const got = vi.fn(async (_url: string) => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
  vi.stubGlobal('fetch', got);
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      decodeAudioData = async () => buf(1, 8000, 8000);
    },
  );
  const v = new VoiceController();
  const bus = { BGM: node('BGM'), SFX: node('SFX'), VOICE: node('VOICE'), CUTIN_VOICE: node('CUTIN_VOICE') };
  v.attach(ctx as unknown as AudioContext, bus as unknown as Record<Bus, AudioNode>);
  /** その音がどの通り道へ出るか */
  const via = (n: (typeof played)[0]) => ((n.to[0] as typeof n).to[0] as typeof n).to.map((o) => (o as typeof n).kind);
  /** その音が響きの通り道へも送られているか */
  const wet = (n: (typeof played)[0]) =>
    (n.to[0] as typeof n).to.some((o) => (o as typeof n).to.some((q) => (q as typeof n).kind === 'hall'));
  return { v, ctx, played, got, wet, via };
}
afterEach(() => vi.unstubAllGlobals());

/** 鍵の一覧から、試し用の声の束を作る */
const pack = (...keys: string[]) => ({
  '': { file: 'x.bin', clips: Object.fromEntries(keys.map((k) => [k, [0, 1] as [number, number]])) },
});

describe('声', () => {
  it('主人公は全員、全ての武器の詠唱・決め台詞・奥義・最終奥義と、掛け声・勝利の声がある', () => {
    const keys = [...NAMED.values(), ...CRIES, 'atk', 'end', 'hurt', 'win'];
    for (const [arm, L] of Object.entries(VERSES)) {
      expect(L).toHaveLength(STYLES[arm as StyleId].techs.length);
      L.forEach((_, i) => keys.push(`chant-${arm}-${i + 1}`, `release-${arm}-${i + 1}`));
    }
    RISES.forEach((_, i) => keys.push(`rise-${i + 1}`));
    // 言葉を変えて、まだ録り直していない声。tools/voice/speak.py で書き出したら、ここから消す
    const pending: string[] = [];
    for (const id of HERO_IDS)
      for (const k of keys.filter((q) => !pending.includes(q)))
        expect(filesOf(id, k).length, `${id} ${k}`).toBeGreaterThan(0);
  });
  it('どの技にも、1つずつ違う短い詠唱と決め台詞がある', () => {
    const all = Object.values(VERSES).flat();
    expect(all).toHaveLength(25);
    expect(new Set(all.map((q) => q.chant)).size).toBe(25);
    // 斬る瞬間は黙る技もある
    const said = all.map((q) => q.release).filter(Boolean);
    expect(new Set(said).size).toBe(said.length);
    for (const q of all) expect(Math.max(q.chant.length, q.release.length), q.chant).toBeLessThanOrEqual(12);
  });
  it('敵は種類ごとに、始まり・攻撃・大技・痛手・倒れの台詞と、絡んでくるときの台詞がある', () => {
    for (const id of KINDS)
      for (const [k, L] of Object.entries(FOES[id].lines)) expect(filesOf(id, k), `${id} ${k}`).toHaveLength(L.length);
    for (const p of PESTS) expect(filesOf(p.voice, `meet-${p.id}`), p.id).toHaveLength(1);
    for (const [id, m] of Object.entries(MOBS)) expect(filesOf(m.voice, `meet-${id}`), id).toHaveLength(1);
    for (const p of PESTS) expect(voiceKind(p.id, 'jerk'), p.id).toBe(p.voice);
    for (const [id, m] of Object.entries(MOBS))
      expect(voiceKind(`${id}0`, id === 'tour' ? 'tourist' : 'pack')).toBe(m.voice);
  });
  it('置いてある音源は、どれも知っている人物と鍵の名前で、武器ごとの束に分かれている', () => {
    const who = new Set<string>([...HERO_IDS, ...KINDS, MEW, SCENE]),
      keys = new Set([
        ...NAMED.values(),
        ...CRIES,
        ...[...PESTS.map((p) => p.id), ...Object.keys(MOBS)].map((k) => `meet-${k}`),
      ]);
    for (const [arm, L] of Object.entries(VERSES))
      L.forEach((_, i) => keys.add(`chant-${arm}-${i + 1}`).add(`release-${arm}-${i + 1}`));
    for (const [id, packs] of Object.entries(FILES)) {
      expect(who.has(id), id).toBe(true);
      for (const [arm, p] of Object.entries(packs))
        for (const f of Object.keys(p.clips)) {
          expect(
            f.replace(/-\d+$/, '') in LINES ||
              keys.has(f) ||
              (id === MEW && f.startsWith('tip-')) ||
              (id === SCENE && f.startsWith('say-')),
            `${id}/${f}`,
          ).toBe(true);
          if (arm) expect(f, `${id}/${f}`).toContain(`-${arm}`);
        }
    }
  });
  it('奥義・最終奥義の名前は、1つずつ別の鍵になり、始めの一言は詠唱、放つ瞬間の技名は決め台詞として鳴る', () => {
    expect(NAMED.size).toBe(Object.keys(SPECIALS).length + Object.keys(ARTES).length);
    expect(new Set(NAMED.values()).size).toBe(NAMED.size);
    for (const k of NAMED.values()) expect([lineOf(k).slot, lineOf(`${k}-cry`).slot], k).toEqual(['chant', 'cutin']);
  });
  it('番号違いは同じ鍵の別の言い方。別の声は混ざらない', () => {
    const all = { a: pack('atk-1', 'atk-2', 'chant-gun-1', 'chant-gun-10') };
    expect(filesOf('a', 'atk', all)).toEqual(['atk-1', 'atk-2']);
    expect(filesOf('a', 'end', all)).toEqual(['atk-1', 'atk-2']);
    expect(filesOf('a', 'chant-gun-1', all)).toEqual(['chant-gun-1']);
    expect(filesOf('a', 'win', all)).toEqual([]);
    expect(filesOf('b', 'atk', all)).toEqual([]);
  });
  it('先に束で読み、置いていない声は取りに行かず、何も鳴らさない', async () => {
    const { v, played, got } = rig();
    await v.equip('shino', 'psy');
    expect(got).toHaveBeenCalledTimes(2);
    expect(v.say('shino', 'none')).toBe(0);
    expect(v.say('nobody', 'atk')).toBe(0);
    expect(v.say(undefined, 'atk')).toBe(0);
    expect(played).toHaveLength(0);
    expect(v.say('shino', 'atk')).toBeGreaterThan(0);
    expect(v.say('shino', 'chant-psy-1')).toBeGreaterThan(0);
    expect(played).toHaveLength(2);
    expect(got).toHaveBeenCalledTimes(2);
    // 武器を替えると、前の武器の声だけを手放す
    await v.equip('shino', 'rulers');
    expect(got).toHaveBeenCalledTimes(3);
  });
  it('通信が切れていても止まらず、無音で進む', async () => {
    const { v, played, got } = rig();
    got.mockImplementation(async () => ({ ok: false, arrayBuffer: async () => new ArrayBuffer(8) }));
    await v.equip('shino', 'psy');
    expect(v.say('shino', 'atk')).toBe(0);
    expect(played).toHaveLength(0);
  });
  it('掛け声は VOICE へ乾いた音で、詠唱と決め台詞は CUTIN_VOICE へ響きつきで流れる', async () => {
    const { v, ctx, played, wet, via } = rig();
    await v.equip('shino', 'fists');
    v.say('shino', 'atk');
    ctx.currentTime = 0.1;
    expect(v.say('shino', 'special-fists-cry')).toBeGreaterThan(0);
    expect([wet(played[0]), via(played[0])]).toEqual([false, ['VOICE']]);
    expect([wet(played[1]), via(played[1])]).toEqual([true, ['CUTIN_VOICE']]);
    expect(played[0].stop).toHaveBeenCalled();
    ctx.currentTime = 0.5;
    expect(v.say('shino', 'hurt')).toBe(0);
    ctx.currentTime = 2;
    expect(v.say('shino', 'hurt')).toBeGreaterThan(0);
  });
  it('決め台詞は詠唱より優先し、その間は掛け声も詠唱も割り込まない', async () => {
    const { v, ctx, played, wet } = rig();
    await v.equip('shino', 'psy');
    expect(v.say('shino', 'chant-psy-1')).toBeGreaterThan(0);
    ctx.currentTime = 0.2;
    expect(v.say('shino', 'atk')).toBe(0);
    expect(v.say('shino', 'release-psy-1')).toBeGreaterThan(0);
    expect(played[0].stop).toHaveBeenCalled();
    expect(wet(played[1])).toBe(true);
    ctx.currentTime = 0.4;
    expect([v.say('shino', 'chant-psy-1'), v.say('shino', 'hurt')]).toEqual([0, 0]);
  });
  it('同じ種類の掛け声は間をあけ、長い声は切り上げ、同じ音源を続けない', async () => {
    const { v, ctx, played } = rig();
    await v.equip('shino', 'psy');
    expect(v.say('shino', 'atk')).toBeCloseTo(LINES.atk.max);
    expect(played[0].stop).toHaveBeenCalled();
    ctx.currentTime = 1.5;
    expect(v.say('shino', 'atk')).toBe(0);
    let was = played[0].buffer;
    for (let i = 1; i < 6; i++) {
      ctx.currentTime = i * LINES.atk.rest + 0.01 * i;
      expect(v.say('shino', 'atk')).toBeGreaterThan(0);
      expect(played.at(-1)!.buffer).not.toBe(was);
      was = played.at(-1)!.buffer;
    }
  });
  it('同時に鳴る声は上限まで。あふれたら軽い声が譲る', async () => {
    const { v, played } = rig();
    const foes = ['elder', 'yakara', 'lady'];
    await Promise.all([v.equip('shino', 'psy'), ...foes.map((f) => v.load(f))]);
    for (const f of foes) expect(v.say(f, 'ouch')).toBeGreaterThan(0);
    expect(played).toHaveLength(CROWD);
    expect(v.say('shino', 'atk')).toBe(0);
    expect(v.say('shino', 'release-psy-1')).toBeGreaterThan(0);
    // 敵の声のうち、譲って止められたものが1つだけある
    expect(played.slice(0, foes.length).filter((n) => n.stop.mock.calls.length > 0)).toHaveLength(1);
  });
  it('再戦や離脱では全て止め、待っていた声も、敵の声も残さない', async () => {
    const { v, ctx, played, got } = rig();
    await v.equip('shino', 'psy');
    v.say('shino', 'chant-psy-1');
    v.say('elder', 'big');
    v.release();
    expect(played[0].stop).toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 5));
    expect(played).toHaveLength(1);
    // 止めた直後でも、次の戦いの最初の声は出せる
    expect(v.say('shino', 'chant-psy-1')).toBeGreaterThan(0);
    const n = got.mock.calls.length;
    ctx.currentTime = 9;
    await v.load('elder');
    expect(got.mock.calls.length).toBe(n + 1);
  });
  it('配役は、主人公全員に性別・高さ・大きさがあり、スロットごとに上書きできる', () => {
    for (const id of HERO_IDS) {
      const c = CAST[id];
      expect(['female', 'male'], id).toContain(c.gender);
      expect([typeof c.pitchSemitones, typeof c.gainDb], id).toEqual(['number', 'number']);
    }
    expect(HERO_IDS.filter((id) => CAST[id].gender === 'female')).toEqual(['shino']);
    const all = { a: { ...CAST.shino, pitchSemitones: 1, slots: { shout: { pitchSemitones: 4, gainDb: -2 } } } };
    expect(castOf('a', 'shout', all)).toMatchObject({ pitchSemitones: 4, gainDb: -2, gender: 'female' });
    expect(castOf('a', 'cutin', all).pitchSemitones).toBe(1);
    expect(castOf('nobody', 'cutin', all)).toMatchObject({ pitchSemitones: 0, gainDb: 0 });
  });
  it('詠唱は沈み、決め台詞は上がる。再生の速さで付ける', async () => {
    const { v, ctx, played } = rig();
    await v.equip('shino', 'psy');
    const rate = () => {
      const { setValueAtTime: a, linearRampToValueAtTime: b } = played.at(-1)!.playbackRate;
      return [a.mock.calls[0][0], b.mock.calls[0][0]] as [number, number];
    };
    v.say('shino', 'chant-psy-1');
    const [a0, a1] = rate();
    expect(a1).toBeLessThan(a0);
    ctx.currentTime = 2;
    v.say('shino', 'release-psy-1');
    const [b0, b1] = rate();
    expect(b1).toBeGreaterThan(b0);
  });
  it('同じ音源が続くと、速さを ±3% の中で必ず変える', () => {
    for (let was = -0.03; was <= 0.0301; was += 0.005)
      for (let x = 0; x < 1; x += 0.05) {
        const k = swayOf(was, x);
        expect(Math.abs(k)).toBeLessThanOrEqual(SWAY.again + 1e-9);
        expect(Math.abs(k - was)).toBeGreaterThanOrEqual(SWAY.must - 1e-9);
      }
    expect(Math.abs(swayOf(null, 0.99))).toBeLessThanOrEqual(SWAY.soft);
  });
  it('技が当たる瞬間は、鳴っている決め台詞の響きだけをふくらませる', async () => {
    const { v, ctx, played } = rig();
    await v.equip('shino', 'psy');
    const send = () => (played.at(-1)!.to[0] as (typeof played)[0]).to[1] as (typeof played)[0];
    v.say('shino', 'chant-psy-1');
    const calm = send();
    v.accent();
    expect(calm.gain.setTargetAtTime).not.toHaveBeenCalled();
    ctx.currentTime = 0.2;
    v.say('shino', 'release-psy-1');
    v.accent();
    expect(send().gain.setTargetAtTime).toHaveBeenCalled();
  });
  it('オフにすると、鳴っている声を止め、次も鳴らさない', async () => {
    const { v, played } = rig();
    await v.equip('shino', 'psy');
    v.say('shino', 'atk');
    v.on = false;
    expect(played[0].stop).toHaveBeenCalled();
    expect(v.say('shino', 'atk')).toBe(0);
  });
});
describe('もちゃの声', () => {
  it('手ほどきの6つと、手当ての場面の台詞に、1つずつ声がある。ごはんの鳴き声もある', () => {
    for (const k of Object.keys(TEXT.lesson).filter((k) => k !== 'wrong'))
      expect(filesOf(MEW, `tip-${k}`), k).toHaveLength(1);
    expect(filesOf(MEW, 'tip-meow').length).toBeGreaterThan(0);
  });
  it('冒頭と初日の朝は、主人公ともちゃの台詞のすべてに、1つずつ声がある', () => {
    const c = { life: newLife(1), after: {}, fit: true } as unknown as Ctx,
      said = { [MEW]: 0, [SCENE]: 0 };
    for (const t of [opening(), provoked(c, '', ''), wounded(), halted(), patched()])
      for (let q = t.next(0); !q.done; q = t.next(0)) {
        const s = q.value;
        if (s.k !== 'say' || !s.voice) continue;
        const who = s.who === CAT ? MEW : SCENE;
        said[who]++;
        expect(filesOf(who, s.voice), s.voice).toHaveLength(1);
      }
    for (const p of PROLOGUE.filter((q) => q.text)) expect(filesOf(SCENE, `say-${p.key}`), p.key).toHaveLength(1);
    expect(said).toEqual({ [MEW]: 8, [SCENE]: 6 });
  });
});
