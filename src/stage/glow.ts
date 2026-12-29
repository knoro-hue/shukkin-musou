import * as THREE from 'three';
import { ARENA_R } from '../config/arenas';
import { GROUND } from '../render/ground';

const N = 4;
/** 床が照り返す技の光。戦いの間だけ、床のすぐ上に1枚重ねる。縁へ向かって、なだらかに消える */
export class FloorGlow {
  private at = Array.from({ length: N }, () => new THREE.Vector4(0, 0, 1, 0));
  private tint = Array.from({ length: N }, () => new THREE.Color());
  private next = 0;
  readonly mesh = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA_R + 5, 40).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uAt: { value: this.at }, uTint: { value: this.tint } },
      vertexShader:
        'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 p; uniform vec4 uAt[${N}]; uniform vec3 uTint[${N}];
      void main(){ vec3 c = vec3(0.); for (int i = 0; i < ${N}; i++) { vec2 q = p - uAt[i].xy; float l = uAt[i].w * exp(-dot(q, q) / (uAt[i].z * uAt[i].z)); c += uTint[i] * (smoothstep(.04, .9, l) * .3); } gl_FragColor = vec4(c, 1.); }`,
    }),
  );
  constructor() {
    this.mesh.position.y = GROUND.glow;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
  }
  add(x: number, z: number, r: number, color: number, k: number) {
    const i = (this.next = (this.next + 1) % N);
    this.at[i].set(x, z, r, k);
    this.tint[i].set(color);
  }
  update(dt: number) {
    for (const g of this.at) g.w *= Math.exp(-4.2 * dt);
  }
}
