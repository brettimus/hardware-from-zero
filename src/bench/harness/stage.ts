/** Visual check of the stage: /bench-harness?h=stage&view=bench|board|close|inspect&side=top|bottom&theme=light|dark&tm=agx|aces|neutral&bw=60&bh=40&live=1 */
import {
  ACESFilmicToneMapping, AgXToneMapping, BoxGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, NeutralToneMapping, Vector2, Vector3,
} from 'three';
import type { Pt, Side } from '../contract';
import type { Stage, ViewId } from '../render/api';
import { createStage } from '../render/stage';

function placeholder(stage: Stage, w: number, h: number, t: number): void {
  const { mats, boardRoot } = stage, g = new Group();
  const add = (m: Mesh) => { m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  add(new Mesh(new BoxGeometry(w, t, h), mats.mask('green'))).position.y = -t / 2;
  const disc = new CylinderGeometry(0.95, 0.95, 0.07, 32);
  // Concave fillet of 1.9 mm diameter round a 0.6 mm lead.
  const pts: Vector2[] = [];
  for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI / 2; pts.push(new Vector2(0.92 - 0.6 * Math.sin(a), 0.05 + 1.05 * (1 - Math.cos(a)))); }
  const fillet = new LatheGeometry(pts, 40), lead = new CylinderGeometry(0.3, 0.3, 2.4, 16);
  for (const s of [1, -1]) {
    for (let i = 0; i < 6; i++) {
      const x = -6.35 + i * 2.54, y = s > 0 ? 0 : -t;
      add(new Mesh(disc, i === 5 ? mats.gold : mats.copper)).position.set(x, y, 0);
      if (i > 3) continue;
      const f = add(new Mesh(fillet, mats.solder));
      f.position.set(x, y, 0);
      f.scale.y = s;
      add(new Mesh(lead, mats.tin)).position.set(x, y + s * 0.9, 0);
    }
  }
  // Marks one corner on the top side, to check the mirror on the bottom side.
  add(new Mesh(new BoxGeometry(6, 3, 4), mats.epoxy)).position.set(w / 2 - 8, 1.5, h / 2 - 6);
  for (let i = 0; i < 3; i++) add(new Mesh(new CylinderGeometry(1.6, 1.6, 0.06, 32), mats.silk)).position.set(-w / 2 + 8 + i * 5, 0.01, -h / 2 + 6);
  boardRoot.add(g);
}

/** Round trip board point -> pixel -> board point -> pixel, and comparison with the real scene graph. */
export function selfCheck(stage: Stage, w: number, h: number, t: number): { points: number; roundTripPx: number; sceneMm: number; missed: number } {
  let px = 0, mm = 0, n = 0, missed = 0;
  const v = new Vector3();
  stage.scene.updateMatrixWorld(true);
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    const p: Pt = { x: (i / 8 - 0.5) * w, z: (j / 8 - 0.5) * h };
    const s = stage.project(p), q = stage.pick(s.x, s.y);
    n++;
    v.set(p.x, stage.side === 'top' ? 0 : -t, p.z);
    mm = Math.max(mm, stage.boardRoot.localToWorld(v).distanceTo(stage.toWorld(p)));
    if (!q) { missed++; continue; }
    const r = stage.project(q);
    px = Math.max(px, Math.hypot(r.x - s.x, r.y - s.y));
  }
  return { points: n, roundTripPx: px, sceneMm: mm, missed };
}

export async function mount(root: HTMLElement, params: URLSearchParams): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  root.append(canvas);
  const live = params.get('live') === '1';
  const stage = await createStage({ canvas, test: !live });
  const w = +(params.get('bw') ?? 60), h = +(params.get('bh') ?? 40), t = 1.6;
  const tm = params.get('tm');
  if (tm) stage.renderer.toneMapping = tm === 'aces' ? ACESFilmicToneMapping : tm === 'neutral' ? NeutralToneMapping : AgXToneMapping;
  stage.setTheme((params.get('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark');
  stage.setBoardSize(w, h, t);
  stage.renderNow();
  const empty = { calls: stage.renderer.info.render.calls, triangles: stage.renderer.info.render.triangles };
  placeholder(stage, w, h, t);

  const checks: Record<string, unknown> = {};
  for (const side of ['top', 'bottom'] as Side[]) for (const view of ['bench', 'board', 'close', 'inspect'] as ViewId[]) {
    stage.setSide(side, true);
    stage.setView(view, { x: 1.27, z: 0 }, true);
    checks[`${view}/${side}`] = selfCheck(stage, w, h, t);
  }
  const side = (params.get('side') ?? 'top') as Side, view = (params.get('view') ?? 'bench') as ViewId;
  stage.setSide(side, true);
  stage.setView(view, { x: +(params.get('fx') ?? 1.27), z: +(params.get('fz') ?? 0) }, true);
  stage.renderNow();
  console.log('stage self-check', JSON.stringify(checks));
  Object.assign(window, { __stage: stage, __stats: { empty, checks } });
}
