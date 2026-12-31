"""セリフを何度か録り、読みと抑揚を確かめて、いちばん良いものを残す。
使い方: python tools/voice/takes.py <Irodori-TTS のフォルダ> <model.safetensors> <出力先> [人物/鍵の始まり…]
読みは音声認識（openai/whisper-small）で文字に戻して照らし、抑揚は声の高さの幅で測る。
ひらがなと読点だけの文は、棒読みになる。漢字のまま渡し、読み間違えたときだけ、その言葉をかなにする
要: pip install pykakasi transformers"""
import difflib
import json
import os
import re
import subprocess as sp
import sys

import numpy as np

import speak

HERE = os.path.dirname(os.path.abspath(__file__))
SEEDS = (7, 1, 3)
# 声の高さの上限（Hz）。張り上げすぎた声は選ばない
HIGH = {'shino': 320, 'shibu': 300, 'fumiriya': 260}


def tune(path):
    """(高さの中央, 抑揚の幅〈半音〉)"""
    raw = sp.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], capture_output=True).stdout
    x, f = np.frombuffer(raw, dtype='<f4').astype(float), []
    for i in range(0, len(x) - 1024, 320):
        w = x[i : i + 1024] * np.hanning(1024)
        if np.sqrt((w**2).mean()) < 0.03:
            continue
        r = np.fft.irfft(np.abs(np.fft.rfft(w, 4096)) ** 2)[:1024]
        k = 32 + np.argmax(r[32:145])
        if r[k] > 0.5 * r[0]:
            f.append(16000 / k)
    if len(f) < 6:
        return 0, 0
    st = 12 * np.log2(np.array(f) / np.median(f))
    return float(np.median(f)), float(np.percentile(st, 90) - np.percentile(st, 10))


def main():
    import pykakasi
    import torch
    from transformers import pipeline

    tts, model, out = sys.argv[1:4]
    only = tuple(sys.argv[4:])
    sys.path.insert(0, tts)
    from irodori_tts.inference_runtime import InferenceRuntime, RuntimeKey, SamplingRequest

    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    rt = InferenceRuntime.from_key(RuntimeKey(checkpoint=model, model_device=dev, codec_device=dev))
    ear = pipeline('automatic-speech-recognition', 'openai/whisper-small', device=dev)
    kks = pykakasi.kakasi()
    kana = lambda s: re.sub(r'[^ぁ-んー]', '', ''.join(q['hira'] for q in kks.convert(s)))
    log = f'{HERE}/takes.json'
    done = json.load(open(log, encoding='utf8')) if os.path.exists(log) else {}
    for who, key, kind, text, said in speak.jobs():
        name = f'{who}/{key}'
        if not name.startswith(only) or os.path.exists(f'{out}/{name}.mp3'):
            continue
        tag, _, rest = said.partition(']')
        want, best = kana(speak.bare(said)), None
        plain = said.replace(speak.bare(said), text.replace('　', '、').replace('・', '、') + ('' if text[-1] in '！。？' else '！' if kind == 'cry' else '。'))
        for n, seed in enumerate(SEEDS):
            # 漢字の読みを2度間違えたら、かなの文に替える
            line = said if best and best[1] < 0.72 and n > 1 else plain
            r = rt.synthesize(SamplingRequest(text=line, ref_wav=f'{HERE}/ref/{who}.mp3', num_steps=24, seed=seed, cfg_scale_speaker=3.0))
            x = r.audio.float().cpu().numpy().reshape(-1)
            x = np.interp(np.arange(int(len(x) * speak.R / r.sample_rate)) * r.sample_rate / speak.R, np.arange(len(x)), x)
            tmp = f'{out}/tmp/{who}-{key}-{seed}.mp3'
            speak.write(x.astype('f8'), kind, tmp)
            heard = ear(tmp, generate_kwargs={'language': 'ja', 'task': 'transcribe'})['text']
            like = difflib.SequenceMatcher(None, want, kana(heard)).ratio()
            hz, wide = tune(tmp)
            score = min(like, 0.85) * 14 + min(wide, 12) - max(0, hz - HIGH.get(who, 400)) / 12
            if not best or score > best[0]:
                best = (score, like, seed, line, heard, hz, wide, tmp)
            if like > 0.75 and wide > 6.5 and hz < HIGH.get(who, 400):
                break
        os.makedirs(f'{out}/{who}', exist_ok=True)
        os.replace(best[7], f'{out}/{name}.mp3')
        done[name] = [best[2], best[3]]
        json.dump(dict(sorted(done.items())), open(log, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print(f'{name}\t{text}\t聞き取り={best[4]}\t一致{best[1]:.2f}\t{best[5]:.0f}Hz\t抑揚{best[6]:.1f}\t{n + 1}回', flush=True)


if __name__ == '__main__':
    main()
