import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';

/** 素材1つ。file は書き出す名前、zip は縮めてあるか */
export interface Item {
  file: string;
  size: number;
  zip: boolean;
}
/** 始める前に要る素材の置き場所。src/<置き場所>/<名前> が、そのまま鍵になる */
const DIRS = ['people', 'motion', 'city', 'photo', 'font', 'cat', 'idol'],
  KIND = /\.(bin|webp|woff2)$/;

/** 鍵 → ファイルの場所 */
export const kitFiles = (src = 'src') =>
  DIRS.flatMap((d) =>
    fs
      .readdirSync(`${src}/${d}`)
      .filter((f) => KIND.test(f))
      .sort()
      .map((f) => [`${d}/${f}`, `${src}/${d}/${f}`] as const),
  );
/**
 * プログラムに埋め込まず、別ファイルで配る素材をまとめる。技を直して公開しても、変わっていない素材は取り直さずに済む。
 * 公開先は .bin を縮めて送らないので、ここで縮めておく
 */
export function packKit() {
  const index: Record<string, Item> = {},
    files = new Map<string, Buffer>();
  for (const [key, path] of kitFiles()) {
    const raw = fs.readFileSync(path),
      small = gzipSync(raw, { level: 9 }),
      zip = small.length < raw.length * 0.95,
      body = zip ? small : raw,
      // 中身が変わったら名前も変わるので、端末に残った古い素材と取り違えない。縮め方の違いでは変わらない
      file = `${key.replace(/[/.]/g, '-')}-${createHash('sha1').update(raw).digest('hex').slice(0, 8)}.pack`;
    index[key] = { file, size: body.length, zip };
    files.set(file, body);
  }
  return { index, files };
}
