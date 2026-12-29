"""VOICEVOX CORE で、詠唱・決め台詞・技名・勝利の一言を先に書き出す。遊んでいる最中の合成はしない。
使い方: python3 tools/voice/synth.py <置き場> voice
最後に鍵の始まり（chant-psy など）を付けると、その声だけを作り直す。<置き場> には、ort/（VOICEVOX ONNX Runtime）、dic/（Open JTalk の辞書）、vvm/（音声モデル 4 9 10 12 13 19）を置く。
voicevox_core 0.16、numpy、ffmpeg が必要。使える声と条件は CREDITS.md。掛け声と被弾は人の録音（build.py）"""
import glob
import io
import json
import multiprocessing as mp
import os
import re
import subprocess as sp
import sys
import wave

import numpy as np
from voicevox_core import AudioQuery, Mora
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lines import lines, wins  # noqa: E402

R = 24000
# 声の配役。ゲームと同じ voice/manifest.json を読む
CAST = json.load(open(f'{HERE}/../../voice/manifest.json', encoding='utf8'))
# 辞書が読み間違える言葉の読み
READ = [
    ('開け', 'ヒラケ'), ('一つでいい', 'ヒトツデイイ'), ('墓標は、一つ', 'ボヒョウは、ヒトツ'), ('ただ一筋', 'ただヒトスジ'), ('無明', 'ムミョウ'), ('天魔', 'テンマ'), ('九十九の影', 'ツクモのカゲ'), ('音も無く', 'オトモ無く'), ('葬れ', 'ホウムレ'),
    ('天の狼', 'テンのオオカミ'), ('黒き武者', 'クロキムシャ'), ('蒼竜', 'ソウリュウ'), ('双つ', '二つ'), ('の業を', 'のゴウを'), ('我が刃', '我がヤイバ'), ('が刃', 'がヤイバ'), ('この刃', 'このヤイバ'), ('千の刃', '千のヤイバ'),
    ('の刃に', 'のヤイバに'), ('紅き', 'アカキ'), ('封は解いた', 'フウは、トイタ'), ('暗黒の理を束ね', 'アンコクのコトワリをタバネ'), ('顎を', 'アギトを'), ('邪王炎殺黒龍殺', 'ジャオウエンサツコクリュウサツ'), ('理を', 'コトワリを'), ('星の理', '星のコトワリ'), ('叩き割る', 'タタキワル'), ('猫神', 'ネコガミ'), ('二人ぶん', 'フタリブン'),
    ('散り際', 'チリギワ'), ('時も、', 'トキも、'), ('番え', 'ツガエ'), ('……ッ', ''), ('射る', 'イル'),
]
# 技名の読みと調子。造語は辞書が正しく区切れないので、書いて渡す（' が高さの下がり目、/ は間の無い切れ目）
KANA = {
    'special-fists-cry': "テンロオ'、ハコ'オショオ",
    'special-harisen-cry': "シッコク'、イッセンダ'ンザイ",
    'special-rulers-cry': "ソオエエジュウジ'ザン",
    'special-stapler-cry': "ゼロキョ'リ、ショケエ'ダン",
    'special-psy-cry': "クリムゾンフレ'ア",
    'arte-fists-cry': "シュウエ'ンショオ、ムミョオホ'オカイ",
    'arte-harisen-cry': "クロム'シャ、クヨオ'ソオ",
    'arte-rulers-cry': "ゼッカ'イ、ツクモラ'ンブ",
    'arte-stapler-cry': "シンパ'ン、シュウマツショ'オジュン",
    'arte-psy-cry': "ヤキツ'クセ、ジャオオエ'ンサツ、コクリュウ'サツ",
    'unit-fists-cry': "ソオガ'、ネコ'ケン",
    'unit-rulers-cry': "ソオエ'エ、ジュウジ'ソオ",
    'unit-harisen-cry': "クロネコ'ダン、テ'ンショオ",
    'unit-stapler-cry': "ライゴオ'、ネコ'ダン",
    'unit-psy-cry': "ジュウリョク'、ネコ'ボシ",
}
# 続けて読む語。前の言葉から切り離されると、カタコトに聞こえる
TAIL = {'ツ', 'ン', 'ノワ', 'イル', 'シロ', 'ヤル', 'ワ', 'ワル'}
# 抑揚の設計。性別と種類ごとに、声の高さの流れを決める（値は高さの対数。0.06 で約1半音）
#   strong 強い声を使うか / pace 速さ / tone 抑揚の幅 / glide 文の始まりと終わりの高さ / hang 途中の句の終わり / fall 文の終わり
#   swell 音量の始まりと終わり / breath 息継ぎの大きさ
#   男性は、溜めで沈めて、決め台詞で持ち上げる。女性は、句の終わりを上げてから、最後を落とす
TONE = {
    ('male', 'chant'): dict(strong=False, pace=0.98, tone=1.25, glide=(0.02, -0.12), hang=-0.03, fall=-0.07, swell=(0.8, 1.0), breath=0.010),
    ('male', 'incant'): dict(strong=False, pace=0.96, tone=1.25, glide=(0.0, -0.13), hang=-0.03, fall=-0.07, swell=(0.8, 1.0), breath=0.012),
    ('male', 'release'): dict(strong=True, pace=1.0, tone=1.4, glide=(-0.04, 0.17), hang=0.03, fall=-0.08, swell=(0.88, 1.12), breath=0.010),
    ('male', 'cry'): dict(strong=True, pace=0.98, tone=1.4, glide=(0.0, 0.18), hang=0.03, fall=-0.08, swell=(0.9, 1.14), breath=0.010),
    ('male', 'win'): dict(strong=False, pace=1.0, tone=1.35, glide=(0.03, -0.03), hang=0.03, fall=-0.06, swell=(0.95, 1.0), breath=0.008),
    ('female', 'chant'): dict(strong=False, pace=0.98, tone=1.2, glide=(0.0, -0.04), hang=0.07, fall=-0.09, swell=(0.78, 1.0), breath=0.020),
    ('female', 'incant'): dict(strong=False, pace=0.96, tone=1.2, glide=(0.0, -0.04), hang=0.07, fall=-0.09, swell=(0.78, 1.0), breath=0.022),
    ('female', 'release'): dict(strong=True, pace=1.0, tone=1.3, glide=(0.02, 0.1), hang=0.06, fall=-0.07, swell=(0.88, 1.1), breath=0.018),
    ('female', 'cry'): dict(strong=True, pace=0.98, tone=1.3, glide=(0.03, 0.13), hang=0.05, fall=-0.06, swell=(0.9, 1.12), breath=0.018),
    ('female', 'win'): dict(strong=False, pace=1.0, tone=1.25, glide=(0.03, 0.03), hang=0.06, fall=0.05, swell=(0.95, 1.0), breath=0.015),
}
# 句と句の間（秒）。読点は短く、ダッシュと三点リーダーは長く。どれも 0.15〜0.35 に収める
REST = {'、': 0.18, '。': 0.3, '！': 0.26, '—': 0.3, '…': 0.35}
# 最後の母音の長さの上限（秒）。語尾を伸ばしすぎない
TAIL_SEC = {'chant': 0.15, 'incant': 0.17, 'release': 0.17, 'cry': 0.19, 'win': 0.17}
# 超能力の詠唱の後半（カットイン）が始まる時刻。src/config/esper.ts の CUTIN − CHANT_VOICE と同じ
SECOND = 1.75
# 必殺技の始めの一言を、放つ瞬間までに言い終える長さの上限（秒）
TOP = {'arte-psy': 5.5, 'unit-fists': 4.2, 'unit-rulers': 4.2}
syn = None
P = lambda c: CAST['voiceProfiles'][c['voiceProfile']]


