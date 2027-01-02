import { KEY, store } from './save';

/** 別の場所（新しいURLや別の端末）へ記録を移すための合言葉 */
const HEAD = 'RASPLATA1:';
const pipe = async (b: Uint8Array<ArrayBuffer>, by: GenericTransformStream) =>
  new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(by)).arrayBuffer());

/** いまの記録を、写して渡せる文字の列にする */
export async function pack(): Promise<string> {
  store.flush();
  const b = await pipe(new TextEncoder().encode(JSON.stringify(store.data)), new CompressionStream('gzip'));
  let s = '';
  for (const c of b) s += String.fromCharCode(c);
  return HEAD + btoa(s);
}
/** 文字の列から記録を読む。壊れていれば null */
export async function unpack(text: string): Promise<{ version: number } | null> {
  try {
    const t = text.replace(/\s/g, '');
    if (!t.startsWith(HEAD)) return null;
    const b = Uint8Array.from(atob(t.slice(HEAD.length)), (c) => c.charCodeAt(0)),
      raw = new TextDecoder().decode(await pipe(b, new DecompressionStream('gzip'))),
      // 人から渡された文字が、画面の部品として働かないよう、記号を落とす
      d = JSON.parse(raw, (_, v) => (typeof v === 'string' ? v.replace(/[<>&"'`]/g, '') : v));
    return d?.version === 1 && typeof d.settings === 'object' ? d : null;
  } catch {
    return null;
  }
}
/** 読んだ記録で置き換えて、始めから開き直す */
export function replaceWith(d: object) {
  localStorage.setItem(KEY, JSON.stringify(d));
  store.closed = true;
  location.reload();
}
