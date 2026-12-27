"""ゲームの設定（src/config）から、合成音声で書き出すセリフを集める。画面の文字と声が食い違わないよう、文はここへ書き写さない"""
import re


def lines(root):
    """[(鍵, [文の区切り…], 種類)] を返す。種類は chant（詠唱）、release（決め台詞）、special（必殺技・奥義・ユニット必殺）"""
    read = lambda f: open(f'{root}/src/config/{f}.ts', encoding='utf8').read()
    out = []
    # 詠唱と決め台詞
    for arm, body in re.findall(r"^  (\w+): \[\n(.*?)^  \],", read('verses'), re.S | re.M):
        for i, m in enumerate(re.finditer(r"v\((\[[^\]]*\]|'[^']*'),\s*'([^']*)'\)", body), 1):
            out.append((f'chant-{arm}-{i}', re.findall(r"'([^']*)'", m[1]), 'chant'))
            out.append((f'release-{arm}-{i}', [m[2]], 'release'))
    # 必殺技と奥義
    for file, key in (('specials', 'special'), ('artes', 'arte'), ('units', 'unit')):
        arm = ''
        for m in re.finditer(r"^  (\w+): \{|^ +name: '[^']*',\n(?: +read: '[^']*',\n)? +line: '([^']*)',(?:\n +cry: '([^']*)')?", read(file), re.M):
            if m[1]:
                arm = m[1]
            else:
                # 放つ瞬間の決め台詞を別に持つ技は、先の1句を詠唱の声で読む
                out.append((f'{key}-{arm}', [m[2]], 'incant' if m[3] else 'special'))
                if m[3]:
                    out.append((f'{key}-{arm}-cry', [m[3]], 'special'))
    return out


def wins(root):
    """主人公 → 勝ったときの一言"""
    s = open(f'{root}/src/config/heroes.ts', encoding='utf8').read()
    return {
        who: re.findall(r"'([^']*)'", w)
        for who, w in re.findall(r"^  (\w+): \{\n.*?^    win: \[([^\]]*)\]", s, re.S | re.M)
    }
