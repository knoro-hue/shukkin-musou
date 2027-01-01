# 題名の1枚絵

`public/title/cover.webp`（1290×2796）と `public/title/logo.webp` の作り方。

1. `town.html`：秋葉原駅とベルサール秋葉原の背景を描く。写真は形の参考にしただけで、画像は使っていない
2. `hero.html`：主人公（腕組み）と武器を、透けた素材として書き出す
3. どちらのページも、`?port=` の番号で待つ受け側へ生の画素を送る。開発用サーバー（`npx vite`）で開き、受け取った物を1つのフォルダに保存する
4. `python3 compose.py <フォルダ> cover.webp`：筆の跡・光・火の粉を入れて重ねる（numpy・opencv・Pillow）
5. `logo.html`：題名の字。透けた背景のまま撮る

主人公の3Dモデルの条件は CREDITS.md を参照。
