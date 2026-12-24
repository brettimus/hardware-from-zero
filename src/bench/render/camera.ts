/** Camera presets and eased moves. A pose is a target point, two angles, a distance and a field of view. */
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import type { ViewId } from './api';

export interface Pose {
  target: Vector3;
  /** Radians. Yaw 0 looks along -z; pitch is the angle below the horizon. */
  yaw: number;
  pitch: number;
  dist: number;
  /** Vertical field of view, degrees. */
  fov: number;
  /** Half size of the shadow area around the target, mm. */
  shadow: number;
}

export interface Subject {
  /** Board size along world x and z, mm. */
  w: number;
  h: number;
  /** Height of the visible board surface. */
  y: number;
  /** Focus point in world space, for the close views. */
  focus: Vector3;
  /** Other angles for a near view, in degrees, when a part hides the focus from the usual ones. */
  angles?: { yaw: number; pitch: number };
}

/** Camera angles to try for the near views, best first. */
export const NEAR_ANGLES: Record<'close' | 'inspect', { yaw: number; pitch: number }[]> = {
  close: [[0, 47], [0, 58], [0, 70], [180, 50], [90, 50], [-90, 50]].map(([yaw, pitch]) => ({ yaw, pitch })),
  inspect: [[16, 27], [-16, 27], [16, 42], [60, 27], [-60, 27], [100, 27], [-100, 27], [164, 27]].map(([yaw, pitch]) => ({ yaw, pitch })),
};

const deg = MathUtils.degToRad;

/**
 * Pose that shows all `points` inside the given fraction of the frame, centred.
 * Works for any aspect ratio, so a portrait phone moves the camera back until the width fits.
 */
function fit(points: Vector3[], aspect: number, yaw: number, pitch: number, fov: number, fillX: number, fillY: number): { target: Vector3; dist: number } {
  const back = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const up = back.clone().cross(right);
  const ty = Math.tan(deg(fov) / 2), tx = ty * aspect;
  const target = points.reduce((s, p) => s.add(p), new Vector3()).divideScalar(points.length);
  let dist = 1;
  const q = new Vector3();
  for (let pass = 0; pass < 8; pass++) {
    dist = 1;
    for (const p of points) {
      q.subVectors(p, target);
      const z = q.dot(back);
      dist = Math.max(dist, z + Math.abs(q.dot(right)) / (tx * fillX), z + Math.abs(q.dot(up)) / (ty * fillY));
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of points) {
      q.subVectors(p, target);
      const z = dist - q.dot(back), x = q.dot(right) / z, y = q.dot(up) / z;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    target.addScaledVector(right, ((x0 + x1) / 2) * dist).addScaledVector(up, ((y0 + y1) / 2) * dist);
  }
  return { target, dist };
}

export function framePose(view: ViewId, aspect: number, s: Subject): Pose {
  // 0 on a wide screen, 1 on a portrait phone.
  const tall = MathUtils.clamp((1.15 - aspect) / 0.6, 0, 1);
  if (view === 'bench') {
    const yaw = 0, pitch = deg(MathUtils.lerp(35, 46, tall)), fov = 27;
    const x = Math.max(MathUtils.lerp(164, 74, tall), s.w / 2 + 30);
    const pts = [new Vector3(-x, 0, 116), new Vector3(x, 0, 116), new Vector3(-x * 0.96, 40, -118), new Vector3(x * 0.96, 40, -118)];
    return { ...fit(pts, aspect, yaw, pitch, fov, 0.97, 0.9), yaw, pitch, fov, shadow: 215 };
  }
  if (view === 'board') {
    const yaw = 0, pitch = deg(52), fov = 24;
    const x = s.w / 2, z = s.h / 2;
    const pts = [new Vector3(-x, s.y, -z), new Vector3(x, s.y, -z), new Vector3(-x, s.y, z), new Vector3(x, s.y, z)];
    const f = fit(pts, aspect, yaw, pitch, fov, MathUtils.lerp(0.72, 0.84, tall), 0.7);
    return { ...f, yaw, pitch, fov, shadow: Math.max(66, Math.hypot(x, z) + 34) };
  }
  // Long lens for the close views: the shape of a joint is not distorted and tools do not hit the camera.
  const close = view === 'close';
  const width = close ? 16 : 11.5, minHeight = close ? 9.5 : 6.5;
  const fov = 13, { yaw: y0, pitch: p0 } = s.angles ?? NEAR_ANGLES[close ? 'close' : 'inspect'][0], yaw = deg(y0), pitch = deg(p0);
  const t = Math.tan(deg(fov) / 2);
  const dist = Math.max(width / 2 / (t * aspect), minHeight / 2 / t);
  const target = s.focus.clone();
  // Room above the joint for the lead, the tip and the wire.
  target.y += close ? 0.8 : 0.6;
  return { target, yaw, pitch, dist, fov, shadow: Math.max(16, width * 1.4) };
}

/** Critically damped spring on each pose value. The integration is exact, so the path does not depend on the frame rate. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(27, 1, 5, 3000);
  private x: number[] | null = null;
  private v: number[] = [];
  private g: number[] = [];
  readonly pose: Pose = { target: new Vector3(), yaw: 0, pitch: 0.6, dist: 500, fov: 27, shadow: 200 };

  private static pack(p: Pose): number[] {
    return [p.target.x, p.target.y, p.target.z, p.yaw, p.pitch, Math.log(p.dist), Math.log(p.fov), Math.log(p.shadow)];
  }

  goTo(p: Pose, immediate: boolean): void {
    this.g = CameraRig.pack(p);
    if (immediate || !this.x) { this.x = this.g.slice(); this.v = this.g.map(() => 0); }
    this.apply();
  }

  /** Advance the move. Returns true while the camera still moves. */
  step(dt: number): boolean {
    const x = this.x;
    if (!x) return false;
    let moving = false;
    const w = 9.5, e = Math.exp(-w * dt);
    for (let i = 0; i < x.length; i++) {
      const d = x[i] - this.g[i], k = (this.v[i] + w * d) * dt;
      this.v[i] = (this.v[i] - w * k) * e;
      x[i] = this.g[i] + (d + k) * e;
      const eps = i < 3 ? 0.004 : 0.0002;
      if (Math.abs(x[i] - this.g[i]) > eps || Math.abs(this.v[i]) > eps * 10) moving = true;
    }
    if (!moving) { this.x = this.g.slice(); this.v.fill(0); }
    this.apply();
    return moving;
  }

  private apply(): void {
    const x = this.x!, p = this.pose, c = this.camera;
    p.target.set(x[0], x[1], x[2]);
    p.yaw = x[3]; p.pitch = x[4]; p.dist = Math.exp(x[5]); p.fov = Math.exp(x[6]); p.shadow = Math.exp(x[7]);
    c.position.set(Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch)).multiplyScalar(p.dist).add(p.target);
    c.lookAt(p.target);
    c.fov = p.fov;
    c.near = Math.max(1, p.dist * 0.06);
    c.far = p.dist + 1500;
    c.updateProjectionMatrix();
    c.updateMatrixWorld(true);
  }
}
