
## Live regression check

Run `npm test` for deterministic fixtures, and `npm run test:live` after a public profile change. The latter reads the actual public profile HTML, requires exactly seven expected SVG images and fetches every image twice without converting a failed first round into success. HTML error pages, HTTP failures, missing or duplicated assets and wrong MIME all fail the gate. Report origin outages separately from local test success. A full visual browser check is also required when available; do not claim UI rendering when only HTTP checks succeeded.

The initial Pages mirror was deployed from the seven already-public SVGs and verified twice against exact MIME, length and SHA-256 before switching the README.

Daily refresh is deliberately two-phase: Chronos keeps the last deployed, verified managed README sections, creates a new versioned mirror and candidate, and commits that candidate without publishing speculative links. The existing Pages workflow deploys on a successful main-branch Chronos run under its existing permissions. At the next refresh the candidate is promoted only after all seven remote SVGs and its versioned click-map are verified twice; if deployment or verification fails the old links remain. The six fixed-name scenes update with the Pages deploy, and the Orrery can lag by one successful refresh. Previous versioned artwork and click maps are retained. No extra on-demand workflow run is needed.
