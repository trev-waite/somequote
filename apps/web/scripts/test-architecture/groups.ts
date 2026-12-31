import { matchesGlob } from 'node:path';

export const groups = {
  unit: {
    name: 'unit',
    include: ['src/client/**/*.test.ts'],
    exclude: ['**/*.integration.test.ts', '**/*.contract.test.ts'],
  },
  contract: {
    name: 'contract',
    include: [
      'contracts/**/*.test.ts',
      'src/client/**/*.contract.test.ts',
      'src/shared/**/*.test.ts',
      'scripts/**/*.test.ts',
    ],
  },
  react: {
    name: 'react-integration',
    include: ['src/client/**/*.test.tsx', 'src/client/**/*.integration.test.ts'],
  },
  worker: {
    name: 'worker-integration',
    include: ['src/worker/**/*.test.ts'],
  },
};

export function groupsFor(file: string): string[] {
  const matches = (pattern: string) => matchesGlob(file, pattern);
  return Object.values(groups)
    .filter(
      (group) =>
        group.include.some(matches) && !('exclude' in group && group.exclude.some(matches)),
    )
    .map((group) => group.name);
}
