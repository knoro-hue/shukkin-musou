"""主人公の声を、AIの音声合成 Irodori-TTS（v5-Small）で先に書き出す。遊んでいる最中の合成はしない。
使い方: python tools/voice/speak.py <Irodori-TTS のフォルダ> <model.safetensors> voice [鍵の始まり…]
文は src/config、演技の指定と掛け声は voice/manifest.json、声の手本は tools/voice/ref から読む。
Irodori-TTS を入れた Python と ffmpeg が必要。GPU が無ければ CPU で動く（メモリ 7GB、1本5秒ほど）"""
import json
import os
import subprocess as sp
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = f'{HERE}/../..'
sys.path.insert(0, HERE)
from lines import lines, meets, wins, words  # noqa: E402

R = 44100
DATA = json.load(open(f'{ROOT}/voice/manifest.json', encoding='utf8'))
VOICES = DATA['voices']
FOES = DATA['foes']
# 読み間違える言葉。かなで書いて渡す
KANA = [
    ('最終奥義・黒龍殺', 'さいしゅうおうぎ、こくりゅうさつ'),
    ('いでよ！黒龍！', 'いでよ！ こくりゅう！'),
    ('覇光掌', 'はこうしょう'),
    ('無明崩壊', 'むみょうほうかい'),
    ('無明に沈め', 'むみょうに、しずめ'),
    ('煉獄殺', 'れんごくさつ'),
    ('双影十字斬', 'そうえいじゅうじざん'),
    ('九十九乱舞', 'つくもらんぶ'),
    ('零距離処刑弾', 'ゼロきょり、しょけいだん'),
    ('終焉の裁き', 'しゅうえんの、さばき'),
    ('天狼の咆哮を　喰らえ', 'てんろうのほうこうを、くらえ'),
    ('氷に散れ', 'こおりに、ちれ'),
    ('我が刃　避けれるか', 'わが……やいば！ よけれるか！'),
    ('この刃で眠れ', 'このやいばで、ねむれ'),
    ('雷神よ、裁きを下せ', 'らいじんよ、さばきをくだせ'),
    ('堕ちろ！紅き太陽', 'おちろ！ あかきたいよう'),
    ('最終奥義・', 'さいしゅうおうぎ、'),
    ('奥義・', 'おうぎ、'),
    ('奥義、一閃', 'おうぎ、いっせん'),
    ('お前達', 'おまえたち'),
    ('永遠の時の底', 'えいえんの、ときのそこ'),
    ('我が名を', 'わがなを'),
    ('冥府', 'めいふ'),
    ('土産', 'みやげ'),
    ('抱かれて', 'いだかれて'),
    ('堕ちて', 'おちて'),
    ('深淵', 'しんえん'),
    ('獣が', 'けものが'),
    ('足りぬ', 'たりぬ'),
    ('吠えている', 'ほえている'),
    ('その神も喰らう', 'そのかみも、くらう'),
    ('終焉とは', 'しゅうえんとは'),
    ('刻んでおけ', 'きざんでおけ'),
    ('美しい薔薇には棘がある', 'うつくしいバラには、トゲがある'),
    ('天翔兜割', 'てんしょう、かぶとわり'),
    ('参る', 'まいる'),
    ('これが奥義だ', 'これが、おうぎだ'),
    ('舐めるなよ', 'なめるなよ'),
    ('隙だらけ', 'すきだらけ'),
    ('全員纏めて', '全員まとめて'),
    ('この一撃に', 'このいちげきに'),
    ('爆ぜろ', 'はぜろ'),
    ('止めだ', 'とどめだ'),
    ('舞え、双つの刃', '舞え、ふたつのやいば'),
    ('千切れろ', 'ちぎれろ'),
    ('もう一太刀', 'もうひと太刀'),
    ('氷よ、満ちろ', 'こおりよ、みちろ'),
    ('集え、炎よ', 'つどえ、ほのおよ'),
    ('歪め、大地よ', 'ゆがめ、だいちよ'),
    ('墓標は、一つ', '墓標は、ひとつ'),
    ('真っ二つ', 'まっぷたつ'),
    ('夜叉が笑う', '夜叉が、笑う'),
    ('空へ還れ', '空へ、かえれ'),
    ('墜ちろ', 'おちろ'),
    ('凍てつけ', 'いてつけ'),
    ('天より下る', 'てんより、くだる'),
    ('薙ぎ払う', 'なぎ払う'),
    ('跪け', 'ひざまずけ'),
    ('刃となれ', 'やいばとなれ'),
    ('轟け、雷よ', 'とどろけ、いかずちよ'),
    ('棺は開いた', 'ひつぎは、ひらいた'),
    ('紅き', 'あかき'),
    ('侍', 'さむらい'),
    ('瞬歩・剛拳', 'しゅんぽ、ごうけん'),
    ('喰らえ', 'くらえ'),
    ('黒龍殺', 'こくりゅうさつ'),
    ('封は、解いた', 'ふうは、といた'),
    ('一閃', 'いっせん'),
    ('目覚めろ、我が魔装', 'めざめろ、わがまそう'),
    ('運命は、私が殺す', 'うんめいは、わたしがころす'),
    ('退屈させるなよ', 'たいくつさせるなよ'),
    ('天を裂け', 'てんを、さけ'),
    ('燕返し', 'つばめがえし'),
    ('挟み斬る', 'はさみ切る'),
    ('斬り刻む', '切りきざむ'),
    ('斬った', '切った'),
    ('禁忌', 'きんき'),
    ('呑み込め', 'のみ込め'),
    ('開け、', 'ひらけ、'),
    ('映せ', 'うつせ'),
    ('貫け', 'つらぬけ'),
    ('縛れ', 'しばれ'),
    ('くりむぞんふれあ', 'クリムゾン、フレア'),
    ('消え去れ', 'きえされ'),
    ('刈り取る', 'かりとる'),
    ('影ごと刈る', '影ごと、かる'),
    ('吠えろ', 'ほえろ'),
    ('三発で足りる', 'さんぱつで、足りる'),
    ('刃よ、凍れ', 'やいばよ、こおれ'),
    ('しん、れんごくさつ', '真、れんごくさつ'),
    ('お前たちには避けられない', 'おまえたちには、避けられない'),
]
# もちゃの言葉の読み
TIPS = [('18階', 'じゅうはっかい'), ('3階', 'さんがい'), ('空いた', 'あいた'), ('魔晶石', 'ましょうせき'), ('福引', 'ふくびき'), ('大技', 'おおわざ'), ('先に', 'さきに'), ('合体技', 'がったいわざ'), ('下の', 'したの'), ('洋装店', 'ようそうてん'), ('着がえる', 'きがえる'), ('結晶盤', 'けっしょうばん'), ('明かり', 'あかり'), ('灯す', 'ともす')]
# 録り直した声。[乱数の種, 読み（省くと上の読み替えのまま）]。同じ種では、別人のような声になった
RETAKE = {
    ('shino', 'chant-psy-7'): (1, '[low, solemn]うつせ！ きんきのかがみ。'),
    ('shino', 'atk-1'): (4, None),
    ('shino', 'end-2'): (2, None),
    ('shibu', 'chant-psy-7'): (2, None),
    ('fumiriya', 'chant-psy-7'): (21, None),
}
# 敵の台詞の読み
ROUGH = [('身の程', 'みのほど'), ('無礼者', 'ぶれいもの'), ('訴えますよ', 'うったえますよ'), ('最高潮', 'さいこうちょう'), ('俺', 'おれ'), ('今、にらんだ', 'いま、にらんだ'), ('一気に', 'いっきに'), ('開演', 'かいえん'), ('お見事', 'おみごと')]
TAKES = json.load(open(f'{HERE}/takes.json', encoding='utf8')) if os.path.exists(f'{HERE}/takes.json') else {}
# 長さの上限（秒）。掛け声は src/config/voice.ts の max と合わせる
TOP = {'atk': 0.85, 'end': 1.1, 'hurt': 0.65}


