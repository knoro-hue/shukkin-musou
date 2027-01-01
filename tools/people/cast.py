"""登場人物の組み合わせ表。body（顔・体・服）と hair を CC0 の VRoid サンプルから選び、色を替える（すべて架空の人物）
hairc/iris/vest/tie/bottom は色、mood は (表情の名前, 強さ)、cap は帽子に髪を収める指定、tris は面の数"""
FU, HM, HF, SB, SN, DK, VR, VV, VT = 'Sakurada_Fumiriya', 'HairSample_Male', 'HairSample_Female', 'Sendagaya_Shibu', 'Sendagaya_Shino', 'Darkness_Shibu', 'Victoria_Rubin', 'Vivi', 'Vita'
# VRoid の公式サンプル（正式版）。CC0 ではないが、改変・商用・再配布が許可されている。顔と髪に使う（条件は CREDITS.md）
AA, AC = 'AvatarSample_A', 'AvatarSample_C'
CAST = {
    # 敵
    'tout': dict(body=HM, hair=FU, hairc=(236, 184, 92), iris=(150, 110, 40), vest=(250, 178, 60), mood=('Fun', .7), cap=1),
    'phone': dict(body=HM, hair=HM, hairc=(58, 66, 96), iris=(70, 130, 170), vest=(88, 168, 190), mood=('Sorrow', .4)),
    'ghost': dict(body=FU, hair=FU, hairc=(98, 92, 134), iris=(160, 90, 220), vest=(92, 88, 130), tie=(150, 110, 200), tone=(214, 222, 236), mood=('Sorrow', .8)),
    'ghostPaper': dict(body=FU, hair=HM, hairc=(112, 88, 140), iris=(160, 90, 220), vest=(118, 92, 142), tie=(90, 90, 140), tone=(214, 222, 236), mood=('Sorrow', .8)),
    # 幹部
    'M': dict(body=FU, hair=FU, hairc=(176, 176, 190), iris=(120, 90, 60), vest=(140, 88, 62), tie=(226, 170, 60), mood=('Angry', .9), tris=8200),
    'C': dict(body=DK, hair=DK, mood=('Angry', .8), tris=8200),
    'G': dict(body=HM, hair=HM, hairc=(244, 150, 52), iris=(210, 100, 40), vest=(62, 164, 104), tone=(255, 226, 204), mood=('Angry', .7), tris=8200),
    # 街の人
    'staff': dict(body=FU, hair=FU, hairc=(72, 62, 66), iris=(80, 120, 80), vest=(60, 104, 176), tie=(240, 168, 60), mood=('Joy', .3), cap=1),
    'mint': dict(body=VV, hair=VV, mood=('Fun', .5)),
    'student': dict(body=HM, hair=HM, hairc=(86, 78, 72), iris=(90, 140, 70), vest=(158, 200, 104)),
    'uncle': dict(body=HM, hair=FU, hairc=(206, 204, 204), iris=(110, 90, 70), vest=(168, 128, 96), mood=('Fun', .5)),
    'alex': dict(body=HM, hair=FU, hairc=(248, 206, 110), iris=(70, 150, 220), vest=(72, 96, 150), mood=('Fun', .6)),
    'oda': dict(body=FU, hair=HM, hairc=(56, 60, 76), iris=(90, 90, 110), vest=(104, 128, 168), tie=(70, 140, 210), mood=('Sorrow', .5)),
    'guard': dict(body=FU, hair=FU, hairc=(150, 148, 152), iris=(90, 80, 64), vest=(56, 100, 142), tie=(40, 50, 80), cap=1),
    # 社内の人
    'reception': dict(body=SB, hair=VR, hairc=(150, 92, 70), iris=(80, 140, 210), vest=(104, 160, 214), tie=(244, 140, 150), bottom=(84, 112, 160), mood=('Joy', .25)),
    'kawabe': dict(body=FU, hair=FU, hairc=(186, 182, 180), iris=(110, 96, 74), vest=(142, 146, 138), tie=(120, 96, 80), mood=('Sorrow', .4)),
    'morishita': dict(body=HF, hair=SB, hairc=(156, 94, 72), iris=(180, 110, 70), vest=(248, 172, 172), mood=('Fun', .4)),
    'kuroki': dict(body=FU, hair=FU, hairc=(66, 66, 92), iris=(140, 100, 200), vest=(74, 78, 104), tie=(156, 104, 206)),
    'sakura': dict(body=SB, hair=VV, hairc=(226, 156, 128), iris=(80, 170, 120), vest=(222, 196, 160), tie=(120, 170, 110), bottom=(126, 98, 92)),
    'noguchi': dict(body=FU, hair=HM, hairc=(96, 80, 74), iris=(120, 90, 60), vest=(84, 146, 112), tie=(210, 190, 90), mood=('Fun', .6)),
    'tamura': dict(body=FU, hair=FU, hairc=(170, 108, 70), iris=(180, 120, 60), vest=(128, 146, 176), tie=(232, 96, 70), mood=('Joy', .3)),
    'ichinose': dict(body=SN, hair=SN, hairc=(64, 58, 98), iris=(120, 104, 220), vest=(110, 90, 156), tie=(236, 196, 90), bottom=(66, 58, 92)),
    # 通行人
    'walk1': dict(body=FU, hair=HM, hairc=(70, 62, 62), vest=(80, 92, 116), tie=(90, 130, 190), tris=1900, size=512, wisps=0),
    'walk2': dict(body=SB, hair=SB, hairc=(134, 88, 70), vest=(236, 214, 178), tie=(230, 120, 110), bottom=(98, 120, 164), tris=1900, size=512, wisps=0),
    'walk3': dict(body=HM, hair=FU, hairc=(94, 76, 66), vest=(120, 176, 200), tris=1900, size=512, wisps=0),
}

