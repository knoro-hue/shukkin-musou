"""登場人物の組み合わせ表。body（顔・体・服）と hair を CC0 の VRoid サンプルから選び、色を替える（すべて架空の人物）
hairc/iris/vest/tie/bottom は色、mood は (表情の名前, 強さ)、cap は帽子に髪を収める指定、tris は面の数"""
FU, HM, HF, SB, SN, DK, VR, VV = 'Sakurada_Fumiriya', 'HairSample_Male', 'HairSample_Female', 'Sendagaya_Shibu', 'Sendagaya_Shino', 'Darkness_Shibu', 'Victoria_Rubin', 'Vivi'
CAST = {
    'hero': dict(body=FU, hair=HM, hairc=(74, 50, 44), iris=(150, 92, 52), vest=(46, 74, 132), tie=(222, 52, 58), tris=7600),
    # 選べる主人公
    'heroHayase': dict(body=SB, hair=VR, hairc=(118, 72, 58), iris=(60, 150, 160), vest=(70, 150, 150), tie=(248, 206, 96), bottom=(54, 66, 98), mood=('Joy', .2), tris=7600),
    'heroIwakura': dict(body=FU, hair=FU, hairc=(58, 52, 50), iris=(120, 84, 50), vest=(150, 98, 54), tie=(72, 96, 66), mood=('Fun', .3), tris=7600),
    'heroMatoba': dict(body=SN, hair=SN, hairc=(44, 46, 60), iris=(200, 90, 90), vest=(52, 54, 72), tie=(214, 60, 74), bottom=(40, 42, 56), tris=7600),
    'heroFumizuki': dict(body=HF, hair=HF, hairc=(228, 168, 96), iris=(110, 170, 80), vest=(246, 206, 92), mood=('Joy', .4), tris=7600),
    # 敵
    'tout': dict(body=HM, hair=FU, hairc=(236, 184, 92), iris=(150, 110, 40), vest=(250, 178, 60), mood=('Fun', .7), cap=1),
    'phone': dict(body=HM, hair=HM, hairc=(58, 66, 96), iris=(70, 130, 170), vest=(88, 168, 190), mood=('Sorrow', .4)),
    'ghost': dict(body=FU, hair=FU, hairc=(98, 92, 134), iris=(160, 90, 220), vest=(92, 88, 130), tie=(150, 110, 200), tone=(214, 222, 236), mood=('Sorrow', .8)),
    'ghostPaper': dict(body=FU, hair=HM, hairc=(112, 88, 140), iris=(160, 90, 220), vest=(118, 92, 142), tie=(90, 90, 140), tone=(214, 222, 236), mood=('Sorrow', .8)),
    # 幹部
    'M': dict(body=FU, hair=FU, hairc=(176, 176, 190), iris=(120, 90, 60), vest=(140, 88, 62), tie=(226, 170, 60), mood=('Angry', .9), tris=7600),
    'C': dict(body=DK, hair=DK, mood=('Angry', .8), tris=7600),
    'G': dict(body=HM, hair=HM, hairc=(244, 150, 52), iris=(210, 100, 40), vest=(62, 164, 104), tone=(255, 226, 204), mood=('Angry', .7), tris=7600),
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
    'walk1': dict(body=FU, hair=HM, hairc=(70, 62, 62), vest=(80, 92, 116), tie=(90, 130, 190), tris=1900, size=512),
    'walk2': dict(body=SB, hair=SB, hairc=(134, 88, 70), vest=(236, 214, 178), tie=(230, 120, 110), bottom=(98, 120, 164), tris=1900, size=512),
    'walk3': dict(body=HM, hair=FU, hairc=(94, 76, 66), vest=(120, 176, 200), tris=1900, size=512),
}