def bare(said):
    """演技の指定を外した、読む文"""
    return said.partition(']')[2].replace('<forceful>', '').replace('</forceful>', '')


def jobs():
    for who, v in VOICES.items():
        if 'tip' in v:
            for key, text in words(ROOT):
                read = text
                for a, b in TIPS:
                    read = read.replace(a, b)
                yield who, key, 'tip', text, v['tip'].format(read)
            continue
        said = [(k, p[0], kind) for k, p, kind in lines(ROOT)]
        said += [(f'win-{i}', t, 'win') for i, t in enumerate(wins(ROOT)[who], 1)]
        for key, name in (('atk', 'atk'), ('end', 'end'), ('hurt', 'hurtLines')):
            said += [(f'{key}-{i}', t, key) for i, t in enumerate(v[name], 1)]
        for key, text, kind in said:
            read = text
            for a, b in KANA:
                read = read.replace(a, b)
            act = {'incant': 'chant', 'atk': 'shout', 'end': 'shout'}.get(kind, kind)
            yield who, key, kind, text, v[act].format(read)


def rough():
    """敵の台詞。種類ごとの短い一言と、街で絡んでくるときの台詞"""
    for who, v in FOES.items():
        said = [(f'{k}-{i}', t) for k, L in v['lines'].items() for i, t in enumerate(L, 1)]
        said += [(f'meet-{k}', t) for k, kind, t in meets(ROOT) if kind == who]
        for key, text in said:
            read = text
            for a, b in ROUGH:
                read = read.replace(a, b)
            yield who, key, 'foe', text, v['style'].format(read)


