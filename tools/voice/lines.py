"""ゲームの設定（src/config）から、合成音声で書き出すセリフを集める。画面の文字と声が食い違わないよう、文はここへ書き写さない"""
import re


def lines(root):
    """[(鍵, [文の区切り…], 種類)] を返す。種類は chant（詠唱）、release（決め台詞）、incant（必殺技の始めの一言）、cry（放つ瞬間の技名）"""
    read = lambda f: open(f'{root}/src/config/{f}.ts', encoding='utf8').read()
    out = []
    # 詠唱と決め台詞
    for arm, body in re.findall(r"^  (\w+): \[\n(.*?)^  \],", read('verses'), re.S | re.M):
        for i, m in enumerate(re.finditer(r"v\(('[^']*'), '([^']*)'\)", body), 1):
            out.append((f'chant-{arm}-{i}', re.findall(r"'([^']*)'", m[1]), 'chant'))
            # 空の決め台詞は、何も言わない技
            if m[2]:
                out.append((f'release-{arm}-{i}', [m[2]], 'release'))
    # 変身して構えるときの一言
    rises = re.search(r"RISES = \[([^\]]*)\]", read('flourish'))[1]
    out += [(f'rise-{i}', [t], 'chant') for i, t in enumerate(re.findall(r"'([^']*)'", rises), 1)]
    # 必殺技・奥義。始めの一言（溜め）と、放つ瞬間の技名（解放）を、必ず別の音源に分ける
    for file, key in (('specials', 'special'), ('artes', 'arte')):
        arm = ''
        for m in re.finditer(
            r"^  (\w+): \{|^ +name: '([^']*)',\n(?: +read: '([^']*)',\n)? +line: '([^']*)',(?:\n +area: '\w+',)?(?:\n +cry: '([^']*)')?", read(file), re.M
        ):
            if m[1]:
                arm = m[1]
                continue
            out.append((f'{key}-{arm}', [m[4]], 'incant'))
            out.append((f'{key}-{arm}-cry', [m[5] or (m[3] or m[2]).replace('・', '、') + '！'], 'cry'))
    return out


def wins(root):
    """主人公 → 勝ったときの一言"""
    s = open(f'{root}/src/config/heroes.ts', encoding='utf8').read()
    return {
        who: re.findall(r"'([^']*)'", w)
        for who, w in re.findall(r"^  (\w+): \{\n.*?^    win: \[([^\]]*)\]", s, re.S | re.M)
    }


def words(root):
    """進行役のもちゃの言葉 → [(鍵, 文)]"""
    read = lambda f: open(f'{root}/src/{f}.ts', encoding='utf8').read()
    out = [(f'tip-{k}', t) for k, t in re.findall(r"^  '?([a-z-]+)'?: '([^']+)',$", read('config/guide'), re.M)]
    # 初戦の手ほどき。見出しと説明を続けて言う
    lesson = re.search(r'^  lesson: \{\n(.*?)^  \},', read('config/dialogue'), re.S | re.M)[1]
    out += [(f'tip-{k}', f'{a}{"" if a[-1] in "！。？" else "。"}{b}') for k, a, b in re.findall(r"(\w+): \[\s*'([^']*)',\s*'([^']*)',?\s*\]", lesson)]
    # ごはんをもらったときの鳴き声。文字は画面に出さない
    out += [('tip-meow-1', 'にゃーん'), ('tip-meow-2', 'んにゃあーん')]
    # 手当ての場面
    return out + [(f'tip-{k}', t) for k, t in re.findall(r"yield mew\('([\w-]+)', '([^']*)'\)", read('story/script'))]


def vows(root):
    """冒頭と初日の場面で、主人公が話す言葉 → [(鍵, 文)]"""
    read = lambda f: open(f'{root}/src/{f}.ts', encoding='utf8').read()
    out = re.findall(r"key: '([\w-]+)',\s*text: '([^']*)'", read('config/prologue'))
    # 文の空いた場面（屋上へ跳ぶ所）は録らない
    out = [q for q in out if q[1]]
    return [(f'say-{k}', t) for k, t in out + re.findall(r"yield vow\('([\w-]+)', '([^']*)'\)", read('story/script'))]


def meets(root):
    """街で絡んでくるときの台詞 → [(人, 声の種類, 文)]"""
    s = open(f'{root}/src/story/script.ts', encoding='utf8').read()
    one = re.findall(r"^    id: '(\w+)',\n(?:    (?!id:).*\n)*?    voice: '(\w+)',\n    rage: '([^']*)',", s, re.M)
    return one + re.findall(r"^  (\w+): \{ voice: '(\w+)', rage: '([^']*)' \},", s, re.M)
