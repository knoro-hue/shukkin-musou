import * as THREE from 'three';
import { makeCanvas } from './textures';

/** 主人公選びの部屋。藍色の暗がりに、時計の文字盤だけが浮かぶ */
export class Salon {
  readonly group = new THREE.Group();
  private dials: THREE.Mesh[] = [];
  constructor() {
    const back = new THREE.Mesh(
      new THREE.SphereGeometry(40, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader:
          'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec3 p; void main(){ vec3 d = normalize(p); float k = exp(-abs(d.y - .02) * 3.2) * (.55 + .45 * smoothstep(.2, -1., d.z)); gl_FragColor = vec4(mix(vec3(.004, .009, .02), vec3(.045, .13, .21), k), 1.);
      #include <colorspace_fragment>
      }`,
      }),
    );
    back.renderOrder = -6;
    const tex = new THREE.CanvasTexture(face());
    tex.anisotropy = 4;
    const plate = (size: number, strength: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(size, size),
        new THREE.MeshBasicMaterial({
          map: tex,
          color: new THREE.Color(0x9cc4dc).multiplyScalar(strength),
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          forceSinglePass: true,
          fog: false,
        }),
      );
      this.dials.push(m);
      this.group.add(m);
      return m;
    };
    this.group.add(back);
    plate(4.6, 0.9).rotation.x = -Math.PI / 2;
    this.dials[0].position.y = 0.02;
    plate(13, 0.42).position.set(-1.4, 2.6, -7);
    plate(5.2, 0.3).position.set(3.4, 4.4, -6);
    this.group.visible = false;
  }
  show(on: boolean, x = 0, z = 0) {
    this.group.visible = on;
    this.group.position.set(x, 0, z);
  }
  update(dt: number) {
    this.dials.forEach((d, i) => d.rotateZ(dt * [0.05, -0.035, 0.09][i]));
  }
}
/** 文字盤。目盛り60本と、時刻の数字 */
function face() {
  const S = 1024,
    [cv, g] = makeCanvas(S, S);
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  g.strokeStyle = g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = "400 44px 'Game Latin', sans-serif";
  const ring = (r: number, w: number) => {
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.stroke();
  };
  ring(500, 3);
  ring(486, 1.5);
  ring(372, 2);
  ring(250, 1.5);
  for (let i = 0; i < 60; i++) {
    const big = i % 5 === 0;
    g.save();
    g.rotate((i / 60) * Math.PI * 2);
    g.fillRect(big ? -2.5 : -1, -476, big ? 5 : 2, big ? 34 : 16);
    if (big) g.fillText(String(i / 5 || 12), 0, -408);
    if (i % 15 === 0) g.fillRect(-1, -372, 2, 122);
    g.restore();
  }
  // 9時の始業と18時の定時を結ぶ弧
  g.lineWidth = 9;
  g.beginPath();
  g.arc(0, 0, 311, Math.PI, Math.PI * 2.5);
  g.stroke();
  return cv;
}