def shape(x, kind):
    """前後の無音を切り、音量をそろえて、とがった山だけ丸める"""
    e = np.sqrt(np.convolve(x**2, np.ones(441) / 441, 'same'))
    on = np.flatnonzero(e > e.max() * 0.03)
    x = x[max(0, on[0] - 200) : on[-1] + 1600].copy()
    if kind in TOP:
        x = x[: int(TOP[kind] * R)]
    out = min(len(x) // 4, int(0.08 * R))
    x[-out:] *= np.linspace(1, 0, out) ** 1.5
    x[:60] *= np.linspace(0, 1, 60)
    x /= np.sqrt((x[np.abs(x) > 0.01] ** 2).mean()) + 1e-9
    return np.tanh(x * (0.38 if kind in ('chant', 'incant', 'win') else 0.46)) * 0.66


def write(x, kind, to, rate=R):
    os.makedirs(os.path.dirname(to), exist_ok=True)
    sp.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', to],
        input=shape(x, kind).astype('<f4').tobytes(), check=True,
    )


def main():
    import torch

    tts, model, out = sys.argv[1:4]
    only = tuple(sys.argv[4:]) or ('',)
    sys.path.insert(0, tts)
    from irodori_tts.inference_runtime import InferenceRuntime, RuntimeKey, SamplingRequest

    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    rt = InferenceRuntime.from_key(RuntimeKey(checkpoint=model, model_device=dev, codec_device=dev))
    # 鍵の始まりのほか、「人物/」や「人物/鍵の始まり」でも絞れる
    for who, key, kind, text, said in [*jobs(), *rough()]:
        if not (key.startswith(only) or f'{who}/{key}'.startswith(only)):
            continue
        # 途中で止まったら、続きから
        if os.environ.get('RESUME') and os.path.exists(f'{out}/{who}/{key}.mp3'):
            continue
        ref = f'{HERE}/ref/{who}.mp3'
        if not os.path.exists(ref):
            # 声の手本が無い人物は、説明文（caption）から声を作って手本にする
            v = VOICES.get(who) or FOES[who]
            a = rt.synthesize(SamplingRequest(text=v['sample'], voice_caption=v['caption'], num_steps=32, seed=v.get('seed', 7)))
            write(a.audio.float().cpu().numpy().reshape(-1).astype('f8'), 'win', ref, a.sample_rate)
        # 選び抜いたテイク（takes.py）があれば、同じ種と文で録る
        seed, again = TAKES.get(f'{who}/{key}') or RETAKE.get((who, key), (7, None))
        r = rt.synthesize(SamplingRequest(text=again or said, ref_wav=ref, num_steps=24, seed=seed, cfg_scale_speaker=3.5))
        x = r.audio.float().cpu().numpy().reshape(-1)
        x = np.interp(np.arange(int(len(x) * R / r.sample_rate)) * r.sample_rate / R, np.arange(len(x)), x) if r.sample_rate != R else x
        write(x.astype('f8'), kind, f'{out}/{who}/{key}.mp3')
        print(who, key, text, round(len(x) / R, 2), flush=True)


if __name__ == '__main__':
    main()
