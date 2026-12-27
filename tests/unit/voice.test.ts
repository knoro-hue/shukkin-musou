import { afterEach, describe, expect, it, vi } from 'vitest';
import FILES from 'virtual:voices';
import { filesOf, VoiceController } from '../../src/audio/voice';
import { ARTES } from '../../src/config/artes';
import { BOSS_ORDER } from '../../src/config/bosses';
import { VERSES } from '../../src/config/esper';
import { HERO_IDS } from '../../src/config/heroes';
import { STYLES } from '../../src/config/moves';
import { JOKER, RIVALS } from '../../src/config/rivals';
import { SPECIALS } from '../../src/config/specials';
import { LINES, lineOf, NAMED } from '../../src/config/voice';

const FOES = [...RIVALS.map((r) => r.id), ...BOSS_ORDER, JOKER.id, 'hiruma', 'mido'];

/** 音の装置の代わり。鳴らし始めた音と、つないだ先だけを覚える */
function rig() {
  const node = (kind: string) => {
    const n = {
      kind,
      to: [] as unknown[],
      gain: { value: 1, setTargetAtTime: vi.fn() },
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
  v.attach(ctx as unknown as AudioContext, node('out') as unknown as AudioNode);
  /** その音が響きの通り道へも送られているか */
  const wet = (n: (typeof played)[0]) =>
    (n.to[0] as typeof n).to.some((o) => (o as typeof n).to.some((q) => (q as typeof n).kind === 'hall'));
  return { v, ctx, played, got, wet };
}
afterEach(() => vi.unstubAllGlobals());

describe('声', () => {
  it('主人公は全員、攻撃・締め・被弾・必殺技の声がある', () => {
    for (const id of HERO_IDS)
      for (const k of ['atk', 'end', 'hurt', 'special-fists-1', 'arte-fists'])
        expect(filesOf(id, k).length, `${id} ${k}`).toBeGreaterThan(0);
  });
  it('強敵は全員、大技・崩れ・倒れの声がある', () => {
    for (const id of FOES)
      for (const k of ['big', 'hurt', 'down']) expect(filesOf(id, k).length, `${id} ${k}`).toBeGreaterThan(0);
  });
  it('置いてある音源は、どれも知っている人物と鍵の名前になっている', () => {
    const who = new Set<string>([...HERO_IDS, ...FOES]),
      keys = new Set([...NAMED.values(), 'grand-1', 'grand-2']);
    VERSES.forEach((_, i) => keys.add(`chant-${i + 1}`).add(`release-${i + 1}`));
    for (const [id, L] of Object.entries(FILES)) {
      expect(who.has(id), id).toBe(true);
      for (const f of Object.keys(L)) {
        const base = f.replace(/-\d+$/, '');
        expect(f in LINES || base in LINES || keys.has(f) || keys.has(base), `${id}/${f}`).toBe(true);
      }
    }
  });
  it('技・必殺技・奥義の名前は、1つずつ別の鍵になる', () => {
    const names = [
      ...Object.values(STYLES).flatMap((s) => s.techs.map((m) => m.name)),
      ...Object.values(SPECIALS).flatMap((L) => L.map((d) => d.name)),
      ...Object.values(ARTES).map((d) => d.name),
    ];
    expect(names.filter((n) => !NAMED.has(n))).toEqual([]);
    expect(new Set(NAMED.values()).size).toBe(NAMED.size);
    for (const k of NAMED.values()) expect(lineOf(k).slot, k).toBe(k.startsWith('tech') ? 'line' : 'cutin');
  });
  it('番号違いは同じ鍵の別の言い方。別の技の声は混ざらない', () => {
    const all = { a: { 'atk-1': 'x', 'atk-2': 'x', special: 'x', 'tech-bow-1': 'x', 'tech-bow-10': 'x' } };
    expect(filesOf('a', 'atk', all)).toEqual(['atk-1', 'atk-2']);
    expect(filesOf('a', 'end', all)).toEqual(['atk-1', 'atk-2']);
    expect(filesOf('a', 'special-bow-2', all)).toEqual(['special']);
    expect(filesOf('a', 'tech-bow-1', all)).toEqual(['tech-bow-1']);
    expect(filesOf('a', 'win', all)).toEqual([]);
    expect(filesOf('b', 'atk', all)).toEqual([]);
  });
  it('先に読み込み、置いていない声は取りに行かず、何も鳴らさない', async () => {
    const { v, played, got } = rig();
    await v.load('hayase', true);
    expect(got).toHaveBeenCalledTimes(Object.keys(FILES.hayase).length);
    expect(v.say('hayase', 'win-none')).toBe(false);
    expect(v.say('nobody', 'atk')).toBe(false);
    expect(v.say(undefined, 'atk')).toBe(false);
    expect(played).toHaveLength(0);
    expect(v.say('hayase', 'atk')).toBe(true);
    expect(played).toHaveLength(1);
    expect(got).toHaveBeenCalledTimes(Object.keys(FILES.hayase).length);
  });
  it('読めない音源があっても止まらず、残りは鳴る', async () => {
    const { v, played, got } = rig();
    got.mockImplementation(async (url) => ({ ok: !url.includes('atk'), arrayBuffer: async () => new ArrayBuffer(8) }));
    await v.load('hayase', true);
    expect(v.say('hayase', 'atk')).toBe(false);
    expect(v.say('hayase', 'hurt')).toBe(true);
    expect(played).toHaveLength(1);
  });
  it('掛け声は乾いた音、必殺技は響きつき。セリフの間は掛け声を出さない', async () => {
    const { v, ctx, played, wet } = rig();
    await v.load('hayase', true);
    v.say('hayase', 'atk');
    expect(wet(played[0])).toBe(false);
    ctx.currentTime = 0.1;
    const name = SPECIALS.fists[0].name;
    expect(v.say('hayase', name)).toBe(true);
    expect(wet(played[1])).toBe(true);
    expect(played[0].stop).toHaveBeenCalled();
    ctx.currentTime = 0.5;
    expect(v.say('hayase', 'hurt')).toBe(false);
    ctx.currentTime = 2;
    expect(v.say('hayase', 'hurt')).toBe(true);
  });
  it('決め台詞は詠唱より優先し、その間は掛け声も詠唱も割り込まない', async () => {
    const { v, ctx, played, wet } = rig(),
      was = FILES.hayase;
    FILES.hayase = { ...was, 'chant-1': 'chant-1.mp3', 'release-1': 'release-1.mp3' };
    await v.load('hayase', true);
    expect(v.say('hayase', 'chant-1')).toBe(true);
    ctx.currentTime = 0.2;
    expect(v.say('hayase', 'atk')).toBe(false);
    expect(v.say('hayase', 'release-1')).toBe(true);
    expect(played[0].stop).toHaveBeenCalled();
    expect(wet(played[1])).toBe(true);
    ctx.currentTime = 0.4;
    expect([v.say('hayase', 'chant-1'), v.say('hayase', 'hurt')]).toEqual([false, false]);
    FILES.hayase = was;
  });
  it('オフにすると、鳴っている声を止め、次も鳴らさない', async () => {
    const { v, played } = rig();
    await v.load('hayase', true);
    v.say('hayase', 'atk');
    v.on = false;
    expect(played[0].stop).toHaveBeenCalled();
    expect(v.say('hayase', 'atk')).toBe(false);
  });
});
