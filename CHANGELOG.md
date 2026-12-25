# Changelog

All notable changes to dhruvagrawat.com. Newest first.

## Unreleased: upgrade/portfolio

### Security
- Next.js 15.5.9 → 15.5.31 and eslint-config-next to match. Fixes 3 critical (unauthenticated remote code execution) and 13 high advisories. pnpm overrides pin patched postcss, nanoid, source-map-js, ws, lodash, semver and sharp; zod moves to v4. `pnpm audit --prod` goes from 53 findings to 0.
