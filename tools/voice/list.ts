import fs from 'node:fs';

/** 声のフォルダを調べて、人物の id → 拡張子を除いた名前 → ファイル名 の表にする。mp3 と ogg が両方あれば mp3 を使う */
export function listVoices(dir: string) {
  const out: Record<string, Record<string, string>> = {};
  if (!fs.existsSync(dir)) return out;
  for (const who of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!who.isDirectory()) continue;
    const t: Record<string, string> = (out[who.name] = {});
    for (const f of fs.readdirSync(`${dir}/${who.name}`).sort()) {
      const m = /^([a-z0-9-]+)\.(mp3|ogg)$/.exec(f);
      if (m) t[m[1]] ??= f;
    }
  }
  return out;
}
