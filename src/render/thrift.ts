import * as THREE from 'three';

/** GPU のメモリを節約する道具。iPhone は、合計が上限を超えるとページごと落とす */

const bare = new WeakSet<THREE.WebGLRenderTarget>();
/**
 * 奥行きだけを使う描画先から、色の画像を外して捨てる。4096画素の影なら 64MB 減る。
 * いちど描いた後に呼ぶ
 */
export function depthOnly(r: THREE.WebGLRenderer, t: THREE.WebGLRenderTarget | null) {
  if (!t || bare.has(t)) return;
  const p = r.properties.get(t) as { __webglFramebuffer?: WebGLFramebuffer },
    c = r.properties.get(t.texture) as { __webglTexture?: WebGLTexture };
  if (!p.__webglFramebuffer || !c.__webglTexture) return;
  const gl = r.getContext() as WebGL2RenderingContext,
    old = r.getRenderTarget();
  r.setRenderTarget(t);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
  gl.deleteTexture(c.__webglTexture);
  bare.add(t);
  r.setRenderTarget(old);
}
/** scene で使っていない画像を、GPU から降ろす。元の絵は残っているので、次に使うときに自動で送り直す */
export function rest(
  scene: THREE.Object3D,
  all: Iterable<THREE.Texture>,
  keep: readonly (THREE.Texture | null)[] = [],
) {
  const used = new Set<unknown>(keep);
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    for (const q of Array.isArray(m) ? m : m ? [m] : []) {
      for (const v of Object.values(q)) if ((v as THREE.Texture | null)?.isTexture) used.add(v);
      for (const u of Object.values((q as THREE.ShaderMaterial).uniforms ?? {})) used.add(u?.value);
    }
  });
  for (const t of all) if (!used.has(t)) t.dispose();
}
