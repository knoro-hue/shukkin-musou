import bold from '../font/bold.woff2?inline';
import latin from '../font/latin.woff2?inline';
import text from '../font/text.woff2?inline';
import title from '../font/title.woff2?inline';

/** 同梱の書体。どの端末でも同じ見た目になるよう、画面を出す前に読み込む。使う文字だけに絞ってある（tools/font） */
export async function loadFonts() {
  await Promise.all(
    (
      [
        ['Game Text', text, '500'],
        ['Game Text', bold, '700'],
        ['Game Title', title, '700'],
        ['Game Latin', latin, '400'],
      ] as const
    ).map(async ([name, url, weight]) => {
      const f = new FontFace(name, `url(${url})`, { weight });
      document.fonts.add(await f.load());
    }),
    // 読めない端末では、端末の書体で続ける
  ).catch((e) => console.warn('書体を読み込めませんでした', e));
}
