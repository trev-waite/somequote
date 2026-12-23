import { describe, expect, it } from 'vitest';
import { DESK_PARTS } from './desk-geometry';
import { type Plan, project, roundedPlan, type Vec3 } from './iso';
import { contactShadow, lampShadow } from './shadow-geometry';

const box: Plan = { x: 40, y: 0, w: 10, d: 10, r: 0 };
const tube: Vec3[] = [
  [-10, 5, 60],
  [0, 5, 60],
  [10, 5, 60],
];

const horizontal = (d: string) => {
  const xs = [...d.matchAll(/[ML](-?[\d.]+) /g)].map(([, x]) => Number(x));
  return { from: Math.min(...xs), to: Math.max(...xs) };
};
const foot = horizontal(
  roundedPlan(box, 0)
    .map(project)
    .map(({ x, y }) => `L${x} ${y}`)
    .join(''),
);

describe('lampShadow', () => {
  it('falls away from the lamp, each layer reaching past the one before', () => {
    const layers = lampShadow(roundedPlan(box, 0), 20, tube).layers.map(horizontal);

    for (const { from } of layers) expect(from).toBeCloseTo(foot.from, 1);
    const reaches = layers.map(({ to }) => to);
    expect(reaches[0]).toBeGreaterThan(foot.to);
    expect(reaches).toEqual([...reaches].sort((a, b) => a - b));
  });

  it('stays finite for a solid nearly as tall as the lamp', () => {
    const { layers } = lampShadow(roundedPlan(box, 0), 59.99, tube);
    expect(Math.max(...layers.map((d) => horizontal(d).to))).toBeLessThan(foot.to * 2);
  });
});

describe('contactShadow', () => {
  it('surrounds the foot, closer the harder the object sits', () => {
    const width = (softness?: number) => {
      const { from, to } = horizontal(contactShadow(box, softness).layers.at(-1) ?? '');
      expect(from).toBeLessThan(foot.from);
      expect(to).toBeGreaterThan(foot.to);
      return to - from;
    };
    expect(width(0.5)).toBeLessThan(width());
  });
});

it('grounds the lamp and clock with the lamp on or off', () => {
  const sources = DESK_PARTS.flatMap((part) => (part.kind === 'shadow' ? [part.source] : []));
  expect(sources).toEqual(['room', 'lamp', 'room']);
});