# 選べる主人公。頭（顔・髪）と服を掛け合わせる。名前は「主人公-服」
TRIS, SIZE = 11800, 1536
HEADS = {
    'taira': dict(face=AA, hair=AA, hairc=(118, 72, 58), iris=(60, 150, 160)),
    'hayase': dict(face=AC, hair=AC, hairc=(74, 50, 44), iris=(150, 92, 52)),
    'iwakura': dict(face=AC, hair=FU, hairc=(58, 52, 50), iris=(120, 84, 50)),
    'matoba': dict(face=AC, hair=VT, hairc=(120, 128, 152), iris=(90, 120, 190)),
    'fumizuki': dict(face=AC, hair=FU, hairc=(236, 178, 92), iris=(110, 160, 80), mood=('Joy', .1)),
}
# 服。素材（cloth）と形（ゆとり・丈・肩・襟・ズボンの太さ）を変えて、遠目でも見分けられるようにする
WHITE, GOLD, HORN, DARK = (240, 242, 247), (226, 184, 92), (92, 66, 44), (38, 38, 46)
tone = lambda c, k: tuple(min(255, max(0, round(x * k))) for x in c)
blend = lambda a, b, k: tuple(round(x + (y - x) * k) for x, y in zip(a, b))
GREY, NAVY = (150, 156, 168), (38, 52, 92)
def wear(kind, main, accent=(230, 226, 216), art='reg'):
    """kind は服装、main は布の色、accent は首の高いニットの色。ネクタイは絹で、布が青いか暗いならグレー、ほかは紺"""
    silk = NAVY if sum(main) > 330 and main[2] < main[0] + 24 else GREY; tie = dict(col=silk, col2=tone(silk, 1.75 if silk == NAVY else 1.32), art=art); shirt = dict(form='collar', cloth='plain', col=WHITE)
    if kind == 'suit': # 細身の2つボタン。濃い無地の毛織り
        return dict(inner=shirt, tie=tie, over=dict(form='jacket', cloth='twill', col=main, long=.1, slim=.9, stance=.2, rows=2, lapel=.044, pad=.005, ease=.001, flare=.006, button=tone(main, .55), chief=WHITE), pants=dict(cloth='twill', col=main, wide=.05, ease=.001, hem=.002))
    if kind == 'three': # 三つ揃い。縦縞、張った肩、剣先の襟
        return dict(inner=dict(shirt, col=(222, 230, 244)), tie=tie, vest=dict(form='vest', cloth='pin', col=tone(main, 1.12), long=-.045, slim=1, stance=.42, rows=5, step=.052, away=2.6, last=.2, button=tone(main, .5)),
            over=dict(form='jacket', cloth='pin', col=main, long=.125, slim=.75, stance=.1, rows=1, lapel=.056, collar='peak', pad=.016, ease=.003, flare=.008, button=tone(main, .5), chief=WHITE), pants=dict(cloth='pin', col=main, wide=.25, ease=.003, hem=.006, cuff=1))
    if kind == 'double': # 4つボタンのダブル。四角い箱形、広い襟、太いズボン
        return dict(inner=dict(shirt, col=(46, 46, 56), cloth='satin', button=(120, 120, 130)), tie=dict(tie, art='plain'), over=dict(form='jacket', cloth='glen', col=main, long=.15, slim=.15, stance=.12, over=.075, rows=2, step=.105, away=0, straight=1, lapel=.066, collar='peak', pad=.017, ease=.007, flare=.004, arm=.009, button=GOLD, chief=WHITE), pants=dict(cloth='glen', col=main, wide=.42, ease=.005, hem=.008, cuff=1))
    if kind == 'blazer': # 紺の上着に金ボタン、貼り付けポケット、明るい綿のズボン
        return dict(inner=dict(shirt, cloth='stripe', col=(236, 242, 252)), tie=dict(tie, art='knit'), over=dict(form='jacket', cloth='flannel', col=main, long=.08, slim=.6, stance=.3, rows=3, step=.085, lapel=.04, patch=1, pad=.002, ease=.003, flare=.006, button=GOLD), pants=dict(cloth='twill', col=(206, 184, 146), wide=.25, ease=.004, hem=.001, belt=(112, 66, 36)))
    if kind == 'tweed': # ざっくりした毛織りの上着に、首の高いニット
        return dict(inner=dict(form='turtle', cloth='cable', col=accent, loose=.005), over=dict(form='jacket', cloth='tweed', col=main, long=.09, slim=.4, stance=.28, rows=3, step=.088, lapel=.046, patch=1, pad=.004, ease=.006, flare=.008, arm=.008, button=HORN), pants=dict(cloth='cord', col=(96, 72, 52), wide=.45, ease=.006, hem=.008, crease=0))
    if kind == 'knit': # 長めの編みの羽織り。落ちた肩、開いた襟元
        return dict(inner=dict(shirt, cloth='linen', open=.075, col=(244, 240, 230)), over=dict(form='cardigan', cloth='knit', col=main, long=.17, slim=.2, stance=.34, rows=4, step=.085, away=.7, last=.26, pad=0, ease=.01, flare=.012, arm=.013, bell=.004, patch=1, button=HORN, curve=.8, stand=.02), pants=dict(cloth='twill', col=(74, 78, 92), wide=.1, ease=.002, hem=.0))
    if kind == 'vest': # 上着なし。体に沿うベストと、袖に張りのある長袖シャツ
        return dict(inner=dict(shirt, cloth='stripe', col=(232, 238, 250), loose=.008), tie=tie, vest=dict(form='vest', cloth='herring', col=main, long=-.03, slim=1, stance=.36, rows=5, step=.054, away=2.6, last=.215, button=GOLD), pants=dict(cloth='herring', col=tone(main, .72), wide=.2, ease=.003, hem=.004))
    if kind == 'coat': # ひざまでの長い外套。大きな襟と、広がる裾
        return dict(inner=shirt, tie=dict(tie, art='plain'), over=dict(form='coat', cloth='flannel', col=main, long=.42, slim=.25, stance=.2, rows=3, step=.1, away=.12, last=.24, lapel=.066, pad=.01, ease=.009, flare=.032, arm=.011, bell=.004, sway=.97, button=tone(main, .5), short=-.014), pants=dict(cloth='plain', col=(44, 46, 58), wide=.1, ease=.002, hem=.002))
