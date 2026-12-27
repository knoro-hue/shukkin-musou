import { afterEach, describe, expect, it, vi } from 'vitest';
import FILES from 'virtual:voices';
import { filesOf, VoiceController } from '../../src/audio/voice';
import { ARTES } from '../../src/config/artes';
import { BOSS_ORDER } from '../../src/config/bosses';
import { VERSES } from '../../src/config/verses';
import { HERO_IDS } from '../../src/config/heroes';
import { JOKER, RIVALS } from '../../src/config/rivals';
import { UNITS } from '../../src/config/units';
import { SPECIALS } from '../../src/config/specials';
import { CROWD, LINES, lineOf, NAMED, type Bus } from '../../src/config/voice';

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
  it('主人公は全員、全ての武器の詠唱・決め台詞・必殺技・奥義と、掛け声・勝利の声がある', () => {
    const keys = [...NAMED.values(), 'arte-psy-cry', 'atk', 'end', 'hurt', 'win'];
    for (const [arm, L] of Object.entries(VERSES)) {
      expect(L).toHaveLength(3);
      L.forEach((_, i) => keys.push(`chant-${arm}-${i + 1}`, `release-${arm}-${i + 1}`));
    }
    for (const id of HERO_IDS) for (const k of keys) expect(filesOf(id, k).length, `${id} ${k}`).toBeGreaterThan(0);
  });
  it('強敵は全員、大技・崩れ・倒れの声がある', () => {
    for (const id of FOES)
      for (const k of ['big', 'hurt', 'down']) expect(filesOf(id, k).length, `${id} ${k}`).toBeGreaterThan(0);
  });
  it('置いてある音源は、どれも知っている人物と鍵の名前で、武器ごとの束に分かれている', () => {
    const who = new Set<string>([...HERO_IDS, ...FOES]),
      keys = new Set([...NAMED.values(), 'arte-psy-cry']);
    for (const [arm, L] of Object.entries(VERSES))
      L.forEach((_, i) => keys.add(`chant-${arm}-${i + 1}`).add(`release-${arm}-${i + 1}`));
    for (const [id, packs] of Object.entries(FILES)) {
      expect(who.has(id), id).toBe(true);
      for (const [arm, p] of Object.entries(packs))
        for (const f of Object.keys(p.clips)) {
          expect(f.replace(/-\d+$/, '') in LINES || keys.has(f), `${id}/${f}`).toBe(true);
          if (arm) expect(f, `${id}/${f}`).toContain(`-${arm}`);
        }
    }
  });
  it('必殺技・奥義の名前は、1つずつ別の鍵になり、カットインの声として鳴る', () => {
    expect(NAMED.size).toBe(Object.keys(SPECIALS).length + Object.keys(ARTES).length + Object.keys(UNITS).length);
    expect(new Set(NAMED.values()).size).toBe(NAMED.size);
    for (const k of NAMED.values()) expect(lineOf(k).slot, k).toBe('cutin');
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
    await v.equip('hayase', 'psy');
    expect(got).toHaveBeenCalledTimes(2);
    expect(v.say('hayase', 'none')).toBe(0);
    expect(v.say('nobody', 'atk')).toBe(0);
    expect(v.say(undefined, 'atk')).toBe(0);
    expect(played).toHaveLength(0);
    expect(v.say('hayase', 'atk')).toBeGreaterThan(0);
    expect(v.say('hayase', 'chant-psy-1')).toBeGreaterThan(0);
    expect(played).toHaveLength(2);
    expect(got).toHaveBeenCalledTimes(2);
    // 武器を替えると、前の武器の声だけを手放す
    await v.equip('hayase', 'rulers');
    expect(got).toHaveBeenCalledTimes(3);
  });
  it('通信が切れていても止まらず、無音で進む', async () => {
    const { v, played, got } = rig();
    got.mockImplementation(async () => ({ ok: false, arrayBuffer: async () => new ArrayBuffer(8) }));
    await v.equip('hayase', 'psy');
    expect(v.say('hayase', 'atk')).toBe(0);
    expect(played).toHaveLength(0);
  });
  it('掛け声は VOICE へ乾いた音で、詠唱と決め台詞は CUTIN_VOICE へ響きつきで流れる', async () => {
    const { v, ctx, played, wet, via } = rig();
    await v.equip('hayase', 'fists');
    v.say('hayase', 'atk');
    ctx.currentTime = 0.1;
    expect(v.say('hayase', SPECIALS.fists.name)).toBeGreaterThan(0);
    expect([wet(played[0]), via(played[0])]).toEqual([false, ['VOICE']]);
    expect([wet(played[1]), via(played[1])]).toEqual([true, ['CUTIN_VOICE']]);
    expect(played[0].stop).toHaveBeenCalled();
    ctx.currentTime = 0.5;
    expect(v.say('hayase', 'hurt')).toBe(0);
    ctx.currentTime = 2;
    expect(v.say('hayase', 'hurt')).toBeGreaterThan(0);
  });
  it('決め台詞は詠唱より優先し、その間は掛け声も詠唱も割り込まない', async () => {
    const { v, ctx, played, wet } = rig();
    await v.equip('hayase', 'psy');
    expect(v.say('hayase', 'chant-psy-1')).toBeGreaterThan(0);
    ctx.currentTime = 0.2;
    expect(v.say('hayase', 'atk')).toBe(0);
    expect(v.say('hayase', 'release-psy-1')).toBeGreaterThan(0);
    expect(played[0].stop).toHaveBeenCalled();
    expect(wet(played[1])).toBe(true);
    ctx.currentTime = 0.4;
    expect([v.say('hayase', 'chant-psy-1'), v.say('hayase', 'hurt')]).toEqual([0, 0]);
  });
  it('同じ種類の掛け声は間をあけ、長い声は切り上げ、同じ音源を続けない', async () => {
    const { v, ctx, played } = rig();
    await v.equip('hayase', 'psy');
    expect(v.say('hayase', 'atk')).toBeCloseTo(LINES.atk.max);
    expect(played[0].stop).toHaveBeenCalled();
    ctx.currentTime = 1.5;
    expect(v.say('hayase', 'atk')).toBe(0);
    let was = played[0].buffer;
    for (let i = 1; i < 6; i++) {
      ctx.currentTime = i * LINES.atk.rest + 0.01 * i;
      expect(v.say('hayase', 'atk')).toBeGreaterThan(0);
      expect(played.at(-1)!.buffer).not.toBe(was);
      was = played.at(-1)!.buffer;
    }
  });
  it('同時に鳴る声は上限まで。あふれたら軽い声が譲る', async () => {
    const { v, played } = rig();
    const foes = ['president', 'M', 'C'];
    await Promise.all([v.equip('hayase', 'psy'), ...foes.map((f) => v.load(f))]);
    for (const f of foes) expect(v.say(f, 'hurt')).toBeGreaterThan(0);
    expect(played).toHaveLength(CROWD);
    expect(v.say('hayase', 'atk')).toBe(0);
    expect(v.say('hayase', 'release-psy-1')).toBeGreaterThan(0);
    // 掛け声の長さの上限で1回、譲って1回止められたものが1つだけある
    expect(played.filter((n) => n.stop.mock.calls.length > 1)).toHaveLength(1);
  });
  it('再戦や離脱では全て止め、待っていた声も、敵の声も残さない', async () => {
    const { v, ctx, played, got } = rig();
    await v.equip('hayase', 'psy');
    v.say('hayase', 'chant-psy-1');
    v.say('president', 'big');
    v.release();
    expect(played[0].stop).toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 5));
    expect(played).toHaveLength(1);
    // 止めた直後でも、次の戦いの最初の声は出せる
    expect(v.say('hayase', 'chant-psy-1')).toBeGreaterThan(0);
    const n = got.mock.calls.length;
    ctx.currentTime = 9;
    await v.load('president');
    expect(got.mock.calls.length).toBe(n + 1);
  });
  it('オフにすると、鳴っている声を止め、次も鳴らさない', async () => {
    const { v, played } = rig();
    await v.equip('hayase', 'psy');
    v.say('hayase', 'atk');
    v.on = false;
    expect(played[0].stop).toHaveBeenCalled();
    expect(v.say('hayase', 'atk')).toBe(0);
  });
});
