/** Shared materials for everything on the bench. Each call of createMats() returns its own set. */
import { Color, MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import type { Material } from 'three';
import type { Mats } from './api';

const MASK: Record<'green' | 'purple' | 'black' | 'blue' | 'tan', [color: number, rough: number]> = {
  green: [0x08492a, 0.42],
  purple: [0x3f1f72, 0.42],
  black: [0x15171a, 0.46],
  blue: [0x123f8c, 0.42],
  // Bare phenolic practice board, without solder mask.
  tan: [0xb98a4e, 0.62],
};

export function createMats(): Mats {
  const all: Material[] = [];
  const cache = new Map<string, Material>();
  const keep = <M extends Material>(name: string, m: M): M => { m.name = name; all.push(m); return m; };
  const std = (name: string, color: number, metalness: number, roughness: number, env = 1) =>
    keep(name, new MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: env }));
  const cached = <M extends Material>(key: string, make: () => M): M => {
    let m = cache.get(key) as M | undefined;
    if (!m) { m = keep(key, make()); cache.set(key, m); }
    return m;
  };

  return {
    solder: std('solder', 0xdcdedf, 1, 0.2, 1.25),
    copper: std('copper', 0xd98a5b, 1, 0.34, 1.15),
    gold: std('gold', 0xe6b95c, 1, 0.3, 1.15),
    tin: std('tin', 0xc9cbcc, 1, 0.3, 1.15),
    steel: std('steel', 0xb9bdc2, 1, 0.24, 1.1),
    epoxy: std('epoxy', 0x1b1c1e, 0, 0.6),
    ceramic: std('ceramic', 0xd3bd93, 0, 0.55),
    silk: std('silk', 0xeceee9, 0, 0.7),
    fr4: std('fr4', 0xb7a964, 0, 0.7),
    rubber: std('rubber', 0x17181b, 0, 0.82),
    brass: std('brass', 0xd4a64a, 1, 0.32, 1.1),
    mask: (color) => cached(`mask-${color}`, () => {
      const [hex, roughness] = MASK[color];
      return new MeshPhysicalMaterial({ color: hex, metalness: 0, roughness, clearcoat: color === 'tan' ? 0 : 0.55, clearcoatRoughness: 0.24 });
    }),
    plastic: (hex, gloss = 0.4) => cached(`plastic-${hex.toString(16)}-${gloss.toFixed(2)}`, () =>
      new MeshStandardMaterial({ color: hex, metalness: 0, roughness: Math.min(1, Math.max(0.08, 0.92 - 0.8 * gloss)) })),
    lens: (hex) => cached(`lens-${hex.toString(16)}`, () =>
      new MeshPhysicalMaterial({
        color: hex, metalness: 0, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.06, transparent: true, opacity: 0.72,
        // A little of its own colour, because light also passes through a real lens.
        emissive: new Color(hex), emissiveIntensity: 0.07,
      })),
    paint: (hex) => cached(`paint-${hex.toString(16)}`, () =>
      new MeshStandardMaterial({ color: hex, metalness: 0.3, roughness: 0.38 })),
    dispose() { for (const m of all) m.dispose(); all.length = 0; cache.clear(); },
  };
}
