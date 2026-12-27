"""VOICEVOX CORE でセリフと掛け声を作り、話す人ごとに1つのMP3へまとめる。
使い方: python3 tools/voice/build.py <置き場> public/voice src/audio/voices.ts
<置き場> には、ort/（VOICEVOX ONNX Runtime）、dic/（Open JTalk の辞書）、vvm/（音声モデル 4 9 10 12 18 19）を置く。
voicevox_core 0.16、numpy、ffmpeg が必要。使える声と条件は CREDITS.md"""
import glob
import io
import multiprocessing as mp
import subprocess as sp
import sys
import wave

import numpy as np
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

BASE, OUT, TS = sys.argv[1:4]
R = 24000
# 話す人: (声の番号、叫ぶときの番号、高さ、話す速さ)
CAST = {
    'taira': (94, 95, 0.0, 1.08),
    'hayase': (11, 40, 0.0, 1.08),
    'iwakura': (51, 51, -0.03, 1.05),
    'matoba': (100, 100, -0.02, 1.05),
    'fumizuki': (12, 34, 0.0, 1.1),
    'president': (53, 53, 0.0, 1.0),
    'M': (52, 52, -0.02, 1.05),
    'C': (21, 21, -0.04, 1.08),
    'G': (51, 51, -0.08, 1.0),
    'H': (53, 53, -0.13, 0.72),
    'kawabe': (11, 40, -0.07, 1.0),
    'noguchi': (52, 52, 0.05, 1.12),
    'morishita': (99, 101, 0.02, 1.08),
    'joker': (101, 101, -0.05, 0.98),
    'hiruma': (52, 52, -0.08, 0.96),
    'mido': (21, 21, -0.09, 0.95),
}
# 技の名前（config/moves.ts）と読み。片仮名だけの名前はそのまま読む
MOVES = {
    '剛正拳': 'ゴウセイケン', '鎧通し': 'ヨロイドオシ', '羅刹連掌': 'ラセツ レンショウ', '震天崩落拳': 'シンテン ホウラクケン',
    '影踏み裏拳': 'カゲフミ ウラケン', '昇龍天衝': 'ショウリュウ テンショウ', '修羅百裂掌': 'シュラ ヒャクレツショウ', '覇王気功波': 'ハオウ キコウハ',
    '崩天落星拳': 'ホウテン ラクセイケン', '天地神明拳': 'テンチ シンメイケン',
    '天衝脚': 'テンショウキャク', '烈風三段': 'レップウ サンダン', '竜巻旋蹴': 'タツマキ センシュウ', '落鳳踵': 'ラクホウショウ', '影渡り': 'カゲワタリ',
    '疾風十文字': 'シップウ ジュウモンジ', '迅雷千裂脚': 'ジンライ センレツキャク', '真空鎌鼬': 'シンクウ カマイタチ', '隕星踵落とし': 'インセイ カカトオトシ',
    '鳳凰天翔脚': 'ホウオウ テンショウキャク',
    '昇竜撃': 'ショウリュウゲキ', '蒼牙三段': 'ソウガ サンダン', '竜巻旋槍': 'タツマキ センソウ', '背面穿ち': 'ハイメン ウガチ', '天竜落とし': 'テンリュウ オトシ',
    '流星六連突': 'リュウセイ ロクレンヅキ', '大輪竜舞': 'タイリン リュウブ', '蒼竜の咆哮': 'ソウリュウノ ホウコウ', '神槍・万竜雨': 'シンソウ、バンリュウウ',
    '月光の印': 'ゲッコウノ イン', '竜鱗の構え': 'リュウリンノ カマエ', '旋輪の陣': 'センリンノ ジン', '十字影斬': 'ジュウジ エイザン', 'バックスタッブ': 'バックスタッブ', '旋月乱舞': 'センゲツ ランブ', '五月雨斬り': 'サミダレギリ',
    '霞抜け': 'カスミヌケ', 'ファイナルレター': 'ファイナル レター', '月蝕断': 'ゲッショクダン', '無双月華': 'ムソウ ゲッカ', 'アトミック斬': 'アトミック ザン',
    '黒炎斬': 'コクエンザン', '兜断ち': 'カブトダチ', '暗黒旋風': 'アンコク センプウ', '冥王の波動': 'メイオウノ ハドウ', '影喰らい': 'カゲグライ', '漆黒剛断': 'シッコク ゴウダン',
    '断罪一閃': 'ダンザイ イッセン', '冥星落とし': 'メイセイ オトシ', '奈落十文字': 'ナラク ジュウモンジ', '終焉の黒陽': 'シュウエンノ コクヨウ',
    '地裂斧': 'チレツフ', '岩砕き': 'イワクダキ', '暴風薙ぎ': 'ボウフウ ナギ', '太古の剛撃': 'タイコノ ゴウゲキ', '地走り': 'ジバシリ', '背面崩し': 'ハイメン クズシ',
    '天墜大地斧': 'テンツイ ダイチフ', '大地裂震': 'ダイチ レッシン', '雷神の鉄槌': 'ライジンノ テッツイ', '巨神崩界': 'キョシン ホウカイ',
    'レールカノン': 'レール カノン', 'ラピッドファイア': 'ラピッド ファイア', '零距離射撃': 'ゼロキョリ シャゲキ', '星屑の雨': 'ホシクズノ アメ',
    '審判の雷霆': 'シンパンノ ライテイ', '終末の円舞曲': 'シュウマツノ ワルツ',
    '月輪手裏剣': 'ガチリン シュリケン', '散華投げ': 'サンゲナゲ', '双燕': 'ソウエン', '影渡し': 'カゲワタシ', '日輪車': 'ニチリンシャ', '星時雨': 'ホシシグレ',
    '円環乱舞': 'エンカン ランブ', '影縫い連星': 'カゲヌイ レンセイ', '終幕・千手星': 'シュウマク、センジュボシ',
    '貫き矢': 'ツラヌキヤ', '二連射': 'ニレンシャ', '散らし矢': 'チラシヤ', '強弓・岩穿ち': 'ゴウキュウ、イワウガチ', '背渡りの矢': 'セワタリノヤ', '三日月射ち': 'ミカヅキウチ',
    '天墜の矢': 'テンツイノヤ', '光条一矢': 'コウジョウ イッシ', '驟雨連射': 'シュウウ レンシャ', '終弓・暁星': 'シュウキュウ、ギョウセイ',
    '念衝波': 'ネンショウハ', '虚空弾': 'コクウダン', '圧壊': 'アッカイ', '虚空門': 'コクウモン', '念縛・宙吊り': 'ネンバク、チュウヅリ', '招雷': 'ショウライ',
    '虚空の大渦': 'コクウノ オオウズ', '星間崩落': 'セイカン ホウラク',
}
# 必殺技と奥義の名前（config/specials.ts、config/artes.ts）と、カットインで言うセリフ
ARTES = {
    '闘神連牙・崩心': 'この拳に、全部のせる！', '天墜流星拳': '星ごと、砕けろお！', '蒼天竜槍雨': '空よ、槍となれ！', '竜閃一穿・極': 'ひと突きで、終わらせる！',
    '月影千刃': '影も、逃がさない！', '結界・永劫月蝕': '月が欠ける。時も、止まる。', '冥府一閃': '闇ごと、断つ！', '断罪の太刀': '裁きを、受けろお！',
    '結界・大地の審判': '大地よ、裁きを、くだせえ！', '崩岳大激震': '大地ごと、叩き割る！', 'ミリオンバレット': '一発残らず、くれてやる！',
    'プロミネンスカノン': '跡形もなく、消し飛べえ！', '千輪乱舞': '千の刃、避けてみせろ！', '秘印・追星輪': '結んだ印から、逃げられない！', '鳳翼千裂脚': '風より速く、蹴り抜く！',
    '天翔落鳳脚': '空から、落とす！', 'アストラルゲート': '見えない手が、見えるか？', '結界・虚空崩壊': '世界を、ひとつに、折りたたむ！',
    '天穿・流星の矢': '届かない場所なんて、ない！', '千箭の驟雨': '空を、矢で埋める！', '奥義・神猫天弓陣': '星をつがえて、猫と射る。貫けえ！',
    '奥義・日輪獅子吼': '行くぞ、相棒。日輪よ、ほえろ！', '奥義・蒼竜百雷陣': '竜と猫、並んで空を駆ける。行け！', '奥義・猫又月影円舞': '月の下、ふたつの影が舞う！',
    '奥義・冥王猫爪断': '冥府の門よ、開け。爪を、とげ！', '奥義・大地神猫降臨': '目覚めろ、大地の、ねこがみ！', '奥義・アークキャットカノン': '照準よし。肉球、よし。撃て！',
    '奥義・千星猫影輪': '輝け、わたしたちの星座！', '奥義・神猫鳳凰天翔': '翼は、ふたりぶん。とべ！', '奥義・虚空神猫召喚': '次元の向こうの猫よ、こたえて！',
}
# 魔導書の詠唱（config/rites.ts の WORDS）。鍵は chant0〜、grand0〜
CHANTS = {
    'chant0': '集え、虚空よ。', 'chant1': '応えよ、見えざる手。', 'chant2': '開け、星の門。',
    'grand0': '天よ、地よ、我が声に応えよ。', 'grand1': '星の理、いま、ほどけよ。',
}
# 主人公ごとの掛け声。intro は選ぶ画面の一言、atk は攻撃、end は技の締め、hurt は痛手、win は勝ったとき
HERO = {
    'taira': dict(intro=['この槍で、定時までの道を、つらぬく！'], start=['行きます！'], atk=['はあっ！', 'せいっ！', 'たあっ！'], end=['そこだあっ！', 'これで、決める！', 'やああっ！'], hurt=['きゃっ！', 'くうっ！'], win=['よし、出社します！', 'お先に、失礼します！']),
    'hayase': dict(intro=['影も残さず、斬り抜けます。'], start=['手早く、済ませます。'], atk=['ふっ！', 'はっ！', 'せやっ！'], end=['終わりだ！', '斬る！', 'はああっ！'], hurt=['ぐっ！', 'つうっ！'], win=['任務、完了です。', '遅刻は、しません。']),
    'iwakura': dict(intro=['でかい壁ほど、叩き割りがいがある。'], start=['さあ、来い！'], atk=['うらあっ！', 'ぬうんっ！', 'おらあっ！'], end=['くらええっ！', 'ぶっとべえっ！', 'うおおおっ！'], hurt=['ぐおっ！', 'ぬうっ！'], win=['ふう。いい運動だった！', '出直してこい！']),
    'matoba': dict(intro=['一発も、無駄には、しない。'], start=['計算どおりに、行く。'], atk=['そこだ。', 'はっ！', '当てる！'], end=['逃がさない！', '清算だ！', 'これで、しまいだ！'], hurt=['ぐっ！', 'ちっ！'], win=['収支、よし。', '誤差の、範囲だ。']),
    'fumizuki': dict(intro=['今日の星は、わたしの味方です！'], start=['よーし、がんばるぞ！'], atk=['えいっ！', 'とおっ！', 'それっ！'], end=['いっけええっ！', 'おねがいしますっ！', 'これで、どうだあっ！'], hurt=['うわっ！', 'いたっ！'], win=['やったあ！', '占い、当たりました！']),
}
# 強敵。start は始まり、big は大技の前、hurt は体勢を崩したとき、down は倒れたとき
FOE = {
    'president': dict(start=['会社とは、わたしのことだ。'], big=['見せてやろう。経営判断を！', 'ひれ伏せえい！'], hurt=['ぬうっ！'], down=['見事だ。昇給を、考えておこう。']),
    'M': dict(start=['会議を、始める。'], big=['議論は、終わりだ！', '次の議題に、移る！'], hurt=['ぐううっ！'], down=['本日の、会議は、ここまで。']),
    'C': dict(start=['無駄は、削る。'], big=['却下、だ！', '経費では、落ちんぞ！'], hurt=['くっ、想定外だ！'], down=['予算、オーバー、か。']),
    'G': dict(start=['朝礼だあっ！声が、ちいさい！'], big=['気合だあっ！', '根性を、見せろおっ！'], hurt=['ぐおおっ！'], down=['定時で、帰って、よし。']),
    'H': dict(start=['ショウニン、サレテ、イナイ。'], big=['サシモドシ。', 'ショウニン、セヨ。'], hurt=['グオオオ。'], down=['ショウ、ニン。']),
    'kawabe': dict(start=['残業、付き合ってもらうぞ。'], big=['課長を、なめるなあっ！', 'これが、管理職の、重みだ！'], hurt=['ぐわっ！'], down=['今日は、もう、帰っていい。']),
    'noguchi': dict(start=['ちょっとだけ、いいかな？'], big=['締め切りは、待ってくれないぞ！', '今日中に、頼む！'], hurt=['うわあっ！'], down=['わ、わかった。明日で、いい。']),
    'morishita': dict(start=['先輩の言うことは、聞くもんだ。'], big=['行くぞ、本気だ！', '受けてみろ！'], hurt=['いててっ！'], down=['ま、参りました。']),
    'joker': dict(start=['切り札は、最後まで見せないものだよ。'], big=['ショウダウンだ！', '次の一枚で、終わりにしよう。'], hurt=['ほう、やるね。'], down=['ババを引いたのは、わたしか。']),
    'hiruma': dict(start=['書類は、もう残っていない。'], big=['黙って、従え！', '誰に、ものを言っている！'], hurt=['ぐぬっ！'], down=['ば、馬鹿な。']),
    'mido': dict(start=['君は、少し、知りすぎた。'], big=['すべて、握りつぶす！', '終わりだ！'], hurt=['くうっ！'], down=['この、わたしが。']),
}

