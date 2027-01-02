# 題名の後ろで流す映像

ゲームの画面を1コマずつ書き出し、ぼかしと光を重ねてつないだものです。`public/title/night.mp4`（19秒で一周、音なし）と、読み込み中に見せる1枚目 `cover.webp` を作ります。

1. `npm run build` の後、作業用のフォルダに `mv` を作り、`node tools/title/shoot.mjs all 0`〜`3` で4場面を書き出す（`still` なら各場面3枚だけ）
2. `python3 tools/title/join.py 26` でつなぐ（opencv と ffmpeg が要る）。できた `movie.mp4` を `public/title/night.mp4` へ、`mv/v0.png` を webp にして `cover.webp` へ置く
