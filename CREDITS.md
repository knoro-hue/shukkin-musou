# 素材の出典

ゲームそのものの利用の決まりは [`TERMS.md`](TERMS.md) にあります。

| 用途 | 素材 | 利用条件 |
|---|---|---|
| 街の建物と道路の形 | [Project PLATEAU](https://www.mlit.go.jp/plateau/) 3D都市モデル（東京都千代田区 2025年度、国土交通省）を加工して作成 | 公共データ利用規約（第1.0版）／[PLATEAU Site Policy](https://www.mlit.go.jp/plateau/site-policy/) |
| 人物の体・髪・一部の顔・服 | [VRoid Studio のCC0サンプルモデル](https://opengameart.org/content/vroid-studio-cc0-models)8種を加工。スーツなどの服は `tools/people/tailor.py` で独自に作成 | CC0（各ファイル内の表記による） |
| 一部の社員の顔・髪 | pixiv の VRoid 公式サンプル [AvatarSample_A・AvatarSample_C](https://vroid.pixiv.help/hc/en-us/articles/4402394424089) を加工 | 公式の利用条件（改変・商用・再配布可、表記不要。著作権は放棄されていない。CC0 としての再配布と、ファイルの有料配布は不可） |
| 名のある敵（近くで見せるモデル） | `public/foes`。VRoid Studio のCC0サンプル（Darkness Shibu・Vita・Sakurada Fumiriya・HairSample_Male）と、pixiv の公式サンプル AvatarSample_B・AvatarSample_C を、`tools/vrm/foe.py` で貼り絵を縮めて使用。髪と目の色はゲーム側で変更 | 前の4体は CC0（各ファイル内の表記による）。AvatarSample_B・C は上の公式の利用条件に従う |
| 主人公の3Dモデル（`public/models/hero.bin`） | [Quanstella（クアンステーラ）](https://moyashichan.booth.pm/items/5922294)、もやしちゃん（もやししなしな）。部品と表情を整理し、ふだんのスーツと短い髪を独自に足して使用 | VN3ライセンス（個人利用・改変・ソフトウェアへの組み込み可。**モデルデータの再配布は禁止**。このファイルを取り出して使わないでください） |
| 歩く・殴る・倒れるなどの動き | [Quaternius](https://quaternius.com) Universal Animation Library 1・2 | CC0 |
| 蹴り・宙返り・側転・旋回の動き | CMU Graphics Lab Motion Capture Database（mocap.cs.cmu.edu）、BVH変換 Bruce Hahne | 自由に利用可。下記の謝辞 |
| 猫の歩き・走りの動き | Khronos [glTF Sample Assets の Fox](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox)。動きは tomkranis、glTF への変換は @AsoboStudio と @scurest。関節の角度だけを取り出し、猫の体に合わせて加工（元の3Dモデルは不使用） | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 書体 | [Zen Kaku Gothic New](https://github.com/googlefonts/zen-kakugothic)、[Zen Old Mincho](https://github.com/googlefonts/zen-oldmincho)、[Rajdhani](https://github.com/itfoundry/rajdhani) から使う文字だけを抜き出し（`src/font`） 。題名の絵の字は [Cinzel](https://github.com/NDISCOVER/Cinzel) | SIL Open Font License 1.1（`src/font/OFL-*.txt`） |
| 路面・壁・空の写真 | [Poly Haven](https://polyhaven.com) の pavement_03、concrete_pavement、worn_asphalt、concrete_wall_008、kloofendal_48d_partly_cloudy_puresky、belfast_sunset_puresky を縮小・加工 | CC0 |
| BGM（題名・街・会社） | MintoDog の [Cool City](https://opengameart.org/content/cool-city)、[Urban Theme](https://opengameart.org/content/urban-theme)、[Urban Shop](https://opengameart.org/content/urban-shop) | CC0 |
| BGM（リーダー戦） | HydroGene の [JRPG Epic Rock Battle Theme #1](https://opengameart.org/content/jrpg-epic-rock-battle-theme-1) | CC0 |
| BGM（幹部戦） | nene の [Boss Battle #2 Symphonic Metal](https://opengameart.org/content/boss-battle-2-symphonic-metal)（前奏と繰り返しをつないで使用） | CC0 |
| BGM（永井・御堂戦） | Juhani Junkala（SubspaceAudio）の [Boss Battle Music](https://opengameart.org/content/boss-battle-music) | CC0 |
| BGM（喧嘩・蛭間・最終戦2曲・結果） | MintoDog の [Hard Battle 2](https://opengameart.org/content/hard-battle-2)、[Hard Boss Battle 1](https://opengameart.org/content/hard-boss-battle-1)、[Heavy Boss Battle 1](https://opengameart.org/content/heavy-boss-battle-1)、[Hard Boss Battle 2](https://opengameart.org/content/hard-boss-battle-2)、[Joyfully](https://opengameart.org/content/joyfully) | CC0 |
| BGM（ジョーカー戦） | nene の [Boss Battle #9 Metal](https://opengameart.org/content/boss-battle-9-metal) | CC0 |
| BGM（自宅） | omfgdude の [Chill lofi inspired](https://opengameart.org/content/chill-lofi-inspired)（[qubodup によるループ編集](https://opengameart.org/content/chill-lofi-inspired-loop-edit)） | CC0 |
| 戦いの効果音 | OpenGameArt.org の録音素材を重ねて加工：[75-cc0-breaking-falling-hit-sfx](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx)、[100-cc0-metal-and-wood-sfx](https://opengameart.org/content/100-cc0-metal-and-wood-sfx)、[20-sword-sound-effects-attacks-and-clashes](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes)、[80-cc0-rpg-sfx](https://opengameart.org/content/80-cc0-rpg-sfx)、[100-cc0-sfx-2](https://opengameart.org/content/100-cc0-sfx-2)、[swishes-sound-pack](https://opengameart.org/content/swishes-sound-pack)、[battle-sound-effects](https://opengameart.org/content/battle-sound-effects)、[rpg-sound-pack](https://opengameart.org/content/rpg-sound-pack)、[37-hitspunches](https://opengameart.org/content/37-hitspunches)、[gunshots](https://opengameart.org/content/gunshots)、[gunshot-sound-effect](https://opengameart.org/content/gunshot-sound-effect)、[gunshot-sounds](https://opengameart.org/content/gunshot-sounds)、[25-cc0-bang-firework-sfx](https://opengameart.org/content/25-cc0-bang-firework-sfx)、[chunky-explosion](https://opengameart.org/content/chunky-explosion)、[muffled-distant-explosion](https://opengameart.org/content/muffled-distant-explosion)、[freeze-spell-0](https://opengameart.org/content/freeze-spell-0)、[earth-element-magic-spell](https://opengameart.org/content/earth-element-magic-spell)、[synthesized-fire-sound-effect](https://opengameart.org/content/synthesized-fire-sound-effect)、[cure-magic](https://opengameart.org/content/cure-magic) | CC0（battle-sound-effects は複数の条件から CC0 を選択） |
| シャワーの水音・料理の焼ける音 | annatabernero の「[Shower](https://freesound.org/s/223321/)」と、Qwirkie の「[Sizzling meat 2](https://freesound.org/s/341937/)」。[FSD50K](https://huggingface.co/datasets/Fhrozen/FSD50k) に収録の音源を取り寄せ、継ぎ目なく繰り返せる形に加工（`tools/sfx/flow.py`） | CC0（音源ごとの表記による） |
| 声（主人公・もちゃ・敵の全ての声） | AIの音声合成 [Irodori-TTS](https://github.com/Aratako/Irodori-TTS)（[v5-Small](https://huggingface.co/Aratako/Irodori-TTS-v5-Small)）で事前に書き出し（`tools/voice/speak.py`）。声は文章の説明から作った架空のもので、特定の人の声はまねていない | MIT License。モデルの利用条件として、本人の同意のない声の模倣・なりすまし・誤情報への利用は禁止 |

- VRM の読み込みには [@pixiv/three-vrm](https://github.com/pixiv/three-vrm)（MIT License、pixiv Inc.）を使っています

The motion data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

- PLATEAU のデータは、公開リポジトリ [OK-1234/akihabara-mini-city-plateau](https://github.com/OK-1234/akihabara-mini-city-plateau) の `assets/plateau` から取得し、必要な範囲を切り出して軽くしています。配布元（G空間情報センター）の原本とは照合していません。再利用するときは PLATEAU Site Policy の最新版を確認してください
- VRoid のモデルは、公開リポジトリ madjin/vrm-samples から取得しました。AvatarSample_A・B・C 以外のファイルは、内部の表記が「CC0・商用利用可・利用者の制限なし」です。AvatarSample_A・B・C を含む `public/people`・`src/people`・`public/foes` のデータは CC0 ではないため、CC0 素材として配り直さないでください。元の .vrm は同梱していません
- 同じ出典を、ゲームの「権利表記」にも表示しています
- 店や看板の絵と、画面操作の音は、プログラムで描画・合成しています。戦いの効果音は `tools/sfx/build.py` で録音を重ねて1つのファイルにしました（`public/sfx`）
- BGM のうち、リーダー戦・幹部戦・永井と御堂戦の3曲は、OpenGameArt の CC0 素材を集めた [nyuuzyou/OpenGameArt-CC0](https://huggingface.co/datasets/nyuuzyou/OpenGameArt-CC0) から取得しました
- BGM は `tools/bgm/convert.py` で音量をそろえ、継ぎ目なく繰り返せるMP3に変換しました（`public/bgm`）
