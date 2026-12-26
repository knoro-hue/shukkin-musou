"""書体を、ゲームで使う文字だけに絞って軽くする。
python3 -I tools/font/subset.py <書体のフォルダ>   （要 fonttools, brotli。配布元は CREDITS.md）
"""
import pathlib, sys
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
text = ''.join(p.read_text() for p in [*sorted((ROOT / 'src').rglob('*.ts')), ROOT / 'index.html'])
kana = ''.join(chr(c) for c in [*range(0x3041, 0x3097), *range(0x30A1, 0x30FD)])
chars = ''.join(sorted({c for c in text + kana + '０１２３４５６７８９、。「」『』（）！？ー…―〜・％＋−' if ord(c) > 126}))
(ROOT / 'src/font/chars.txt').write_text(chars)
ascii_ = ''.join(map(chr, range(32, 127)))
for src, out, use in [
    ('ZenKakuGothicNew-Medium', 'text', ascii_ + chars),
    ('ZenKakuGothicNew-Bold', 'bold', ascii_ + chars),
    ('ZenOldMincho-Bold', 'title', ascii_ + chars),
    ('Rajdhani-SemiBold', 'latin', ascii_ + '×±·–'),
]:
    f = TTFont(pathlib.Path(sys.argv[1]) / f'{src}.ttf')
    o = subset.Options()
    o.layout_features = ['kern', 'palt'] if out != 'latin' else ['kern']
    o.hinting = False
    s = subset.Subsetter(o)
    s.populate(text=use)
    s.subset(f)
    f.flavor = 'woff2'
    p = ROOT / f'src/font/{out}.woff2'
    f.save(p)
    print(out, p.stat().st_size, '無い文字', ''.join(c for c in use if ord(c) not in f.getBestCmap()))
