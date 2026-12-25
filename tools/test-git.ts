import { execFileSync } from 'node:child_process';

/** Independent of the developer's global git config, and without the upkeep git starts per commit. */
const CONFIG = [
  'user.name=t',
  'user.email=t@t',
  'commit.gpgsign=false',
  'core.hooksPath=/dev/null',
  'maintenance.auto=false',
].flatMap((setting) => ['-c', setting]);

export const createGit =
  (repo: () => string) =>
  (...args: string[]) =>
    execFileSync('git', [...CONFIG, ...args], { cwd: repo(), encoding: 'utf8' }).trim();
