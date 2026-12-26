// 大勢を描くための、いちばん粗い面だけを作る。頂点は人物素材と共有する
// 使い方: node tools/people/crowd.mjs src/people <meshoptimizer のある node_modules> <素材名...>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const [dir, mods, ...names] = process.argv.slice(2),
  { MeshoptSimplifier: M } = createRequire(path.resolve(mods, 'x.js'))('meshoptimizer');
await M.ready;
const TRIS = 460,
  out = {};
for (const name of names) {
  const f = fs.readFileSync(path.join(dir, name + '.bin')),
    b = f.buffer.slice(f.byteOffset, f.byteOffset + f.length),
    n = f.readUInt32LE(0),
    h = JSON.parse(f.subarray(4, 4 + n).toString()),
    V = h.v;
  let o = 4 + n;
  const P = Float32Array.from(new Int16Array(b, o, V * 3), (x) => x / 10000);
  o += V * 6;
  const T = Float32Array.from(new Uint16Array(b, o, V * 2), (x) => x / 65535);
  o += V * 4 + h.i * 2;
  const L = Uint32Array.from(new Uint16Array(b, o, h.l));
  let [low, err] = M.simplifyWithAttributes(L, P, 3, T, 2, [0.25, 0.25], null, TRIS * 3, 1, ['Prune']);
  if (low.length > TRIS * 3 * 1.3) [low, err] = M.simplifySloppy(low, P, 3, null, TRIS * 3, 1);
  out[name] = Buffer.from(Uint16Array.from(low).buffer).toString('base64');
  console.log(name, '近', h.i / 3, '遠', h.l / 3, '群衆', low.length / 3, 'ずれ', err.toFixed(3));
}
fs.writeFileSync(path.join(dir, 'crowd.json'), JSON.stringify(out));
