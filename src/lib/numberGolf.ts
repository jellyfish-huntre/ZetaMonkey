import { createSeededRandom } from './mathEngine';
import { pick } from './prototypeGames';

export const GOLF_CLUBS = [
  { label: '+5', apply: (value: number) => value + 5 },
  { label: '−3', apply: (value: number) => value - 3 },
  { label: '×2', apply: (value: number) => value * 2 },
  { label: '÷2', apply: (value: number) => value / 2 },
] as const;

export type GolfClub = (typeof GOLF_CLUBS)[number];

export function golfShot(value: number, club: GolfClub): number | null {
  const next = club.apply(value);
  return Number.isInteger(next) && next >= 0 && next <= 99 && next !== value ? next : null;
}

export function golfDistances(start: number): Map<number, number> {
  const distances = new Map([[start, 0]]);
  const queue = [start];
  for (const current of queue) {
    const distance = distances.get(current) ?? 0;
    for (const club of GOLF_CLUBS) {
      const next = golfShot(current, club);
      if (next === null || distances.has(next)) continue;
      distances.set(next, distance + 1);
      queue.push(next);
    }
  }
  return distances;
}

export function golfHole(seed: number, hole: number) {
  const random = createSeededRandom(seed);
  const start = 5 + Math.floor(random() * 30);
  const distances = golfDistances(start);
  const preferredDistance = hole < 3 ? 3 : 4;
  const candidates = [...distances].filter(([value, distance]) => value >= 8
    && (distance === preferredDistance || distance === preferredDistance + 1));
  const [target, shortest] = pick(candidates.length ? candidates : [...distances].filter(([, distance]) => distance >= 2), seed + 137);
  return {
    start,
    target,
    shortest,
    par: shortest + 1,
    // Two extra strokes represent a legal doubling/halving detour from the tee.
    computerStrokes: shortest + (random() < .25 ? 0 : 2),
  };
}
