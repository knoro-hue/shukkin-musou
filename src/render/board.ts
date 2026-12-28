import * as THREE from 'three';
import { makeCanvas } from './textures';

/** 場面の奥に立てる、巨大な技名。人物の後ろに隠れるので、背景として見える */
export class Board {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private cv = makeCanvas(1536, 320);
  private tex = new THREE.CanvasTexture(this.cv[0]);
  private t = 0;
  private sec = 0;
  constructor() {
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 320 / 1536),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, fog: false }),
    );
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  show(text: string, at: THREE.Vector3Like, cam: THREE.Camera, w: number, sec: number) {
    const [cv, g] = this.cv,
      n = text.length;
    g.clearRect(0, 0, cv.width, cv.height);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${Math.min(280, Math.floor((cv.width * 0.97) / n))}px 'Game Title','Hiragino Mincho ProN','Noto Serif CJK JP',serif`;
    g.lineJoin = 'round';
    g.lineWidth = 18;
    g.strokeStyle = '#000';
    g.strokeText(text, cv.width / 2, cv.height / 2);
    g.fillStyle = '#fff';
    g.fillText(text, cv.width / 2, cv.height / 2);
    this.tex.needsUpdate = true;
    this.mesh.position.copy(at as THREE.Vector3);
    this.mesh.quaternion.copy(cam.quaternion);
    this.mesh.scale.setScalar(w);
    this.t = 0;
    this.sec = sec;
    this.mesh.visible = true;
  }
  hide() {
    this.mesh.visible = false;
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    this.t += dt;
    this.mesh.material.opacity = Math.min(1, this.t / 0.06) * Math.max(0, Math.min(1, (this.sec - this.t) / 0.25));
    if (this.t > this.sec) this.mesh.visible = false;
  }
}
