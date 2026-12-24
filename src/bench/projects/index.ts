/** All projects, in the order of the level list. */
import type { ProjectDef } from '../contract';
import { blinkerProject } from './blinker';
import { lightProject } from './light';
import { practiceProject } from './practice';
import { repairProject } from './repair';
import { ringProject } from './ring';
import { sensorProject } from './sensor';
import { switchProject } from './switch';

export { tapped, type BenchResult } from './light';
export { makeRepairProject } from './repair';

export const PROJECTS: ProjectDef[] = [
  practiceProject, lightProject, blinkerProject, switchProject, repairProject, sensorProject, ringProject,
];

/** Throws when the id is unknown. */
export function getProject(id: string): ProjectDef {
  const p = PROJECTS.find((q) => q.id === id);
  if (!p) throw new Error(`Unknown project: ${id}`);
  return p;
}
