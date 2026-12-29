import fs from 'node:fs';
import { putKit } from '../../src/save/kit';
import { kitFiles } from '../../tools/kit/pack';

// 動きと街の形は、読み込まれた瞬間に素材を使う。検査では手元のファイルから渡す
for (const [key, path] of kitFiles()) putKit(key, new Uint8Array(fs.readFileSync(path)));
