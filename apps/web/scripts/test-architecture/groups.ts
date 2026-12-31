import { matchesGlob } from 'node:path';

export const groups = {
  unit: {
    name: 'unit',
    include: ['src/client/**/*.test.ts'],
    exclude: ['**/*.integration.test.ts', '**/*.contract.test.ts'],
  },
  contract: {
    name: 'contract',
    include: ['contracts/**/*.test.ts', 'src/shared/**/*.test.ts', 'scripts/**/*.test.ts'],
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

export function browserProjects(suite: string): string[] {
  const [command, ...args] = suite.trim().split(/\s+/);
  const projects: string[] = [];
  for (const [index, arg] of args.entries()) {
    if (arg !== '--project' && !arg.startsWith('--project=')) continue;
    const project = arg === '--project' ? args[index + 1] : arg.slice('--project='.length);
    if (!project || project.startsWith('-')) throw new Error(`Missing project in ${suite}`);
    projects.push(`${command} --project=${project}`);
  }
  if (!projects.length) throw new Error(`Select explicit browser projects in ${suite}`);
  return projects;
}
