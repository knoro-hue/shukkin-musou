"""場面の台詞を録る。もちゃ（mocha）と、主人公（scene）。種を変えて何度か録り、読みの正しさと抑揚で選ぶ。
使い方: python tools/voice/scene.py <Irodori-TTS のフォルダ> <model.safetensors> <出力先> [鍵の始まり…]
手本（ref/mocha.mp3）が出力先に無ければ、説明文から作る。文は src から、演技は voice/manifest.json から読む"""
import difflib
import os
import re
import sys

import numpy as np

import speak
from lines import vows, words
from takes import tune

SEEDS = (7, 1, 3, 12, 5)
# 置き場所 → (声の設定と手本の名前, 声の高さの下限と上限)
CAST = {'mocha': ('mocha', 260, 520), 'scene': ('shino', 170, 330)}
READ = [('潜入先', 'せんにゅうさき'), ('私腹', 'しふく'), ('灯り', 'あかり'), ('紛れて', 'まぎれて'), ('影が', 'かげが'), ('高み', 'たかみ'), ('喰い破る', 'くいやぶる'), ('悪の城', 'あくのしろ'), ('捨てた', 'すてた'), ('食い潰し', 'くいつぶし'), ('証拠', 'しょうこ'), ('潜入', 'せんにゅう'), ('裁けない', 'さばけない'), ('報い', 'むくい'), ('標的', 'ひょうてき'), ('平社員', 'ひらしゃいん'), ('私', 'わたし'), ('気に入らない奴', '気に入らないやつ'), ('傷', 'きず'), ('防御', 'ぼうぎょ'), ('薬局', 'やっきょく'), ('緑の看板', 'みどりの、かんばん'), ('6割', '六割'), ('1つ', 'ひとつ'), ('100使って', '百、使って'), ('腕、', 'うで、'), ('。」', '」'), ('「', ''), ('」', ''), ('18階', '十八階')]


def main():
    import pykakasi
    from transformers import pipeline

    tts, model, out = sys.argv[1:4]
    only = tuple(sys.argv[4:]) or ('',)
    sys.path.insert(0, tts)
    from irodori_tts.inference_runtime import InferenceRuntime, RuntimeKey, SamplingRequest

    rt = InferenceRuntime.from_key(RuntimeKey(checkpoint=model, model_device='cpu', codec_device='cpu', model_precision=os.environ.get('FP', 'fp32')))
    ear = pipeline('automatic-speech-recognition', 'openai/whisper-base')
    kks = pykakasi.kakasi()
    kana = lambda s: re.sub(r'[^ぁ-ん]', '', ''.join(q['hira'] for q in kks.convert(s)))
    ref = f'{out}/ref/mocha.mp3'
    v, LOW, HIGH = speak.VOICES['mocha'], *CAST['mocha'][1:]

    def say(to, **k):
        r = rt.synthesize(SamplingRequest(num_steps=20, **k))
        x = r.audio.float().cpu().numpy().reshape(-1)
        n = int(len(x) * speak.R / r.sample_rate)
        speak.write(np.interp(np.arange(n) * r.sample_rate / speak.R, np.arange(len(x)), x).astype('f8'), 'win', to)
        return tune(to)

    if not os.path.exists(ref):
        best = None
        for seed in (7, 1, 3, 5, 9, 12):
            tmp = f'{out}/tmp/ref-mocha-{seed}.mp3'
            hz, wide = say(tmp, text=v['sample'], voice_caption=v['caption'], style_caption=v['manner'], seed=seed)
            score = min(wide, 14) - (20 if not LOW < hz < HIGH else 0) + hz / 60
            print('手本', seed, round(hz), round(wide, 1), flush=True)
            if not best or score > best[0]:
                best = (score, tmp)
        os.makedirs(f'{out}/ref', exist_ok=True)
        os.replace(best[1], ref)
    for who, key, text in [('mocha', *q) for q in words(speak.ROOT)] + [('scene', *q) for q in vows(speak.ROOT)]:
        name, LOW, HIGH = CAST[who]
        v, ref = speak.VOICES[name], f'{out}/ref/{name}.mp3'
        # 置いてある声は録り直さない。やり直すときは、消してから
        to = f'{out}/{who}/{key}.mp3'
        if not key.startswith(only) or os.path.exists(to) or os.path.exists(f'{speak.ROOT}/voice/{who}/{key}.mp3'):
            continue
        read = text
        for a, b in READ:
            read = read.replace(a, b)
        want, best = kana(read), None
        for seed in SEEDS:
            tmp = f'{out}/tmp/{who}-{key}-{seed}.mp3'
            hz, wide = say(tmp, text=v['tags'].get(key[4:], v['tags'].get('', '{}')).format(read), ref_wav=ref, style_caption=v['manner'], seed=seed, cfg_scale_speaker=2.5)
            heard = ear(tmp, generate_kwargs={'language': 'ja', 'task': 'transcribe'})['text']
            like = difflib.SequenceMatcher(None, want, kana(heard)).ratio()
            score = min(like, 0.85) * 14 + min(wide, 11) - (9 if not LOW * 0.85 < hz < HIGH * 1.1 else 0)
            if not best or score > best[0]:
                best = (score, like, heard, hz, wide, tmp)
            if like > 0.78 and wide > 7 and hz > LOW * 0.85:
                break
        os.makedirs(f'{out}/{who}', exist_ok=True)
        os.replace(best[5], to)
        print(f'{key}\t{read}\t聞き取り={best[2]}\t一致{best[1]:.2f}\t{best[3]:.0f}Hz\t抑揚{best[4]:.1f}', flush=True)
    print('おわり', flush=True)


if __name__ == '__main__':
    main()
