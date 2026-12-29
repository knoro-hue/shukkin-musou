/**
 * 始める前に要る素材（人物・動き・街の形・写真・書体）。
 * 動きと街の形は、読み込まれた瞬間に中身を使う。先に loadKit を終えてから、ゲーム本体を import すること
 */
const kit = new Map<string, Uint8Array<ArrayBuffer>>();

export const putKit = (key: string, body: Uint8Array<ArrayBuffer>) => void kit.set(key, body);
export function kitOf(key: string): Uint8Array<ArrayBuffer> {
  const b = kit.get(key);
  if (!b) throw new Error(`素材がありません: ${key}`);
  return b;
}
export const hasKit = (key: string) => kit.has(key);
/** その置き場所にある素材の鍵 */
export const kitIn = (dir: string, ext: string) =>
  [...kit.keys()].filter((k) => k.startsWith(`${dir}/`) && k.endsWith(ext));
/** 取り出したら手放す。画像のように、形を変えて持ち直すもの */
export function takeKit(key: string): Uint8Array<ArrayBuffer> {
  const b = kitOf(key);
  kit.delete(key);
  return b;
}
