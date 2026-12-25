
## Live regression check

Run `npm test` for deterministic fixtures, and `npm run test:live` after a public profile change. The latter reads the actual public profile HTML, requires exactly seven expected SVG images and fetches every image twice without converting a failed first round into success. HTML error pages, HTTP failures, missing or duplicated assets and wrong MIME all fail the gate. Report origin outages separately from local test success. A full visual browser check is also required when available; do not claim UI rendering when only HTTP checks succeeded.

The staged GitHub Pages mirror contains the same seven already-public SVGs; keep the profile's current links until the alternate origin has been independently deployed and checked. It is not a live deployment yet.
