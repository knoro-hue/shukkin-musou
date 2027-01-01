"""敵の声を録る。1つの台詞を種を変えて何度か録り、読みの正しさと抑揚の幅で、いちばん良いものを残す。
使い方: python tools/voice/foes.py <Irodori-TTS のフォルダ> <model.safetensors> <出力先> [種類/鍵の始まり…]
声の手本（tools/voice/ref）は、説明文から叫び声で作る。落ち着いた手本を使うと、どんな指定をしても棒読みに引っぱられる。
演技は voice/manifest.json の manner（全体の演じ方）と tags（場面ごとの感情）で決める。
要: speak.py・takes.py と同じ（pykakasi・transformers・ffmpeg）"""
import difflib
import json
import os
import re
import sys

import numpy as np

import speak
from takes import tune

HERE = os.path.dirname(os.path.abspath(__file__))
SEEDS = (7, 1, 3, 12)
# 手本の声の高さの範囲（Hz）。性別を取り違えた声は使わない
RANGE = {'girl': (210, 420), 'lady': (175, 360), 'empress': (165, 340)}
MALE = (80, 260)


def jobs():
    for who, v in speak.FOES.items():
        for slot, L in v['lines'].items():
            for i, t in enumerate(L, 1):
                yield who, f'{slot}-{i}', t, v['tags'][slot].format(t)
        for k, kind, t in speak.meets(speak.ROOT):
            if kind == who:
                yield who, f'meet-{k}', t, v['tags']['open'].format(t)


def main():
    import pykakasi
    import torch
    from transformers import pipeline

    tts, model, out = sys.argv[1:4]
    only = tuple(sys.argv[4:]) or ('',)
    sys.path.insert(0, tts)
    from irodori_tts.inference_runtime import InferenceRuntime, RuntimeKey, SamplingRequest

    rt = InferenceRuntime.from_key(RuntimeKey(checkpoint=model, model_device='cpu', codec_device='cpu', model_precision=os.environ.get('FP', 'fp32')))
    ear = pipeline('automatic-speech-recognition', 'openai/whisper-base')
    kks = pykakasi.kakasi()
    kana = lambda s: re.sub(r'[^ぁ-ん]', '', ''.join(q['hira'] for q in kks.convert(s)))

    def say(to, kind, **k):
        r = rt.synthesize(SamplingRequest(num_steps=20, **k))
        x = r.audio.float().cpu().numpy().reshape(-1)
        n = int(len(x) * speak.R / r.sample_rate)
        speak.write(np.interp(np.arange(n) * r.sample_rate / speak.R, np.arange(len(x)), x).astype('f8'), kind, to)
        return tune(to)

    for who, key, text, said in jobs():
        name = f'{who}/{key}'
        if not name.startswith(only) or os.path.exists(f'{out}/{name}.mp3'):
            continue
        v, ref = speak.FOES[who], f'{out}/ref/{who}.mp3'
        lo, hi = RANGE.get(who, MALE)
        if not os.path.exists(ref):
            best = None
            for seed in (7, 1, 3, 5, 9):
                tmp = f'{out}/tmp/ref-{who}-{seed}.mp3'
                hz, wide = say(tmp, 'win', text=v['sample'], voice_caption=v['caption'], style_caption=v['manner'], seed=seed)
                score = min(wide, 14) - (20 if not lo < hz < hi else 0)
                print('手本', who, seed, round(hz), round(wide, 1), flush=True)
                if not best or score > best[0]:
                    best = (score, tmp)
                if score > 9:
                    break
            os.makedirs(f'{out}/ref', exist_ok=True)
            os.replace(best[1], ref)
        want, best = kana(text), None
        for seed in SEEDS:
            tmp = f'{out}/tmp/{who}-{key}-{seed}.mp3'
            hz, wide = say(tmp, 'foe', text=said, ref_wav=ref, style_caption=v['manner'], seed=seed, cfg_scale_speaker=2.5)
            heard = ear(tmp, generate_kwargs={'language': 'ja', 'task': 'transcribe'})['text']
            like = difflib.SequenceMatcher(None, want, kana(heard)).ratio()
            # 短い掛け声は聞き取れないことが多いので、読みの重みを軽くする
            score = min(like, 0.8) * (4 if len(want) < 5 else 13) + min(wide, 11) - (9 if hz and not lo * 0.9 < hz < hi * 1.5 else 0)
            if not best or score > best[0]:
                best = (score, like, heard, hz, wide, tmp)
            if wide > 6 and (like > 0.7 or len(want) < 5):
                break
        os.makedirs(f'{out}/{who}', exist_ok=True)
        os.replace(best[5], f'{out}/{name}.mp3')
        print(f'{name}\t{text}\t聞き取り={best[2]}\t一致{best[1]:.2f}\t{best[3]:.0f}Hz\t抑揚{best[4]:.1f}', flush=True)
    print('おわり', flush=True)


if __name__ == '__main__':
    main()
