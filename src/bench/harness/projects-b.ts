/**
 * Visual check of projects 4, 6 and 7: /bench-harness?h=projects-b
 *   p=switch|sensor|ring   v=board|brief|market
 *   board: side=top|bottom  bare=1  view=bench|board|close|inspect  fx, fz (board point)
 */
import type { SessionView } from '../contract';
import { getPart } from '../data/parts';
import { ringProject } from '../projects/ring';
import { sensorProject } from '../projects/sensor';
import { switchProject } from '../projects/switch';
import type { ViewId } from '../render/api';
import { buildBoard } from '../render/board';
import { buildPart } from '../render/parts';
import { createStage } from '../render/stage';
import { createBrief } from '../ui/brief';
import { createMarket } from '../ui/market';

const PROJECTS = { switch: switchProject, sensor: sensorProject, ring: ringProject };

export async function mount(root: HTMLElement, q: URLSearchParams): Promise<void> {
  const project = PROJECTS[(q.get('p') ?? 'switch') as keyof typeof PROJECTS] ?? switchProject;
  const v = q.get('v') ?? 'board';
  if (v !== 'board') {
    const money = project.shop!.budgetFen;
    const view: SessionView = {
      project, phase: v === 'market' ? 'shop' : 'brief', world: null, side: 'top', tool: 'solder', hand: 'tool', aim: null,
      selection: { joint: null, spot: 'both', feedTarget: 'joint' }, walletFen: money, spentFen: 0, inventory: {}, placed: {},
      meter: { a: null, b: null, reading: null }, power: { on: false, result: null, hintLevel: 0 }, prompt: '', coach: null, habits: {}, score: null,
    };
    const box = document.createElement('div');
    if (v === 'brief') box.style.cssText = `--sbp-inset:1.1rem;width:${q.get('width') ?? '420'}px;max-width:100%`;
    root.append(box);
    (v === 'market' ? createMarket(box, () => {}) : createBrief(box, () => {})).update(view);
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  root.append(canvas);
  const stage = await createStage({ canvas, test: true });
  stage.setTheme(q.get('theme') === 'dark');
  const { board } = project;
  stage.setBoardSize(board.w, board.h, board.thickness);
  stage.boardRoot.add(buildBoard(board, stage.mats).group);
  if (!q.get('bare')) for (const s of board.slots) stage.boardRoot.add(buildPart(getPart(s.answer), s, board, stage.mats).group);
  stage.setSide(q.get('side') === 'bottom' ? 'bottom' : 'top', true);
  stage.setView((q.get('view') ?? 'board') as ViewId, { x: Number(q.get('fx') ?? 0), z: Number(q.get('fz') ?? 0) }, true);
  stage.renderNow();
}
