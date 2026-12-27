"""配布されている録音から、掛け声を1つずつ切り出して public/voice/<人物>/<鍵>-<番号>.mp3 に書き出す。
使い方: python3 -I tools/voice/build.py <素材フォルダ> public/voice
素材フォルダ: yell/（Male grunt/yelling sounds の wav）、rpg/（RPG Voice Starter Pack の Type 1〜3）、warrior.mp3（Female Warrior Grunts）
出どころと条件は CREDITS.md。書き出す人物のフォルダに自分で置いた別の名前の音源は、消さずに残す"""
import os
import subprocess as sp
import sys

import numpy as np

SRC, OUT = sys.argv[1:3]
R = 44100
Y = lambda *names: [(f'yell/{n}.wav', None) for n in names]
W = lambda *spans: [('warrior.mp3', s) for s in spans]
# 人物: (高さの倍率、鍵ごとの録音)。声の持ち主は1人につき1人に決め、混ぜない（吉田の被弾だけ別の録音）
CAST = {
    'taira': (1, dict(atk=W((0.28, 0.5), (1.03, 1.26), (2.64, 2.9)), end=W((1.72, 2.08), (4.49, 4.84)), special=W((3.45, 4.3)),
                      hurt=[(f'rpg/Type 3/damaged{i}.wav', None) for i in (1, 2, 3)])),
    'hayase': (1, dict(atk=Y('1yell9', '1yell15', '1yell6'), end=Y('1yell10', '1yell5'), special=Y('1yell4', '1yell3'), hurt=Y('1yell7', '1yell14'))),
    'iwakura': (0.94, dict(atk=Y('3yell3', '3yell4', '3grunt4'), end=Y('3yell12', '3yell11'), special=Y('3yell2', '3yell9'), hurt=Y('3grunt1', '3grunt3'))),
    'matoba': (0.97, dict(atk=Y('2yell1', '2yell10'), end=Y('2yell7', '2yell11'), special=Y('2yell3', '2yell8'), hurt=Y('2yell9'))),
    'fumizuki': (1.04, dict(atk=Y('yell12', 'yell13', 'yell7'), end=Y('yell8', 'yell9'), special=Y('yell4', 'yell1'), hurt=Y('yell3', 'yell6'))),
    'president': (0.86, dict(big=Y('yell10', 'yell11'), hurt=Y('yell7'), down=Y('yell2'))),
    'M': (0.92, dict(big=Y('2yell11', '2yell3'), hurt=Y('2yell9'), down=Y('2yell5'))),
    'C': (0.95, dict(big=Y('1yell5', '1yell4'), hurt=Y('1yell14'), down=Y('1yell3'))),
    'G': (0.84, dict(big=Y('3yell14', '3yell1'), hurt=Y('3grunt1'), down=Y('3yell6'))),
    'H': (0.72, dict(big=Y('3yell9', '3yell2'), hurt=Y('3yell12'), down=Y('3yell10'))),
    'kawabe': (0.9, dict(big=Y('1yell4', '1yell5'), hurt=Y('1yell7'), down=Y('1yell11'))),
    'noguchi': (1.03, dict(big=Y('2yell7', '2yell10'), hurt=Y('2yell1'), down=Y('2yell8'))),
    'morishita': (1.0, dict(big=Y('yell4', 'yell1'), hurt=Y('yell13'), down=Y('yell5'))),
    'joker': (0.9, dict(big=Y('yell11', 'yell1'), hurt=Y('yell12'), down=Y('yell9'))),
    'hiruma': (0.88, dict(big=Y('2yell3', '2yell7'), hurt=Y('2yell10'), down=Y('2yell4'))),
    'mido': (0.9, dict(big=Y('3yell11', '3yell12'), hurt=Y('3yell4'), down=Y('3yell7'))),
}


def read(path, rate):
    # 遅く回したテープのように、長さごと高さを変える。人の声の自然さが崩れにくい
    raw = sp.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{path}', '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<f4').astype('f8')
    return x, rate


def cut(x, span, rate, key):
    if span:
        x = x[int(span[0] * R) : int(span[1] * R)]
    e = np.sqrt(np.convolve(x**2, np.ones(441) / 441, 'same'))
    on = np.flatnonzero(e > e.max() * 0.06)
    x = x[max(0, on[0] - 200) : on[-1] + 1200]
    n = int(len(x) / rate)
    x = np.interp(np.arange(n) * rate, np.arange(len(x)), x)
    # 長すぎる尾は切って消す
    top = {'atk': 0.45, 'end': 0.75, 'hurt': 0.6}.get(key, 1.7)
    x = x[: int(top * R)].copy()
    out = min(len(x) // 3, int(0.09 * R))
    x[-out:] *= np.linspace(1, 0, out) ** 1.5
    x[:60] *= np.linspace(0, 1, 60)
    # 大きさをそろえ、とがった山だけ丸める
    x /= np.sqrt((x**2).mean()) + 1e-9
    return np.tanh(x * 0.3) * 0.8


total = 0
for who, (rate, lines) in CAST.items():
    os.makedirs(f'{OUT}/{who}', exist_ok=True)
    for key, clips in lines.items():
        for i, (path, span) in enumerate(clips, 1):
            x, r = read(path, rate)
            y = cut(x, span, r, key)
            to = f'{OUT}/{who}/{key}-{i}.mp3'
            sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', to], input=y.astype('f4').tobytes(), check=True)
            total += os.path.getsize(to)
            print(who, f'{key}-{i}', round(len(y) / R, 2), '秒')
print('計', total // 1024, 'KB')