WEARS = ('suit', 'three', 'double', 'blazer', 'tweed', 'knit', 'vest', 'coat')
# 主人公ごとの色。服ごとの布の色と、首の高いニットの色
COLOR = {
    'taira': (dict(suit=(58, 92, 116), three=(74, 58, 84), double=(150, 138, 128), blazer=(40, 58, 104), tweed=(112, 128, 116), knit=(92, 160, 156), vest=(64, 122, 126), coat=(206, 172, 128)), (236, 226, 208)),
    'hayase': (dict(suit=(42, 58, 104), three=(48, 52, 72), double=(108, 116, 136), blazer=(34, 48, 92), tweed=(98, 104, 122), knit=(58, 78, 130), vest=(56, 76, 122), coat=(56, 60, 78)), (178, 186, 204)),
    'iwakura': (dict(suit=(92, 70, 56), three=(74, 54, 46), double=(142, 118, 92), blazer=(36, 66, 60), tweed=(138, 100, 66), knit=(134, 88, 54), vest=(122, 84, 56), coat=(110, 78, 54)), (226, 206, 172)),
    'matoba': (dict(suit=(74, 74, 88), three=(62, 56, 92), double=(112, 108, 130), blazer=(48, 44, 88), tweed=(110, 104, 128), knit=(112, 100, 156), vest=(88, 80, 128), coat=(78, 82, 100)), (62, 60, 80)),
    'fumizuki': (dict(suit=(94, 108, 142), three=(52, 74, 104), double=(188, 172, 140), blazer=(44, 78, 132), tweed=(164, 134, 88), knit=(222, 176, 84), vest=(186, 146, 66), coat=(178, 146, 98)), (244, 238, 224)),
}
for who, head in HEADS.items():
    cols, soft = COLOR[who]; girl = who == 'taira'
    for k in WEARS: CAST[f'{who}-{k}'] = dict(head, body=HF if girl else HM, wear=wear(k, cols[k], soft, 'dot' if k == 'three' else 'reg'), tris=TRIS, size=SIZE, wisps=84, **(dict(shoes=SB) if girl else {}))

