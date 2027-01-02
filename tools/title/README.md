# 題名の後ろで流す映像

夜の摩天楼を飛び回って戦う、専用の振り付けを1コマずつ撮り、動きのぶれと光を重ねてつないだものです。`public/title/night.mp4`（約10秒で一周、音なし）と、流れ始めるまで見せる1枚目 `cover.webp` を作ります。

- `set.js` … 街・月・斬撃・火花・影の敵。`cuts.js` … 場面ごとの振り付けとカメラ
- `shoot.mjs` … 撮影。`join.py` … 仕上げ（動きのぶれ・光のにじみ・色）

1. `npm run build` の後、作業用のフォルダで `cat set.js cuts.js > all.js`
2. `node shoot.mjs all.js fr 0 15.56 0.05 720 5` で全コマを書き出す（最後の数は、1コマの中をいくつに分けて撮るか。斬撃の場面だけ10にした）。0.05秒おきに撮り30fpsでつなぐので、1.5倍の速さになる
3. `python3 join.py fr night.mp4 27` でつなぐ（opencv と ffmpeg が要る）。1枚目を webp にして `cover.webp` へ置く

ゲームの中では、iPhone の自動再生の制限に左右されないよう、動画として再生せず、1コマずつ読み解いて描いている（`src/ui/filmcore.ts`）。

場面の長さを変えたら、`join.py` の `CUTS` もそろえる。
