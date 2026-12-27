"""VOICEVOX CORE で、詠唱・決め台詞・必殺技・勝利の一言を先に書き出す。遊んでいる最中の合成はしない。
使い方: python3 tools/voice/synth.py <置き場> voice
最後に鍵の始まり（chant-psy など）を付けると、その声だけを作り直す。<置き場> には、ort/（VOICEVOX ONNX Runtime）、dic/（Open JTalk の辞書）、vvm/（音声モデル 4 10 12 18 19）を置く。
voicevox_core 0.16、numpy、ffmpeg が必要。使える声と条件は CREDITS.md。掛け声と被弾は人の録音（build.py）"""
import glob
import io
import multiprocessing as mp
import os
import re
import subprocess as sp
import sys
import wave

import numpy as np
from voicevox_core import AudioQuery
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lines import lines, wins  # noqa: E402

R = 24000
# 主人公: (静かな声の番号、強い声の番号、高さ、話す速さ)
CAST = {
    'taira': (94, 95, 0.0, 1.02),
    'hayase': (11, 40, 0.0, 1.03),
    'iwakura': (51, 51, -0.03, 1.0),
    'matoba': (100, 100, -0.02, 1.0),
    'fumizuki': (12, 34, 0.0, 1.04),
}
# 辞書が読み間違える言葉の読み
READ = [
    ('一つでいい', 'ヒトツデイイ'), ('墓標は、一つ', 'ボヒョウは、ヒトツ'), ('ただ一筋', 'ただヒトスジ'), ('無明', 'ムミョウ'), ('天魔', 'テンマ'), ('九十九の影', 'ツクモのカゲ'), ('音も無く', 'オトモ無く'), ('葬れ', 'ホウムレ'),
    ('蒼竜', 'ソウリュウ'), ('双つ', '二つ'), ('の業を', 'のゴウを'), ('我が刃', '我がヤイバ'), ('が刃', 'がヤイバ'), ('この刃', 'このヤイバ'), ('千の刃', '千のヤイバ'),
    ('の刃に', 'のヤイバに'), ('暗黒の理を束ね', 'アンコクのコトワリをタバネ'), ('顎を', 'アギトを'), ('邪王炎殺黒龍殺', 'ジャオウエンサツ、コクリュウサツ'), ('——', '、'), ('理を', 'コトワリを'), ('星の理', '星のコトワリ'), ('叩き割る', 'タタキワル'), ('猫神', 'ネコガミ'), ('二人ぶん', 'フタリブン'),
    ('散り際', 'チリギワ'), ('時も、', 'トキも、'), ('番え', 'ツガエ'), ('……ッ', ''), ('……', '、'), ('射る', 'イル'),
]
# 続けて読む語。前の言葉から切り離されると、カタコトに聞こえる
TAIL = {'ノワ', 'イル', 'シロ', 'ヤル', 'ワ', 'ワル'}
# 種類: (強い声を使うか、速さ、抑揚)
KIND = {'incant': (False, 1.0, 1.2), 'chant': (False, 1.0, 1.15), 'release': (True, 1.0, 1.25), 'special': (True, 1.02, 1.25), 'win': (False, 1.0, 1.15)}
# 超能力の詠唱の後半（カットイン）が始まる時刻。src/config/esper.ts の CUTIN − CHANT_VOICE と同じ
SECOND = 1.75
syn = None


def ready(base):
    """並列に動かす1つ分の用意。1つにつきスレッドは1本"""
    global syn
    ort = glob.glob(f'{base}/ort/**/libvoicevox_onnxruntime.so*', recursive=True)[0]
    syn = Synthesizer(Onnxruntime.load_once(filename=ort), OpenJtalk(glob.glob(f'{base}/dic/open_jtalk_dic*')[0]), cpu_num_threads=1)
    need = {n for c in CAST.values() for n in c[:2]}
    for f in sorted(glob.glob(f'{base}/vvm/*.vvm')):
        with VoiceModelFile.open(f) as m:
            if any(s.id in need for c in m.metas for s in c.styles):
                syn.load_voice_model(m)


def phrases(text, style):
    for a, b in READ:
        text = text.replace(a, b)
    out = []
    for a in syn.create_accent_phrases(re.sub(r'！+', '！', text), style):
        said = ''.join(m.text for m in a.moras)
        if out and said in TAIL and not out[-1].pause_mora:
            p = out[-1]
            flat = p.accent == len(p.moras)
            p.moras = [*p.moras, *a.moras]
            p.pause_mora = a.pause_mora
            if flat:
                p.accent = len(p.moras)
        else:
            out.append(a)
    return syn.replace_mora_data(out, style)


def speak(who, text, kind, top=None):
    calm, loud, pitch, pace = CAST[who]
    strong, speed, tone = KIND[kind]
    style = loud if strong else calm
    q = AudioQuery.from_accent_phrases(phrases(text, style))
    q.pitch_scale = pitch
    q.intonation_scale = tone
    q.pause_length_scale = 0.75
    q.pre_phoneme_length = 0.02
    q.post_phoneme_length = 0.06
    q.speed_scale = pace * speed
    for _ in range(3):
        with wave.open(io.BytesIO(syn.synthesis(q, style))) as w:
            x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype('f8') / 32768
        e = np.sqrt(np.convolve(x**2, np.ones(240) / 240, 'same'))
        on = np.flatnonzero(e > e.max() * 0.03)
        x = x[max(0, on[0] - 120) : on[-1] + 900].copy()
        # 決まった長さに入らない分だけ、少し速く読む
        if not top or len(x) <= top * R:
            break
        q.speed_scale = min(pace * speed * 1.35, q.speed_scale * len(x) / R / top * 1.02)
    x /= np.sqrt((x**2).mean()) + 1e-9
    x = np.tanh(x * (0.36 if strong else 0.28)) * 0.66
    x[-600:] *= np.linspace(1, 0, 600)
    return x


def make(job):
    out, who, key, parts, kind = job
    if len(parts) > 1:
        a, b = (speak(who, t, kind, s) for t, s in zip(parts, (SECOND - 0.05, 1.68)))
        x = np.zeros(int(SECOND * R) + len(b))
        x[: len(a)] = a
        x[int(SECOND * R) :] += b
    else:
        x = speak(who, parts[0], kind, {'chant': 2.3, 'incant': 5.3}.get(kind))
    os.makedirs(f'{out}/{who}', exist_ok=True)
    sp.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '56k', '-map_metadata', '-1', f'{out}/{who}/{key}.mp3'],
        input=x.astype('f4').tobytes(), check=True,
    )
    return who, key, len(x) / R


if __name__ == '__main__':
    base, out = sys.argv[1:3]
    only = tuple(sys.argv[3:]) or ('',)
    root = f'{HERE}/../..'
    jobs = [(out, who, k, p, kind) for who in CAST for k, p, kind in lines(root)]
    jobs += [(out, who, f'win-{i}', [t], 'win') for who, L in wins(root).items() for i, t in enumerate(L, 1)]
    jobs = [j for j in jobs if j[2].startswith(only)]
    with mp.get_context('spawn').Pool(4, ready, (base,)) as pool:
        for who, key, sec in pool.imap(make, jobs, 4):
            print(who, key, round(sec, 2), flush=True)
