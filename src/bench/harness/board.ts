/**
 * Visual check of the board, the parts and the loads: /bench-harness?h=board
 *   board=tht|smd|plane|tall|loads   side=top|bottom   flipped=1  lit=1  ghost=1  damaged=1  trimmed=1  bare=1
 *   yaw, pitch (degrees), dist (view height in mm), fx, fz (board point), or ref=<slot> to centre on one part
 *   stage=1 uses the real stage camera (view=bench|board|close|inspect)
 */
import { Mesh, PerspectiveCamera, Vector3 } from 'three';
import type { BoardDef, Side } from '../contract';
import { getPart } from '../data/parts';
import type { ViewId } from '../render/api';
import { buildBoard } from '../render/board';
import { buildLoad, type LoadKind } from '../render/loads';
import { buildPart, type PartView } from '../render/parts';
import { createStage } from '../render/stage';
import { boardBuilder, type BoardBuilder, type Rot } from '../sim/footprints';

type Row = [ref: string, part: string, x: number, z: number, rot?: Rot, plane?: number[], into?: string];

function make(b: BoardBuilder, rows: Row[]): { board: BoardDef; parts: Record<string, string> } {
  const parts: Record<string, string> = {};
  let n = 0;
  for (const [ref, id, x, z, rot, plane, into] of rows) {
    const t = id === 'to92-test' ? TO92 : getPart(id);
    parts[ref] = id;
    if (into) b.slot(ref, t.package, t.pins, { want: '', answer: id, mount: 'plug', into });
    else b.slot(ref, t.package, t.pins, {
      x, z, rot, want: '', answer: id, plane, polarized: t.polarized,
      nets: Array.from({ length: t.pins }, (_, i) => (i === 0 ? 'GND' : i === 1 ? `N${n}` : `N${n++}_${i}`)),
    });
    n++;
  }
  return { board: b.autoTraces().build(), parts };
}

const SETS: Record<string, () => { board: BoardDef; parts: Record<string, string> }> = {
  tht: () => make(boardBuilder({ w: 100, h: 74, color: 'green', solderSide: 'bottom' }).text('THT TEST', 34, -33, 2).text('SOLDER SIDE', 0, 33, 2, 'bottom'), [
    ['R1', 'res-220r-axial', -40, -30], ['R2', 'res-68k-axial', -40, -25], ['D3', 'dio-1n5819-axial', -40, -20], ['D4', 'dio-1n4148-axial', -40, -15],
    ['D1', 'led-red-5mm', -26, -28], ['D2', 'led-green-5mm', -17, -28], ['D5', 'led-yellow-5mm', -26, -18], ['D6', 'led-blue-5mm', -17, -18],
    ['C1', 'cap-10u-radial', -7, -28], ['C2', 'cap-100u-radial', 3, -28], ['C3', 'cap-10n-disc', -7, -17], ['C4', 'cap-100n-disc', 3, -17],
    ['U1', 'ic-ne555-dip8', 14, -24], ['XU2', 'soc-dip8', 27, -24], ['XU3', 'soc-dip8', 40, -20], ['U3', 'ic-lm358-dip8', 0, 0, 0, undefined, 'XU3'],
    ['J1', 'hdr-1x6', -38, -6], ['Q1', 'mos-irlz44n-to220', -20, -3, 0, [1, 3]], ['Q2', 'to92-test', -7, -5], ['S1', 'sw-slide', 8, -5],
    ['BT1', 'hold-cr2032', -33, 16], ['J2', 'term-2', -8, 15, 0, [1]], ['J3', 'wire-9v', 12, 24], ['J4', 'term-2', 40, 5, 90],
  ]),
  smd: () => make(boardBuilder({ w: 60, h: 40, color: 'purple', solderSide: 'top' }).text('SMD TEST', 20, 17.5, 1.6), [
    ['R1', 'res-4k7-0805', -25, -14], ['R2', 'res-33k-0805', -25, -9], ['C1', 'cap-100n-0805', -25, -4], ['D1', 'led-red-0805', -25, 1], ['D2', 'led-green-0805', -25, 6],
    ['U1', 'reg-3v3-sot23', -17, -12], ['U2', 'ic-mcp73831-sot235', -17, -4], ['J1', 'conn-jst-ph2', -17, 14, 180],
    ['M1', 'mod-ble-edge16', 0, -8, 0, [1]], ['S1', 'brk-ppg-4', 18, -4], ['S2', 'brk-temp-4', 4, 14],
  ]),
  plane: () => make(boardBuilder({ w: 50, h: 34, color: 'blue', solderSide: 'bottom' }).text('GROUND AREA', 0, 14, 1.6, 'bottom'), [
    ['Q1', 'mos-irlz44n-to220', 0, -6, 0, [1]], ['R1', 'res-10k-axial', -16, 0], ['J1', 'term-2', 16, 6, 0, [1]], ['C1', 'cap-10u-radial', -14, -10, 0, [1]],
  ]),
  tall: () => make(boardBuilder({ w: 26, h: 44, color: 'tan', solderSide: 'bottom' }).text('PRACTICE', 0, -18, 2).text('BOTTOM', 0, 16, 2, 'bottom'), [
    ['J1', 'hdr-1x6', 0, -6], ['R1', 'res-1k-axial', 0, 4, 90],
  ]),
};

