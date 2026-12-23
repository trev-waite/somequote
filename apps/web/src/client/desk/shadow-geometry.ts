import { hull, insetPlan, type Plan, pathOf, project, roundedPlan, type Vec3 } from './iso';

export interface Shadow {
  /** Drawn over one another, so a shadow is darkest where every layer overlaps. */
  readonly layers: readonly string[];
  readonly source: 'lamp' | 'room';
}

const CONTACT_SPREAD = [0.8, 2, 3.6] as const;
/** Past this share of its distance from the lamp, a shadow is lost in the light of the room. */
const FARTHEST_REACH = 0.5;

const outline = (points: readonly Vec3[]) => pathOf(hull(points.map(project)), true);

/** The dark where something meets the surface at `z`, whether or not the lamp is lit. */
export const contactShadow = (plan: Plan, softness = 1, z = 0): Shadow => ({
  source: 'room',
  layers: CONTACT_SPREAD.map((spread) => {
    const by = spread * softness;
    return outline(roundedPlan({ ...insetPlan(plan, -by), r: plan.r + by }, z));
  }),
});

/**
 * What an upright solid hides of a tube of light. Each layer is cast from the next point along the
 * tube and reaches farther, so they agree at the solid's foot and thin out with distance.
 */
export function lampShadow(foot: readonly Vec3[], height: number, tube: readonly Vec3[]): Shadow {
  return {
    source: 'lamp',
    layers: tube.map(([bulbX, bulbY, bulbZ], index) => {
      const reach =
        (Math.min(height / (bulbZ - height), FARTHEST_REACH) * (index + 1)) / tube.length;
      const top = foot.map(([x, y]): Vec3 => [x + (x - bulbX) * reach, y + (y - bulbY) * reach, 0]);
      return outline([...foot, ...top]);
    }),
  };
}
