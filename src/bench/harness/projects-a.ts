/**
 * Visual check of projects 1, 2, 3 and 5: /bench-harness?h=projects-a
 *   p=practice|light|blinker|repair   seed=<n> (repair)   bare=1   joints=1
 *   show=board (default: top and bottom) | schematic
 */
import { PerspectiveCamera, Vector3 } from 'three';
import type { ProjectDef } from '../contract';
import { getPart } from '../data/parts';
import { blinkerProject } from '../projects/blinker';
import { lightProject } from '../projects/light';
import { practiceProject } from '../projects/practice';
import { makeRepairProject } from '../projects/repair';
import { buildBoard } from '../render/board';
import { buildPart } from '../render/parts';
import { createStage } from '../render/stage';

export async function mount(root: HTMLElement, q: URLSearchParams): Promise<void> {
  const all: Record<string, ProjectDef> = {
    practice: practiceProject, light: lightProject, blinker: blinkerProject, repair: makeRepairProject(+(q.get('seed') ?? 1)),
  };
  if (q.get('show') === 'schematic') {
    root.style.cssText += ';background:var(--panel);color:var(--ink);font-family:var(--body);display:grid;grid-template-columns:repeat(2,1fr);gap:16px;padding:16px';
    for (const p of Object.values(all)) {
      const div = document.createElement('div');
      div.innerHTML = p.schematic;
      div.querySelector('svg')!.style.cssText = 'display:block;width:100%;height:auto;max-height:46vh';
      root.append(div);
    }
    return;
  }
  const p = all[q.get('p') ?? 'blinker'];
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  root.append(canvas);
  const stage = await createStage({ canvas, test: true });
  const { board } = p;
  stage.setBoardSize(board.w, board.h, board.thickness);
  stage.boardRoot.add(buildBoard(board, stage.mats).group);
  if (!q.get('bare')) for (const s of board.slots) {
    const put = p.preset?.placed.find((x) => x.ref === s.ref);
    const v = buildPart(getPart(put?.partId ?? s.answer), s, board, stage.mats);
    if (put?.flipped) v.setFlipped(true);
    s.pads.forEach((_, i) => v.setTrimmed(i + 1, true));
    v.tick(0);
    stage.boardRoot.add(v.group);
  }
  stage.setSide(q.get('side') === 'bottom' ? 'bottom' : 'top', true);
  const fov = 22, d = (Math.max(board.h, (board.w * canvas.clientHeight) / canvas.clientWidth) * 1.12) / 2 / Math.tan((fov * Math.PI) / 360);
  const target = new Vector3().copy(stage.toWorld({ x: 0, z: 0 }, 0));
  const pitch = (+(q.get('pitch') ?? 88) * Math.PI) / 180;
  const cam = new PerspectiveCamera(fov, canvas.clientWidth / canvas.clientHeight, d * 0.2, d * 6);
  cam.position.copy(target).add(new Vector3(0, Math.sin(pitch), Math.cos(pitch)).multiplyScalar(d));
  cam.lookAt(target);
  stage.onFrame(() => {});
  const draw = () => stage.renderer.render(stage.scene, cam);
  stage.renderNow();
  requestAnimationFrame(draw);
  setTimeout(draw, 120);
}