export async function mount(root: HTMLElement, q: URLSearchParams): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  root.append(canvas);
  const stage = await createStage({ canvas, test: true });
  stage.setTheme(q.get('theme') === 'dark');
  const num = (k: string, d: number) => +(q.get(k) ?? d);
  const name = q.get('board') ?? 'tht';
  const stats: Record<string, number> = {};
  const tris = (o: { traverse(cb: (m: any) => void): void }) => {
    let n = 0;
    o.traverse((m) => { if (m instanceof Mesh && m.visible) n += ((m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3) * ((m as any).count ?? 1); });
    return Math.round(n);
  };

  const target = new Vector3();
  if (name === 'loads') {
    stage.setBoardSize(20, 10, 1.6);
    stage.boardRoot.visible = false;
    (['fan', 'battery-9v', 'coin-cell', 'lipo'] as LoadKind[]).forEach((k, i) => {
      const l = buildLoad(k, stage.mats);
      l.group.position.set(-48 + i * 32, 20, 40);
      l.setOn(true);
      for (let t = 0; t < 1.03; t += 0.03) l.tick(t);
      stats[k] = tris(l.group);
      stage.scene.add(l.group);
    });
    target.set(num('fx', 0), 32, 40);
  } else {
    const { board, parts } = SETS[name]();
    stage.setBoardSize(board.w, board.h, board.thickness);
    const b = buildBoard(board, stage.mats);
    stats.board = tris(b.group);
    stage.boardRoot.add(b.group);
    const views: Record<string, PartView> = {};
    if (!q.get('bare')) for (const s of board.slots) {
      const type = parts[s.ref] === 'to92-test' ? TO92 : getPart(parts[s.ref]);
      const v = (views[s.ref] = buildPart(type, s, board, stage.mats));
      if (q.get('flipped')) v.setFlipped(true);
      if (q.get('ghost')) v.setGhost(true);
      if (q.get('damaged')) v.setDamaged(true);
      if (q.get('trimmed')) s.pads.forEach((_, i) => v.setTrimmed(i + 1, true));
      if (type.kind === 'led') v.setOutput(q.get('lit') || q.get('burnt') ? { kind: 'led', ref: s.ref, on: !q.get('burnt'), brightness: num('b', 1), blinkHz: q.get('blink') ? 1 : undefined, burnt: !!q.get('burnt') } : null);
      if (type.kind === 'sensor' && q.get('lit')) v.setOutput({ kind: 'wave', ref: s.ref, ok: true, bpm: 60 });
      v.tick(num('t', 0));
      stats[`${s.ref} ${type.id}`] = tris(v.group);
      stage.boardRoot.add(v.group);
    }
    const side = (q.get('side') ?? 'top') as Side;
    stage.setSide(side, true);
    const ref = board.slots.find((s) => s.ref === q.get('ref'));
    const p = ref ? { x: ref.x, z: ref.z } : { x: num('fx', 0), z: num('fz', 0) };
    if (q.get('stage')) stage.setView((q.get('view') ?? 'board') as ViewId, p, true);
    target.copy(stage.toWorld(p, ref && side === 'top' ? num('up', 3) : 0));
    Object.assign(window, { __views: views, __board: b });
  }
  stage.renderNow();
  if (!q.get('stage')) {
    // Free camera that looks at one point from yaw and pitch.
    const yaw = (num('yaw', 0) * Math.PI) / 180, pitch = (num('pitch', 55) * Math.PI) / 180;
    const fov = 22, d = num('dist', 90) / 2 / Math.tan((fov * Math.PI) / 360);
    const eye = target.clone().add(new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(d));
    const free = new PerspectiveCamera(fov, canvas.clientWidth / canvas.clientHeight, Math.max(1, d * 0.2), d * 6);
    free.position.copy(eye); free.lookAt(target);
    stage.renderer.render(stage.scene, free);
    // Keep this picture: the stage draws again on resize only.
    stage.onFrame(() => {});
    requestAnimationFrame(() => stage.renderer.render(stage.scene, free));
    setTimeout(() => stage.renderer.render(stage.scene, free), 120);
  }
  Object.assign(window, { __stats: stats, __stage: stage });
}

const TO92 = { ...getPart('mos-irlz44n-to220'), id: 'to92-test', package: 'to-92' as const, name: 'Transistor', short: 'S8050', marking: { text: 'S8050 D331' } };