# 会社の人と通行人にも、同じ仕立ての服を着せる（服装、布の色、首の高いニットの色）
WORK = {
    'M': ('three', (34, 44, 88)), 'G': ('blazer', (150, 40, 30)),
    'ghost': ('suit', (92, 88, 130)), 'ghostPaper': ('vest', (118, 92, 142)), 'oda': ('suit', (96, 116, 150)),
    'reception': ('suit', (84, 124, 176)), 'kawabe': ('three', (92, 96, 92)), 'morishita': ('knit', (214, 138, 142)), 'kuroki': ('coat', (58, 60, 80)),
    'sakura': ('tweed', (196, 168, 132), (244, 238, 228)), 'noguchi': ('vest', (72, 92, 86)), 'tamura': ('blazer', (62, 86, 134)), 'ichinose': ('double', (90, 90, 108)),
    'uncle': ('knit', (146, 112, 84)), 'student': ('blazer', (92, 116, 72)), 'alex': ('tweed', (92, 104, 134), (226, 222, 212)),
    'walk1': ('suit', (74, 84, 106)), 'walk2': ('coat', (206, 180, 140)), 'walk3': ('knit', (98, 146, 166)),
}
# 会社の人にも公式サンプルの顔を混ぜる。似すぎないよう、髪・瞳の色・表情は1人ずつ変えてある
FRESH = dict(reception=AA, morishita=AA, sakura=AA, oda=AC, kuroki=AC, tamura=AC, kawabe=AC)
for who, w in WORK.items():
    if who in FRESH: CAST[who]['face'] = FRESH[who]
    c = CAST[who]; girl = who in ('reception', 'morishita', 'sakura', 'ichinose', 'walk2'); c.setdefault('face', c['body'])
    for k in ('vest', 'tie', 'bottom'): c.pop(k, None)
    c.update(body=HF if girl else HM, wear=wear(*w), tris=round(c.get('tris', 6400) * .9), **(dict(shoes=SB) if girl else {}))

# 役職者。近くでは public/foes のモデルの頭を載せる（src/config/foebodies.ts）ので、遠くの姿も髪と瞳の色をそろえておく
SILK = (200, 30, 48)
def boss(face, hair, hairc, iris, kind, col, tie=None, **kw):
    w = wear(kind, col)
    if tie and 'tie' in w: w['tie'] = dict(w['tie'], col=tie, col2=tone(tie, 1.3))
    return dict(dict(body=HM, face=face, hair=hair, hairc=hairc, iris=iris, wear=w, mood=('Angry', .5), tris=7600), **kw)
CAST.update({
    'president': boss(AC, AC, (214, 218, 232), (200, 40, 50), 'coat', (214, 212, 222), SILK),
    'mido': boss(AC, AC, (48, 40, 66), (176, 112, 255), 'coat', (30, 26, 42), (120, 70, 190)),
    'hiruma': boss(HM, HM, (232, 192, 96), (170, 50, 36), 'double', (116, 20, 40)),
    'iiboshi': boss(FU, FU, (122, 74, 192), (224, 160, 48), 'three', (72, 40, 112), (224, 170, 60)),
    'nagashima': boss(HM, HM, (31, 74, 80), (64, 192, 176), 'suit', (20, 52, 60), (64, 192, 176)),
    'kitamura': boss(FU, FU, (154, 164, 180), (80, 128, 192), 'double', (62, 72, 92)),
    'iiuchi': boss(HM, HM, (192, 48, 40), (240, 160, 32), 'vest', (34, 32, 42), SILK),
    'joker': boss(VT, VT, (236, 238, 246), (90, 200, 90), 'double', (232, 228, 240)),
    'joker2': boss(AC, AC, (232, 232, 240), (64, 255, 144), 'double', (30, 26, 36)),
    'maejima': dict(body=SB, hair=SN, hairc=(74, 58, 112), iris=(230, 200, 80), vest=(34, 30, 44), tie=(230, 90, 170), bottom=(206, 112, 146), mood=('Angry', .4), tris=7600),
})
CAST['M'].update(hair=FU, hairc=(216, 176, 88), iris=(48, 96, 192)); CAST['G'].update(hairc=(240, 120, 24), iris=(48, 160, 96), tone=(255, 240, 228))
