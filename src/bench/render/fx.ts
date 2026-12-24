/** Smoke: one Points object with a ring buffer. Particles rise, drift, grow and fade. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, NormalBlending, Points, ShaderMaterial, Vector2, type Vector3 } from 'three';
import type { Pt } from '../contract';
import type { Stage } from './api';

export interface Fx {
  /** Flux smoke at a board point. amount 0..1 sets the rate. Call every frame while flux burns. */
  smoke(at: Pt, amount: number): void;
  /** Dark puff at a world position, for a part that fails. */
  puff(worldPos: Vector3): void;
  /** Thin dark smoke at a world position, after a puff. Call every frame while it lasts. */
  wisp(worldPos: Vector3, dt: number): void;
  update(dt: number): void;
  dispose(): void;
}

const MAX = 160;

function softSprite(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  // Several soft discs give an uneven edge.
  for (const [x, y, r, a] of [[32, 32, 30, 0.5], [25, 28, 18, 0.35], [39, 35, 18, 0.35], [31, 41, 15, 0.3], [35, 23, 14, 0.3]]) {
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.5, `rgba(255,255,255,${a * 0.42})`); q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(c);
}

export function createFx(stage: Stage): Fx {
  const pos = new Float32Array(MAX * 3), look = new Float32Array(MAX * 4), vel = new Float32Array(MAX * 3);
  const age = new Float32Array(MAX).fill(1), life = new Float32Array(MAX).fill(1), r0 = new Float32Array(MAX), r1 = new Float32Array(MAX), alpha = new Float32Array(MAX), dark = new Float32Array(MAX), seed = new Float32Array(MAX);
  const geo = new BufferGeometry();
  const aPos = new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage), aLook = new BufferAttribute(look, 4).setUsage(DynamicDrawUsage);
  geo.setAttribute('position', aPos);
  // x: diameter in mm, y: opacity, z: darkness, w: rotation.
  geo.setAttribute('look', aLook);
  const map = softSprite(), view = new Vector2();
  const mat = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: NormalBlending,
    uniforms: { map: { value: map }, scale: { value: 500 }, light: { value: new Color(0xe4e8ee) }, soot: { value: new Color(0x2a2726) } },
    vertexShader: `attribute vec4 look; uniform float scale; varying vec3 v;
      void main() { v = look.yzw; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(look.x * scale / -m.z, 420.0); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 light, soot; varying vec3 v;
      void main() { vec2 p = gl_PointCoord - 0.5; float c = cos(v.z), s = sin(v.z); float a = texture2D(map, vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5).a * v.x;
        if (a < 0.003) discard; gl_FragColor = vec4(mix(light, soot, v.y), a);
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geo, mat);
  points.name = 'smoke'; points.frustumCulled = false; points.visible = false; points.renderOrder = 10;
  stage.toolRoot.add(points);

  let head = 0, live = 0, owed = 0, thin = 0, n = 0, want = 0, wx = 0, wz = 0;
  // Fixed sequence instead of Math.random, so that screenshots repeat.
  const rnd = () => { n = (n * 16807 + 11) % 2147483647; return n / 2147483647; };
  const spawn = (x: number, y: number, z: number, spread: number, up: number, d0: number, d1: number, a: number, l: number, k: number) => {
    const i = head; head = (head + 1) % MAX;
    pos[i * 3] = x + (rnd() - 0.5) * spread; pos[i * 3 + 1] = y + rnd() * spread * 0.4; pos[i * 3 + 2] = z + (rnd() - 0.5) * spread;
    vel[i * 3] = (rnd() - 0.5) * up * 0.3; vel[i * 3 + 1] = up * (0.75 + 0.5 * rnd()); vel[i * 3 + 2] = (rnd() - 0.5) * up * 0.3;
    age[i] = 0; life[i] = l * (0.75 + 0.5 * rnd()); r0[i] = d0; r1[i] = d1; alpha[i] = a; dark[i] = k; seed[i] = rnd() * 6.283;
  };
  return {
    smoke(at, amount) { want = Math.max(0, Math.min(1, amount)); wx = at.x; wz = at.z; },
    puff(w) { for (let i = 0; i < 26; i++) spawn(w.x, w.y, w.z, 3, 15 + rnd() * 10, 3, 17, 0.55, 2.1, 0.55 + 0.4 * rnd()); },
    wisp(w, dt) { for (thin += Math.min(dt, 0.1) * 26; thin >= 1; thin--) spawn(w.x, w.y, w.z, 0.8, 14, 2.4, 9, 0.75, 1.5, 0.8); },
    update(dt) {
      if (want > 0) {
        owed += want * 26 * Math.min(dt, 0.1);
        if (owed >= 1) {
          const p = stage.toWorld({ x: wx, z: wz }, 0.9);
          while (owed >= 1) { owed -= 1; spawn(p.x, p.y, p.z, 0.7, 9, 0.8, 6.5, 0.2 + 0.24 * want, 1.6, 0); }
        }
        want = 0;
      }
      live = 0;
      for (let i = 0; i < MAX; i++) {
        if (age[i] >= life[i]) { look[i * 4] = 0; look[i * 4 + 1] = 0; continue; }
        live++;
        age[i] += dt;
        const q = Math.min(1, age[i] / life[i]), o = i * 3, sway = Math.sin(age[i] * 2.3 + seed[i]) * 1.6 * q;
        pos[o] += (vel[o] + sway) * dt; pos[o + 1] += vel[o + 1] * (1 - 0.45 * q) * dt; pos[o + 2] += (vel[o + 2] + Math.cos(age[i] * 1.9 + seed[i]) * q) * dt;
        look[i * 4] = r0[i] + (r1[i] - r0[i]) * Math.sqrt(q);
        look[i * 4 + 1] = alpha[i] * Math.min(1, q * 8) * (1 - q) * (1 - q);
        look[i * 4 + 2] = dark[i]; look[i * 4 + 3] = seed[i] + q * 0.9;
      }
      points.visible = live > 0;
      if (!live) return;
      stage.renderer.getDrawingBufferSize(view);
      mat.uniforms.scale.value = view.y / (2 * Math.tan((stage.camera.fov * Math.PI) / 360)) * stage.camera.zoom;
      aPos.needsUpdate = aLook.needsUpdate = true;
      stage.invalidate();
    },
    dispose() { points.removeFromParent(); geo.dispose(); mat.dispose(); map.dispose(); },
  };
}