syn = None


def ready():
    """並列に動かす1つ分の用意。1つにつきスレッドは1本"""
    global syn
    ort = glob.glob(f'{BASE}/ort/**/libvoicevox_onnxruntime.so*', recursive=True)[0]
    syn = Synthesizer(Onnxruntime.load_once(filename=ort), OpenJtalk(glob.glob(f'{BASE}/dic/open_jtalk_dic*')[0]), cpu_num_threads=1)
    for f in sorted(glob.glob(f'{BASE}/vvm/*.vvm')):
        with VoiceModelFile.open(f) as m:
            syn.load_voice_model(m)


def speak(who, text, shout):
    calm, loud, pitch, speed = CAST[who]
    style = loud if shout else calm
    q = syn.create_audio_query(text, style)
    q.pitch_scale = pitch
    q.speed_scale = speed * (1.08 if shout else 1)
    q.intonation_scale = 1.35 if shout else 1.1
    q.pre_phoneme_length = 0.02
    q.post_phoneme_length = 0.06
    with wave.open(io.BytesIO(syn.synthesis(q, style))) as w:
        assert w.getframerate() == R and w.getnchannels() == 1
        x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype('f8') / 32768
    # 前後の無音を落とし、大きさをそろえる。叫びは少し圧縮して前に出す
    e = np.sqrt(np.convolve(x**2, np.ones(240) / 240, 'same'))
    on = np.flatnonzero(e > e.max() * 0.03)
    x = x[max(0, on[0] - 120) : on[-1] + 900].copy()
    x /= np.sqrt((x**2).mean()) + 1e-9
    x = np.tanh(x * (0.42 if shout else 0.3)) * 0.62
    x[-600:] *= np.linspace(1, 0, 600)
    return x


