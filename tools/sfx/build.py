"""録音の素材（CC0。出典は CREDITS.md）を重ねて、武器ごとの効果音を1つのMP3にまとめる。
使い方: python3 tools/sfx/build.py 素材のフォルダ public/sfx/pack.mp3 src/audio/cues.ts
素材のフォルダの中は、下の LAYERS に書いた「フォルダ/ファイル」の並び。numpy と ffmpeg が必要"""
import subprocess as sp
import sys

import numpy as np

SRC, OUT, TS = sys.argv[1:4]
R = 44100
rng = np.random.default_rng(7)
cache = {}


def load(f):
    if f not in cache:
        raw = sp.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{f}', '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        cache[f] = np.frombuffer(raw, 'f4').astype('f8')
    return cache[f]


def band(x, lo=0, hi=0):
    """なだらかな低音・高音の切り落とし"""
    s = np.fft.rfft(x, len(x) + 2048)
    f = np.fft.rfftfreq(len(x) + 2048, 1 / R)
    if lo:
        s = s * (f**4 / (f**4 + lo**4))
    if hi:
        s = s * (hi**4 / (f**4 + hi**4))
    return np.fft.irfft(s)[: len(x)]


def layer(f, g=1.0, rate=1.0, at=0.0, lo=0, hi=0, cut=0.0, pre=0.0, back=False, skip=0.0):
    """素材1つ。いちばん大きい瞬間が at 秒（音の基準点からの差）に来るように置く。
    rate は高さと速さ、cut はその瞬間から後ろに残す秒数、pre は前に残す秒数"""
    x = load(f)[int(skip * R):]
    if back:
        x = x[::-1]
    x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    e = np.convolve(x**2, np.ones(441) / 441, 'same')
    p = int(e.argmax())
    a = max(0, p - int((pre or 0.02) * R))
    b = len(x) if not cut else min(len(x), p + int(cut * R))
    y = x[a:b].copy()
    if lo or hi:
        y = band(y, lo, hi)
    n = min(len(y) // 3, int(0.004 * R) if not pre else int(pre * R * 0.6))
    y[:n] *= np.linspace(0, 1, n) ** 1.5
    m = min(len(y) // 2, int(max(0.03, (cut or 0.2) * 0.6) * R))
    y[-m:] *= np.linspace(1, 0, m) ** 1.6
    return y / (np.sqrt(e.max()) + 1e-9) * g, p - a, at


def sub(f0=95, f1=38, sec=0.28, g=1.0, at=0.0):
    """体に響く低音。録音では入りきらない重さを足す"""
    t = np.arange(int(sec * R)) / R
    f = f1 + (f0 - f1) * np.exp(-t * 18)
    return np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-t * 4.2 / sec) * g * 1.3, 0, at


def air(sec=0.26, f=900, g=1.0, at=0.0, wide=1.2):
    """風切り。山なりにふくらんで、音の高さも上がってから下がる"""
    n = int(sec * R)
    k = np.linspace(0, 1, n)
    bell = np.sin(np.pi * k**0.8) ** 2.2
    out = np.zeros(n)
    w = rng.standard_normal(n + 4096)
    for i, c in enumerate((0.7, 1.0, 1.45)):
        z = band(w, f * c / wide, f * c * wide)[:n]
        out += z / (z.std() + 1e-9) * np.exp(-(((k - 0.32 - i * 0.12) / 0.2) ** 2))
    y = out * bell
    return y / (np.abs(y).max() + 1e-9) * g * 1.6, int(n * 0.45), at


IR = rng.standard_normal(int(0.42 * R)) * np.exp(-np.arange(int(0.42 * R)) / R * 11)
IR = band(IR, 260, 5200)
IR /= np.sqrt((IR**2).sum())


def mix(parts, lead, room=0.1, drive=1.5):
    """重ねて、軽くひずませ、場の響きを足す。lead は基準点までの秒数"""
    parts = [q if isinstance(q[0], np.ndarray) else layer(q[0], **q[1]) for q in parts]
    z = int(lead * R)
    n = max(z + int(at * R) - p + len(y) for y, p, at in parts) + int(0.12 * R)
    o = np.zeros(n)
    for y, p, at in parts:
        i = z + int(at * R) - p
        if i < 0:
            y, i = y[-i:], 0
        o[i : i + len(y)] += y
    o = np.tanh(o / (np.abs(o).max() + 1e-9) * drive) / np.tanh(drive)
    wet = np.convolve(o, IR)[: n + int(0.1 * R)]
    o = np.concatenate([o, np.zeros(len(wet) - n)]) + wet * room
    e = np.sqrt(np.convolve(o**2, np.ones(441) / 441, 'same'))
    k = len(e) - np.argmax(e[::-1] > e.max() * 0.012)
    o = o[:k]
    o[-400:] *= np.linspace(1, 0, 400)
    return o


def L(f, **o):
    return (f, o)


HIT = 'hits/x/hits/hit%02d.mp3.flac'
SWING, HITS, BODY = 0.12, 0.012, 'body'
# 種類ごとの大きさ（いちばん大きい所の実効値）
LOUD = {'swing': 0.17, 'big': 0.27, 'hit': 0.33, 'smash': 0.42, 'shot': 0.42, 'cannon': 0.46}
CUES = {}


def cue(name, parts, kind=None, **o):
    k = kind or name.split('.')[1]
    CUES.setdefault(name, []).append((mix(parts, SWING if k in ('swing', 'big') else HITS, **o), LOUD.get(k, 0.3)))


# --- 拳：体の詰まった打撃。乾いた破裂と、低い胴鳴り ---
for r, s in ((1.0, 5), (1.12, 3), (0.9, 9)):
    cue('fists.swing', [L(f'swish/swish-{s}.wav', g=0.8, rate=r), air(0.2, 620, 0.5)])
cue('fists.big', [L('battle/swish_4.wav', g=0.9, rate=0.85), air(0.3, 420, 0.7), L('rpg/cloth-heavy.wav', g=0.4)])
for a, b, r in ((12, 1, 1.0), (17, 8, 1.06), (31, 3, 0.96)):
    cue('fists.hit', [L(HIT % a, g=1, rate=r, cut=0.2), L(f'bfh/bfh1_hit_{b:02d}.ogg', g=0.45, cut=0.08, lo=500), sub(120, 55, 0.14, 0.5)])
for a, b in ((10, 12), (23, 6)):
    cue('fists.smash', [L(HIT % a, g=1, rate=0.86, cut=0.3), L(HIT % 28, g=0.8, rate=0.8, cut=0.3), L(f'bfh/bfh1_hit_{b:02d}.ogg', g=0.5, cut=0.14), L('bang/bang_05.ogg', g=0.35, rate=0.8, cut=0.25), sub(110, 36, 0.4, 0.9)], drive=2.2, room=0.16)

# --- 脚：布と風を引きずる、しなった打撃 ---
for r in (1.0, 1.14, 0.9):
    cue('legs.swing', [L('battle/swish_2.wav', g=0.6, rate=r), L('rpg/cloth.wav', g=0.4, rate=r), air(0.26, 760 * r, 0.6)])
cue('legs.big', [L('battle/swish_3.wav', g=0.9, rate=0.95), air(0.38, 560, 0.8), L('rpg/cloth-heavy.wav', g=0.5)])
for a, r in ((4, 1.05), (5, 1.0), (14, 0.94)):
    cue('legs.hit', [L(HIT % a, g=1, rate=r, cut=0.24), L('mw/wood_hit_07.ogg', g=0.35, rate=r, cut=0.08), sub(130, 50, 0.18, 0.6)])
for a, r in ((25, 0.9), (37, 0.84)):
    cue('legs.smash', [L(HIT % a, g=1, rate=r, cut=0.34), L(HIT % 14, g=0.6, rate=0.9, cut=0.2), L('mw/wood_hammer_01.ogg', g=0.5, rate=0.8, cut=0.14), L('bang/bang_08.ogg', g=0.3, rate=0.8, cut=0.25), sub(105, 36, 0.4, 0.9)], drive=2.2, room=0.16)

# --- 槍：長い柄のうなりと、細く刺さる金属 ---
for r, s in ((1.0, 3), (1.08, 4), (0.92, 7)):
    cue('umbrella.swing', [air(0.3, 520 * r, 0.8), L(f'sw/sword.{s}.ogg', g=0.3, rate=r, cut=0.16, pre=0.06)])
cue('umbrella.big', [L('battle/swish_3.wav', g=0.9, rate=0.8), air(0.4, 400, 0.8), L('sw/sword.10.ogg', g=0.4, rate=0.9, cut=0.3, pre=0.1)])
for a, b, r in ((3, 4, 1.0), (5, 13, 1.06), (6, 9, 0.95)):
    cue('umbrella.hit', [L(f'cl/sword_clash.{a}.ogg', g=0.5, rate=r, cut=0.12), L(f'bfh/bfh1_hit_{b:02d}.ogg', g=0.7, rate=r, cut=0.1), L(HIT % 18, g=0.8, cut=0.16), sub(140, 60, 0.13, 0.4)])
for a, r in ((7, 0.86), (1, 0.8)):
    cue('umbrella.smash', [L(f'cl/sword_clash.{a}.ogg', g=0.6, rate=r, cut=0.4), L(HIT % 13, g=1, rate=0.86, cut=0.3), L('bfh/bfh1_breaking_02.ogg', g=0.45, rate=0.85, cut=0.2), sub(110, 38, 0.36, 0.8)], drive=2, room=0.18)

# --- 双剣：速い刃の擦れと、澄んだ斬れ ---
for r, s in ((1.12, 1), (1.24, 3), (1.0, 2)):
    cue('rulers.swing', [L(f'rpg80/blade_0{s}.ogg', g=0.55, rate=r), L('swish/swish-10.wav', g=0.5, rate=r), air(0.18, 1500 * r, 0.4)])
cue('rulers.big', [L('sw/sword.7.ogg', g=0.6, rate=1.05, cut=0.22, pre=0.1), L('sw/sword.4.ogg', g=0.4, rate=1.2, at=0.05, cut=0.16, pre=0.06), air(0.3, 1000, 0.6)])
for a, b, r in ((2, 10, 1.12), (4, 5, 1.2), (8, 9, 1.04)):
    cue('rulers.hit', [L(f'cl/sword_clash.{a}.ogg', g=0.55, rate=r, cut=0.16), L('rpg80/blade_03.ogg', g=0.4, rate=1.3, cut=0.1), L(f'bfh/bfh1_hit_{b:02d}.ogg', g=0.45, cut=0.08), L(HIT % 17, g=0.6, rate=1.15, cut=0.12)])
for a, r in ((9, 1.0), (10, 0.92)):
    cue('rulers.smash', [L(f'cl/sword_clash.{a}.ogg', g=0.75, rate=r, cut=0.5), L('cl/sword_clash.4.ogg', g=0.5, rate=1.1, at=0.045, cut=0.3), L(HIT % 12, g=0.9, rate=0.92, cut=0.24), sub(120, 44, 0.28, 0.7)], drive=1.9, room=0.2)

# --- 大剣：空気を押しのける重い刃 ---
for r, s in ((0.8, 9), (0.72, 10), (0.86, 7)):
    cue('harisen.swing', [L('battle/swish_3.wav', g=0.8, rate=r), L(f'sw/sword.{s}.ogg', g=0.4, rate=r, cut=0.25, pre=0.1), air(0.36, 420 * r, 0.7)])
cue('harisen.big', [L('battle/swish_3.wav', g=0.9, rate=0.62), air(0.5, 260, 1), L('sw/sword.9.ogg', g=0.5, rate=0.7, cut=0.4, pre=0.16)])
for a, b, r in ((1, 2, 0.78), (6, 3, 0.72), (9, 12, 0.8)):
    cue('harisen.hit', [L(f'cl/sword_clash.{a}.ogg', g=0.5, rate=r, cut=0.22), L(f'bfh/bfh1_hit_{b:02d}.ogg', g=0.5, rate=0.8, cut=0.14), L(HIT % 16, g=0.9, rate=0.9, cut=0.24), sub(110, 42, 0.24, 0.7)])
for a, b in ((7, 1), (3, 5)):
    cue('harisen.smash', [L(f'cl/sword_clash.{a}.ogg', g=0.6, rate=0.62, cut=0.5), L('mw/metal_slam_01.ogg', g=0.8, rate=0.75, cut=0.3), L(HIT % 24, g=0.9, rate=0.8, cut=0.4), L('bfh/bfh1_rock_breaking_01.ogg', g=0.45, rate=0.8, at=0.03, cut=0.5), L(f'bang/cannon_0{b}.ogg', g=0.4, rate=0.75, cut=0.4), sub(95, 30, 0.55, 1.1)], drive=2.4, room=0.22)

# --- 斧：鈍い鉄塊。割れる木と石 ---
for r in (0.7, 0.62, 0.76):
    cue('hammer.swing', [L('battle/swish_4.wav', g=0.9, rate=r), air(0.42, 300 * r + 60, 0.9), L('rpg80/chain_01.ogg', g=0.12, cut=0.12)])
cue('hammer.big', [L('battle/swish_4.wav', g=0.9, rate=0.5), air(0.56, 200, 1.1), L('rpg/cloth-heavy.wav', g=0.4, rate=0.7)])
for a, b, r in ((2, 3, 0.8), (4, 1, 0.86), (6, 4, 0.76)):
    cue('hammer.hit', [L(f'bfh/bfh1_metal_hit_{a:02d}.ogg', g=0.75, rate=r, cut=0.2), L(f'bfh/bfh1_wood_breaking_0{b}.ogg', g=0.4, rate=0.8, cut=0.14), L(HIT % 22, g=1, rate=0.86, cut=0.3), sub(100, 38, 0.3, 0.9)], drive=1.9)
for a, b in ((1, 2), (3, 4)):
    cue('hammer.smash', [L('mw/metal_slam_01.ogg', g=0.9, rate=0.62, cut=0.4), L(HIT % 20, g=1, rate=0.72, cut=0.5), L(f'bfh/bfh1_rock_breaking_0{a}.ogg', g=0.6, rate=0.68, at=0.03, cut=0.6), L(f'bang/cannon_0{b}.ogg', g=0.6, rate=0.62, cut=0.5), sub(85, 26, 0.7, 1.3)], drive=2.6, room=0.24)

# --- 銃：撃鉄、発射、着弾 ---
for f in ('mw/metal_spring_02.ogg', 'mw/keys_03.ogg', 'rpg80/lock_01.ogg'):
    cue('stapler.swing', [L(f, g=0.7, rate=1.1, cut=0.12)])
cue('stapler.big', [L('mw/metal_close_01.ogg', g=0.8, rate=1.1, cut=0.2), L('mw/metal_spring_01.ogg', g=0.4, at=-0.07, cut=0.1)])
for f, r in (('gun/pistol.wav', 1.0), ('gun/pistol.wav', 1.07), ('guns/shotty.wav', 1.1)):
    cue('stapler.shot', [L(f, g=1, rate=r, cut=0.4), L('bang/shot_02.ogg', g=0.7, rate=r, cut=0.14), sub(150, 48, 0.16, 0.7), L('mw/metal_hit_02.ogg', g=0.12, rate=1.3, at=0.17, cut=0.1)], kind='shot', drive=2.4, room=0.24)
for r in (1.0, 0.88):
    cue('stapler.cannon', [L('bang/cannon_01.ogg', g=1, rate=0.8 * r, cut=0.7), L('guns/shotty.wav', g=0.8, rate=0.8 * r, cut=0.5), L('bang/fw_05.ogg', g=0.3, rate=1.2, at=0.05, lo=1200, cut=0.5), sub(120, 30, 0.5, 1.2)], kind='cannon', drive=2.8, room=0.3)
for a, r in ((5, 1.0), (11, 1.1), (10, 0.9)):
    cue('stapler.hit', [L(f'bfh/bfh1_hit_{a:02d}.ogg', g=0.6, rate=r, cut=0.1), L('bfh/bfh1_rock_hit_01.ogg', g=0.5, rate=r), L(HIT % 32, g=0.8, rate=1.1, cut=0.16)])
for a in (3, 6):
    cue('stapler.smash', [L('bfh/bfh1_rock_breaking_03.ogg', g=0.6, rate=0.9, cut=0.4), L(HIT % (19 + a), g=1, rate=0.85, cut=0.4), L('bang/cannon_04.ogg', g=0.6, rate=0.8, cut=0.5), sub(110, 34, 0.4, 1)], drive=2.2, room=0.22)

# --- 札：紙の切れ味と、鈴のような光 ---
for i, r in ((1, 1.2), (2, 1.3), (4, 1.1)):
    cue('cards.swing', [L(f'rpg80/book_0{i}.ogg', g=0.6, rate=r, cut=0.16), L('s100/sfx100v2_air_03.ogg', g=0.35, rate=1.2), air(0.2, 1900, 0.4)])
cue('cards.big', [L('rpg80/book_03.ogg', g=0.7, rate=0.95, cut=0.3), L('s100/sfx100v2_air_02.ogg', g=0.4, rate=1.2, cut=0.3, pre=0.1), air(0.34, 1300, 0.6)])
for a, r in ((2, 1.2), (3, 1.35), (1, 1.1)):
    cue('cards.hit', [L(f'rpg80/blade_0{a}.ogg', g=0.6, rate=r, cut=0.12), L(f'rpg80/item_gem_0{a}.ogg', g=0.25, rate=1.1, cut=0.2), L(HIT % 17, g=0.55, rate=1.25, cut=0.12), L('mw/wood_hit_06.ogg', g=0.3, cut=0.06)])
for a in (1, 4):
    cue('cards.smash', [L('cl/sword_clash.2.ogg', g=0.45, rate=1.1, cut=0.3), L(f'rpg80/item_gem_0{a}.ogg', g=0.35, rate=0.8, cut=0.5), L(HIT % 13, g=0.9, rate=0.9, cut=0.3), L('bfh/bfh1_glass_hit_02.ogg', g=0.3, cut=0.2), sub(120, 42, 0.32, 0.8)], drive=1.9, room=0.24)

# --- 念：空間がたわむ低いうなりと、割れる結晶 ---
for r in (1.0, 1.15, 0.88):
    cue('psy.swing', [L('exp/earth.ogg', g=0.6, rate=1.6 * r, cut=0.2, pre=0.12), air(0.3, 340 * r, 0.7), L('rpg80/spell_02.ogg', g=0.14, rate=r, cut=0.2)])
cue('psy.big', [L('exp/earth.ogg', g=0.8, rate=1.1, cut=0.4, pre=0.14), air(0.46, 220, 0.9), L('exp/freeze.wav', g=0.2, rate=1.2, cut=0.3, pre=0.1)])
for a, r in ((1, 1.0), (2, 0.9), (1, 0.8)):
    cue('psy.hit', [L(f'bfh/bfh1_glass_hit_0{a}.ogg', g=0.3, rate=r, cut=0.16), L('rpg80/spell_01.ogg', g=0.5, rate=r, cut=0.2), L(HIT % 28, g=0.9, rate=r, cut=0.24), sub(150, 45, 0.24, 0.8)])
for a in (3, 5):
    cue('psy.smash', [L(f'bfh/bfh1_glass_breaking_0{a}.ogg', g=0.35, rate=0.8, cut=0.4), L('bang/bang_03.ogg', g=0.8, rate=0.7, cut=0.5), L('exp/earth.ogg', g=0.5, rate=1.2, at=0.1, cut=0.4, pre=0.1), sub(90, 26, 0.7, 1.4)], drive=2.4, room=0.28)

# --- 弓：きしむ弓、弾ける弦、空を裂く矢 ---
for r in (1.0, 1.1, 0.92):
    cue('bow.swing', [L('rpg/cloth-heavy.wav', g=0.35, rate=1.4 * r, cut=0.16), L('rpg80/chain_01.ogg', g=0.06, rate=0.7, cut=0.1), air(0.16, 900 * r, 0.25)])
cue('bow.big', [L('rpg/cloth-heavy.wav', g=0.5, rate=0.8, cut=0.4, pre=0.1), air(0.4, 420, 0.4)])
for r in (1.0, 1.08, 0.93):
    cue('bow.shot', [L('battle/Bow.wav', g=1, rate=r, cut=0.4), air(0.24, 2100 * r, 0.5), sub(190, 70, 0.1, 0.5)], kind='shot', room=0.16)
for a, r in ((5, 1.25), (11, 1.35), (10, 1.15)):
    cue('bow.hit', [L(f'bfh/bfh1_hit_{a:02d}.ogg', g=0.6, rate=r, cut=0.1), L('mw/wood_hit_06.ogg', g=0.7, rate=0.9 * r, cut=0.1), L(HIT % 17, g=0.6, rate=1.1, cut=0.14)])
for a in (1, 4):
    cue('bow.smash', [L('battle/Bow.wav', g=0.5, rate=0.8, cut=0.3), L(HIT % (12 + a), g=1, rate=0.82, cut=0.4), L('mw/wood_hit_06.ogg', g=0.6, rate=0.6, cut=0.2), L('s100/sfx100v2_air_02.ogg', g=0.5, rate=0.8, cut=0.4), sub(130, 36, 0.42, 1)], drive=2.0, room=0.24)

# --- 武器によらない音 ---
O = dict(kind='etc')
for a, r in ((4, 0.95), (5, 1.0), (8, 0.9)):
    cue('guard', [L(f'cl/sword_clash.{a}.ogg', g=0.6, rate=r, cut=0.24), L('mw/metal_hit_01.ogg', g=0.6, rate=0.9, cut=0.12), L(HIT % 18, g=0.5, cut=0.14)], **O)
cue('parry', [L('cl/sword_clash.1.ogg', g=0.9, rate=1.05, cut=0.7), L('cl/sword_clash.9.ogg', g=0.5, rate=1.3, at=0.02, cut=0.5), sub(130, 50, 0.2, 0.5)], room=0.3, **O)
for a, r in ((30, 1.0), (32, 0.92)):
    cue('hurt', [L(HIT % a, g=1, rate=r, cut=0.24), L('rpg/cloth-heavy.wav', g=0.35, cut=0.14), sub(110, 50, 0.2, 0.6)], **O)
for r in (1.0, 1.12):
    cue('dash', [air(0.34, 520 * r, 0.9), L('rpg/cloth.wav', g=0.35, rate=r), L('s100/sfx100v2_footstep_01.ogg', g=0.5, rate=r, at=-0.1, cut=0.08)], kind='swing')
cue('leap', [air(0.44, 380, 0.9), L('rpg/cloth-heavy.wav', g=0.5), L('s100/sfx100v2_footstep_02.ogg', g=0.8, rate=0.8, at=-0.1, cut=0.1)], kind='big')
for r in (1.0, 0.9):
    cue('land', [L('mw/wood_hit_08.ogg', g=0.7, rate=0.8 * r, cut=0.12), L('s100/sfx100v2_footstep_01.ogg', g=0.6, rate=0.8, cut=0.12), L('rpg80/stones_01.ogg', g=0.15, at=0.04, cut=0.2)], **O)
for a, r in ((1, 0.7), (4, 0.62)):
    cue('boom', [L('exp/chunky.mp3', g=1, rate=1.15 * r / 0.66, cut=1.1), L(f'bang/cannon_0{a}.ogg', g=0.6, rate=r, cut=0.5), L('bfh/bfh1_rock_falling_03.ogg', g=0.25, at=0.15, cut=0.6), sub(80, 24, 0.8, 1.2)], kind='cannon', drive=2.6, room=0.3)
cue('crack', [L('bfh/bfh1_rock_breaking_01.ogg', g=0.8, rate=0.8, cut=0.6), L(HIT % 20, g=0.9, rate=0.8, cut=0.3), sub(90, 30, 0.4, 0.9)], kind='smash', room=0.2)
for f in ('bfh/bfh1_breaking_01.ogg', 'bfh/bfh1_metal_falling_02.ogg', 'bfh/bfh1_glass_breaking_01.ogg'):
    cue('smash', [L(f, g=0.8, cut=0.7), L('mw/metal_sheet_01.ogg', g=0.5, cut=0.2), L(HIT % 15, g=0.5, cut=0.2)], kind='hit')
for i in (1, 2, 4):
    cue('coin', [L(f'rpg80/item_coins_0{i}.ogg', g=0.8, cut=0.4)], kind='big', room=0.05)
cue('heal', [L('cure/Cure3.wav', g=0.6), L('cure/Cure5.wav', g=0.4, at=0.1)], kind='big', room=0.3)
cue('draw', [L('rpg/sword-unsheathe2.wav', g=0.8, rate=0.95), L('rpg/cloth.wav', g=0.2)], kind='big', room=0.16)
# 属性：強い一撃に重ねる
E = dict(kind='big', room=0.26)
cue('el.fire', [L('exp/fire.mp3', g=0.9, rate=1.15, cut=1.0, pre=0.03), L('rpg80/spell_fire_06.ogg', g=0.5, cut=0.5)], **E)
cue('el.ice', [L('exp/freeze.wav', g=0.6, rate=1.1, cut=0.7, pre=0.02), L('bfh/bfh1_glass_breaking_02.ogg', g=0.4, cut=0.3)], **E)
cue('el.bolt', [L('bang/fw_02.ogg', g=0.6, rate=1.2, cut=0.6, pre=0.01), L('bang/shot_02.ogg', g=0.8, rate=1.3, lo=900, cut=0.1), L('s100/sfx100v2_thunder_01.ogg', g=0.6, rate=1.4, at=0.06, cut=0.9)], **E)
cue('el.wind', [air(0.7, 700, 1.0), L('s100/sfx100v2_air_02.ogg', g=0.5, cut=0.6, pre=0.05)], **E)
cue('el.earth', [L('bfh/bfh1_rock_falling_01.ogg', g=0.7, rate=0.8, cut=0.8), L('exp/far.wav', g=0.9, rate=1.3, cut=0.8)], **E)
cue('el.light', [L('cure/Cure7.wav', g=0.6, rate=1.1, cut=0.7, pre=0.05), L('rpg80/item_gem_03.ogg', g=0.3, cut=0.4)], **E)

# 先頭の目印（1サンプルの鋭い音）。MP3は端末によって頭の空白の長さが違うので、読んだ側で目印を探して合わせる
MARK = 0.1
buf = [np.zeros(int(MARK * R))]
buf[0] = np.concatenate([buf[0], np.array([0.9, -0.9] * 12), np.zeros(int(0.25 * R))])
pos = len(buf[0])
table = {}
for name, items in CUES.items():
    rows = []
    for y, loud in items:
        e = np.sqrt(np.convolve(y**2, np.ones(2205) / 2205, 'same').max())
        g = min(loud / e, 0.92 / np.abs(y).max())
        rows.append([round(pos / R - MARK, 4), round(len(y) / R, 3)])
        buf += [y * g, np.zeros(int(0.06 * R))]
        pos += len(y) + int(0.06 * R)
    table[name] = rows
x = np.concatenate(buf)
sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', '-map_metadata', '-1', OUT], input=x.astype('f4').tobytes(), check=True)
with open(TS, 'w') as f:
    f.write('/** public/sfx/pack.mp3 の中の位置 [目印からの秒, 長さ]。tools/sfx/build.py が書き出す。手で直さない */\n')
    f.write('export const CUES = {\n')
    for k, v in table.items():
        f.write(f"  '{k}': {v},\n")
    f.write('} satisfies Record<string, [number, number][]>;\nexport type CueId = keyof typeof CUES;\n')
np.save(OUT + '.npy', x.astype('f4')) if len(sys.argv) > 4 else None
print(len(table), '種', sum(map(len, table.values())), '個', round(len(x) / R, 1), '秒')
