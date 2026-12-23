# Quality & Verification

How to know a change is right.

- Run `bun run verify` before opening a PR. While iterating, run only the checks that cover the change.
- Test meaningful behavior and important edge cases, not implementation details.
- Investigate a failure instead of bypassing the check. A test that passes on retry is a bug in the test or the code: reproduce it with `--retries=0 --repeat-each=10`.
- Keep documentation, types, tests, and examples consistent with the result.
- Report incomplete verification and unresolved limitations clearly.
