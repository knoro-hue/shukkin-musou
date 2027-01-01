"""配布元の曲を、継ぎ目なく繰り返せる軽いMP3にする。使い方: python3 convert.py 元の曲のフォルダ public/bgm [曲の名前…]
前後に0.25秒ずつ反対側の端を足し、MP3の先頭の空白がずれても継ぎ目に影響しないようにする。"""
import array
import subprocess as sp,re,os,sys
import concurrent.futures as cf
SRC,OUT,*ONLY=sys.argv[1:]; os.makedirs(OUT,exist_ok=True)
M={'title':'cool_city_bpm124.ogg','town':'urban_theme_bpm115.ogg','office':'urban_shop_bpm92.ogg','home':'chilllofir-loop.ogg','fight':'hard_battle_2_bpm140.ogg','boss':'hard_boss_battle_1_bpm200.ogg','joker':'boss_battle_9_metal_loop.wav','last':'heavy_boss_battle_1_bpm200.ogg','rage':'hard_boss_battle_2_bpm210.ogg','result':'joyfully_loop_bpm170.ogg',
 # 次の3曲は、OpenGameArt の CC0 を集めた Hugging Face の nyuuzyou/OpenGameArt-CC0 から。metal2 は、前奏と繰り返しの2つをつないだもの
 'leader':'jrpg_battle_loop.mp3','exec':'metal2.wav','throne':'epic_boss_battle.wav'}
def go(kv):
    k,f=kv; p=f'{SRC}/{f}'
    raw=sp.run(['ffmpeg','-v','error','-i',p,'-ac','2','-ar','44100','-f','s16le','-'],capture_output=True).stdout
    n=len(raw)//4; L=re.search(r'I:\s+(-[\d.]+) LUFS\s+Threshold',sp.run(['ffmpeg','-hide_banner','-i',p,'-af','ebur128=framelog=quiet','-f','null','-'],capture_output=True,text=True).stderr).group(1)
    a=array.array('h',raw)
    if k in ('joker','result','leader','exec','throne'): # 端の段差が大きい曲は3ミリ秒だけなめらかにする
        for i in range(132):
            for q in (i,n-1-i):
                for c in (0,1): a[q*2+c]=int(a[q*2+c]*i/132)
        raw=a.tobytes()
    pad=int(.25*44100)*4; w=raw[-pad:]+raw+raw[:pad*2]; g=-15-float(L)
    sp.run(['ffmpeg','-v','error','-y','-f','s16le','-ar','44100','-ac','2','-i','-','-af',f'volume={g}dB,alimiter=limit=0.89:level=false:latency=true','-c:a','libmp3lame','-b:a','96k','-map_metadata','-1',f'{OUT}/{k}.mp3'],input=w,check=True)
    j=max(abs(a[0]-a[-2]),abs(a[1]-a[-1]))
    return f"  {k}: {n/44100:.4f}, // {f} {L}LUFS 継ぎ目の段差{j} {os.path.getsize(f'{OUT}/{k}.mp3')//1024}KB"
with cf.ThreadPoolExecutor(4) as e: print('\n'.join(e.map(go,[q for q in M.items() if not ONLY or q[0] in ONLY])))