def ready(base):
    """並列に動かす1つ分の用意。1つにつきスレッドは1本"""
    global syn
    ort = glob.glob(f'{base}/ort/**/libvoicevox_onnxruntime.so*', recursive=True)[0]
    syn = Synthesizer(Onnxruntime.load_once(filename=ort), OpenJtalk(glob.glob(f'{base}/dic/open_jtalk_dic*')[0]), cpu_num_threads=1)
    need = {n for c in CAST['characters'].values() for n in (P(c)['calm'], P(c)['strong'])}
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


def rests(text):
    """文の途中にある区切りの記号を順に拾い、間の長さにする"""
    marks = re.findall(r'[、。！？—…]+', re.sub(r'[、。！？—…]+$', '', text))
    return [max(REST.get(c, 0.2) for c in m) for m in marks]


def shape(ps, tone, tail):
    """文全体の高さの流れと、句の終わりの上げ下げを付ける。無声の音（高さ0）は触らない"""
    said = [m for p in ps for m in p.moras]
    a, b = tone['glide']
    for i, m in enumerate(said):
        if m.pitch > 0:
            k = i / max(1, len(said) - 1)
            m.pitch += a + (b - a) * k * k * (3 - 2 * k)
    for i, p in enumerate(ps):
        last = i == len(ps) - 1
        if not last and not p.pause_mora:
            continue
        for m, w in zip(reversed(p.moras), (1, 0.4)):
            if m.pitch > 0:
                m.pitch += w * (tone['fall'] if last else tone['hang'])
        p.moras[-1].vowel_length = min(p.moras[-1].vowel_length, tail if last else tail * 0.9)
    return ps