def pack(job):
    """先頭の目印は tools/sfx/build.py と同じ。読む側が、端末ごとに違うMP3の空白を合わせるために使う"""
    who, lines = job
    head = 0.1
    buf = [np.zeros(int(head * R)), np.array([0.9, -0.9] * 7), np.zeros(int(0.25 * R))]
    pos = sum(map(len, buf))
    table = {}
    for key, texts, shout in lines:
        for t in texts:
            y = speak(who, t, shout)
            table.setdefault(key, []).append([round(pos / R - head, 3), round(len(y) / R, 3)])
            buf += [y, np.zeros(int(0.07 * R))]
            pos += len(y) + int(0.07 * R)
    x = np.concatenate(buf)
    sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '56k', '-map_metadata', '-1', f'{OUT}/{who}.mp3'], input=x.astype('f4').tobytes(), check=True)
    print(who, sum(map(len, table.values())), '個', round(len(x) / R, 1), '秒', flush=True)
    return table


KATAKANA = ['スプレッドバースト', 'サンダーバレット', 'ガトリングサークル', 'ハイペリオンレイ', 'グラビティ', 'テレキネシス']
if __name__ == '__main__':
    jobs = []
    for who, d in HERO.items():
        L = [(k, v, k in ('atk', 'end', 'hurt')) for k, v in d.items()]
        L += [(n, [r + '！'], True) for n, r in MOVES.items()] + [(n, [n + '！'], True) for n in KATAKANA]
        L += [(n, [t], True) for n, t in ARTES.items()] + [(n, [t], False) for n, t in CHANTS.items()]
        jobs.append((who, L))
    jobs += [(who, [(k, v, k in ('big', 'hurt')) for k, v in d.items()]) for who, d in FOE.items()]
    with mp.get_context('spawn').Pool(4, ready) as pool:
        tables = dict(zip([w for w, _ in jobs], pool.imap(pack, jobs)))
    with open(TS, 'w') as f:
        f.write('/** public/voice の中の位置 [目印からの秒, 長さ]。tools/voice/build.py が書き出す。手で直さない */\n')
        f.write('export const VOICES: Record<string, Record<string, [number, number][]>> = {\n')
        for who, t in tables.items():
            f.write(f"  {who}: {{\n")
            for k, v in t.items():
                f.write(f"    '{k}': {v},\n")
            f.write('  },\n')
        f.write('};\n')
