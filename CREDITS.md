# 素材の出典

| 用途 | 素材 | 利用条件 |
|---|---|---|
| 街の建物と道路の形 | [Project PLATEAU](https://www.mlit.go.jp/plateau/) 3D都市モデル（東京都千代田区 2025年度、国土交通省）を加工して作成 | 公共データ利用規約（第1.0版）／[PLATEAU Site Policy](https://www.mlit.go.jp/plateau/site-policy/) |
| 人物の体・顔・髪・服 | [VRoid Studio のCC0サンプルモデル](https://opengameart.org/content/vroid-studio-cc0-models)8種を加工 | CC0（各ファイル内の表記による） |
| 歩く・殴る・倒れるなどの動き | [Quaternius](https://quaternius.com) Universal Animation Library 1・2 | CC0 |
| 一部の動き | CMU Graphics Lab Motion Capture Database（mocap.cs.cmu.edu）、BVH変換 Bruce Hahne | 自由に利用可。下記の謝辞 |
| 路面・壁・空の写真 | [Poly Haven](https://polyhaven.com) の pavement_03、concrete_pavement、worn_asphalt、concrete_wall_008、kloofendal_48d_partly_cloudy_puresky、belfast_sunset_puresky を縮小・加工 | CC0 |

The motion data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

- PLATEAU のデータは、公開リポジトリ [OK-1234/akihabara-mini-city-plateau](https://github.com/OK-1234/akihabara-mini-city-plateau) の `assets/plateau` から取得し、必要な範囲を切り出して軽くしています。配布元（G空間情報センター）の原本とは照合していません。再利用するときは PLATEAU Site Policy の最新版を確認してください
- VRoid のモデルは、公開リポジトリ madjin/vrm-samples から取得しました。使ったファイルはすべて、内部の表記が「CC0・商用利用可・利用者の制限なし」です。元の .vrm は同梱していません
- 同じ出典を、ゲームの「設定 → 素材の出典」にも表示しています
- 店や看板の絵、効果音、BGM は、すべてプログラムで描画・合成しています
