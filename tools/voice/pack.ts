import { createHash } from 'node:crypto';
import fs from 'node:fs';

/** 声の束。file は書き出す名前、clips は鍵 → 束の中の [始まり, 長さ]（バイト） */
export interface Pack {
  file: string;
  clips: Record<string, [number, number]>;
}
/** 武器ごとの声。chant-psy-1 なら psy */
const ARM = /^(?:chant|release|special|arte)-([a-z]+)/;

/**
 * voice/<人物>/<鍵>.(mp3|wav|ogg) を、人物ごと・武器ごとの束にまとめる。
 * 通信の回数とファイルの数を減らし、使う武器の声だけを読めるようにするため。同じ鍵が何種類の形式であれば、mp3 を使う
 */
export function packVoices(dir: string) {
  const index: Record<string, Record<string, Pack>> = {},
    files = new Map<string, Buffer>(),
    order = ['mp3', 'wav', 'ogg'];
  if (!fs.existsSync(dir)) return { index, files };
  for (const who of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!who.isDirectory()) continue;
    const pick = new Map<string, string>();
    for (const f of fs.readdirSync(`${dir}/${who.name}`).sort()) {
      const m = /^([a-z0-9-]+)\.(mp3|wav|ogg)$/.exec(f);
      if (m && (!pick.has(m[1]) || order.indexOf(m[2]) < order.indexOf(pick.get(m[1])!))) pick.set(m[1], m[2]);
    }
    const groups: Record<string, [string, Buffer][]> = {};
    for (const [key, ext] of pick)
      (groups[ARM.exec(key)?.[1] ?? ''] ??= []).push([key, fs.readFileSync(`${dir}/${who.name}/${key}.${ext}`)]);
    index[who.name] = {};
    for (const [arm, L] of Object.entries(groups)) {
      const all = Buffer.concat(L.map(([, b]) => b)),
        // 中身が変わったら名前も変わるので、古い束が端末に残っていても取り違えない
        file = `${who.name}${arm && `-${arm}`}-${createHash('sha1').update(all).digest('hex').slice(0, 8)}.bin`,
        clips: Pack['clips'] = {};
      let at = 0;
      for (const [key, b] of L) {
        clips[key] = [at, b.length];
        at += b.length;
      }
      index[who.name][arm] = { file, clips };
      files.set(file, all);
    }
  }
  return { index, files };
}
