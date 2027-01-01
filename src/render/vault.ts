/**
 * 主人公のモデルの入れ物。モデルの規約で、元のファイルを取り出せる形では配れないため、圧縮して暗号にしてある。
 * 作るのは tools/vrm/hero.py。画面に出す以上、完全には隠せないが、そのまま開いたり使い回したりはできない
 */
const KEY = [
  241, 247, 166, 139, 60, 90, 239, 103, 158, 70, 83, 52, 152, 129, 85, 245, 155, 177, 190, 215, 19, 232, 68, 35, 117,
  68, 209, 87, 21, 72, 231, 86,
];

/** 入れ物を開けて、読み込める形に戻す */
export async function unseal(box: ArrayBuffer): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', new Uint8Array(KEY), 'AES-GCM', false, ['decrypt']),
    zip = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.slice(0, 12) }, key, box.slice(12)),
    { gunzipSync } = await import('three/addons/libs/fflate.module.js');
  return gunzipSync(new Uint8Array(zip)).slice().buffer as ArrayBuffer;
}
