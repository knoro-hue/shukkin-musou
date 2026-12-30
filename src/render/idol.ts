import * as THREE from 'three';
import { kitOf } from '../save/kit';

/**
 * 式で彫った形（tools/idol）を、書き出した順に読む。idol は体・二の腕・前腕・飛び交う拳、wyrm は頭・下顎。
 * aC はくぼみの深さ、aG は光る所
 */
export function shapes(name: 'idol' | 'wyrm'): THREE.BufferGeometry[] {
  const raw = kitOf(`idol/${name}.bin`).slice().buffer,
    out: THREE.BufferGeometry[] = [];
  let o = 0;
  while (o < raw.byteLength) {
    const [n, m] = new Uint32Array(raw, o, 2),
      g = new THREE.BufferGeometry();
    o += 8;
    const p = Float32Array.from(new Int16Array(raw, o, n * 3), (v) => v / 1.2e4);
    o += n * 6;
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw.slice(o, o + m * 2)), 1));
    o += m * 2;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(raw.slice(o, o + n * 3)), 3, true));
    o += n * 3;
    for (const k of ['aC', 'aG']) {
      g.setAttribute(k, new THREE.BufferAttribute(new Uint8Array(raw.slice(o, o + n)), 1, true));
      o += n;
    }
    o = (o + 3) & ~3;
    out.push(g);
  }
  return out;
}