def breathe(x, size, rng):
    """句の間に、短い息継ぎを入れる。息の音は、人の口の形に寄せた雑音"""
    e = np.sqrt(np.convolve(x**2, np.ones(240) / 240, 'same'))
    quiet = np.concatenate([[0], (e < e.max() * 0.02).astype(int), [0]])
    d = np.diff(quiet)
    for a, b in zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1)):
        n = min(b - a - 400, int(0.2 * R))
        if a == 0 or b >= len(x) or n < 0.09 * R:
            continue
        f = np.fft.rfftfreq(n, 1 / R)
        s = np.fft.rfft(rng.standard_normal(n))
        s *= np.exp(-(((f - 1700) / 700) ** 2)) + 0.6 * np.exp(-(((f - 3600) / 1100) ** 2))
        air = np.fft.irfft(s, n)
        air /= np.sqrt((air**2).mean()) + 1e-9
        k = np.linspace(0, 1, n)
        x[b - 200 - n : b - 200] += air * size * np.sin(np.pi * k**1.4)
    return x


def speak(who, text, kind, top=None, kana=None):
    c = CAST['characters'][who]
    prof, tone = P(c), TONE[c['gender'], kind]
    style = prof['strong' if tone['strong'] else 'calm']
    # 記号は読みの辞書より先に拾い、合成には読点と！だけを渡す
    gaps = rests(kana or text)
    ps = syn.create_accent_phrases_from_kana(kana, style) if kana else phrases(re.sub(r'、*[—…。、]+、*', '、', text).strip('、'), style)
    pauses = [p for p in ps if p.pause_mora]
    for i, p in enumerate(pauses):
        # 版によって、間だけが辞書のまま返る
        m = p.pause_mora if not isinstance(p.pause_mora, dict) else Mora(**p.pause_mora)
        m.vowel_length = gaps[i] if len(gaps) == len(pauses) else 0.2
        p.pause_mora = m
    q = AudioQuery.from_accent_phrases(shape(ps, tone, TAIL_SEC[kind]))
    q.pitch_scale = prof['bakePitch']
    q.intonation_scale = tone['tone']
    q.pre_phoneme_length = 0.02
    q.post_phoneme_length = 0.06
    q.speed_scale = base = prof['pace'] * tone['pace']
    # 速さを変えても、間の長さは変えない
    q.pause_length_scale = base
    for _ in range(4):
        with wave.open(io.BytesIO(syn.synthesis(q, style))) as w:
            x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype('f8') / 32768
        e = np.sqrt(np.convolve(x**2, np.ones(240) / 240, 'same'))
        on = np.flatnonzero(e > e.max() * 0.03)
        x = x[max(0, on[0] - 120) : on[-1] + 900].copy()
        # 決まった長さに入らない分だけ、少し速く読む
        if not top or len(x) <= top * R:
            break
        q.speed_scale = min(base * 1.3, q.speed_scale * len(x) / R / top * 1.02)
    x /= np.sqrt((x[np.abs(x) > 0.01] ** 2).mean()) + 1e-9
    x *= np.linspace(*tone['swell'], len(x))
    x = np.tanh(x * (0.46 if tone['strong'] else 0.38)) * 0.66
    x[-600:] *= np.linspace(1, 0, 600)
    return breathe(x, tone['breath'], np.random.default_rng(len(x))), q.speed_scale / base


def make(job):
    out, who, key, parts, kind = job
    if len(parts) > 1:
        (a, u), (b, v) = (speak(who, t, kind, n) for t, n in zip(parts, (SECOND - 0.05, 1.68)))
        x = np.zeros(int(SECOND * R) + len(b))
        x[: len(a)] = a
        x[int(SECOND * R) :] += b
        fast = max(u, v)
    else:
        x, fast = speak(who, parts[0], kind, TOP.get(key, 3.4 if kind == 'incant' else None), KANA.get(key))
    os.makedirs(f'{out}/{who}', exist_ok=True)
    sp.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '56k', '-map_metadata', '-1', f'{out}/{who}/{key}.mp3'],
        input=x.astype('f4').tobytes(), check=True,
    )
    return who, key, len(x) / R, fast


if __name__ == '__main__':
    base, out = sys.argv[1:3]
    only = tuple(sys.argv[3:]) or ('',)
    root = f'{HERE}/../..'
    jobs = [(out, who, k, p, kind) for who in CAST['characters'] for k, p, kind in lines(root)]
    jobs += [(out, who, f'win-{i}', [t], 'win') for who, L in wins(root).items() for i, t in enumerate(L, 1)]
    jobs = [j for j in jobs if j[2].startswith(only)]
    with mp.get_context('spawn').Pool(4, ready, (base,)) as pool:
        for who, key, sec, fast in pool.imap(make, jobs, 4):
            # 1.15 倍を超える早口は、文が長すぎる印。セリフを短くする
            print(who, key, round(sec, 2), f'x{fast:.2f}' if fast > 1.001 else '', '早口' if fast > 1.15 else '', flush=True)
