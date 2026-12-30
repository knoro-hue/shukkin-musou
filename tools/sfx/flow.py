"""流れ続ける音（シャワー・焼ける音）を、継ぎ目なく繰り返せる形にする。素材は CC0（出典は CREDITS.md）
使い方: python3 -I tools/sfx/flow.py <FSD50K の clips/dev のフォルダ> public/sfx
書き出した音は、0.3秒から LOOP 秒ぶんが、ちょうど1周期になっている（src/audio/flow.ts と合わせる）"""
import subprocess as sp
import sys

import numpy as np

R, LOOP, LEAD, MIX = 44100, 4.0, 0.3, 0.6
# 名前: (素材, 始まりの秒, 高音の切り落とし)
SRC = {'shower': ('223321', 4.0, 11000), 'sizzle': ('341937', 0.7, 10000)}

for name, (clip, at, hi) in SRC.items():
    raw = sp.run(['ffmpeg', '-v', 'error', '-i', f'{sys.argv[1]}/{clip}.wav', '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, 'f4').astype('f8')[int(at * R) :]
    n, m = int(LOOP * R), int(MIX * R)
    y = x[: n + m].copy()
    # 終わりを始まりへ重ねて、輪にする
    k = np.linspace(0, np.pi / 2, m)
    y[:m] = y[:m] * np.sin(k) + y[n : n + m] * np.cos(k)
    y = y[:n]
    s, f = np.fft.rfft(y), np.fft.rfftfreq(n, 1 / R)
    y = np.fft.irfft(s * (hi**4 / (f**4 + hi**4)) * (f**4 / (f**4 + 180**4)), n)
    y = np.tanh(y / np.sqrt((y**2).mean()) * 0.12)
    out = np.tile(y, 2)[: n + int(R * LEAD * 3)]
    sp.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', f'{sys.argv[2]}/{name}.mp3'],
        input=out.astype('<f4').tobytes(), check=True,
    )
