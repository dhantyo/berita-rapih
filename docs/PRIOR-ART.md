# Prior art and reused code

Checked 2026-11-10. Rule of the project: reuse tested code unless it's clearly inelegant.

## Reused

| What | Used for | License | Notes |
|---|---|---|---|
| [@mozilla/readability](https://github.com/mozilla/readability) | Fallback article extraction | Apache-2.0 | Powers Firefox reader mode. Tested on Detik, CNN Indonesia, Kompas, Tribun and Liputan6: finds the body on all 5, but leaves some junk and only reads page 1. |
| [DOMPurify](https://github.com/cure53/DOMPurify) | Sanitizing extracted HTML before rendering | MPL-2.0 / Apache-2.0 | Standard choice for safe HTML re-rendering. |
| [PhotoSwipe](https://github.com/dimsemenov/photoswipe) | Full-screen photo viewer: swipe, pinch and double-tap zoom | MIT | Mature touch-gesture handling; bundled core only (no lightbox module), styles injected into the shadow root. |
| [@ghostery/adblocker](https://github.com/ghostery/adblocker) | Build-time: turn filter lists into per-domain hiding selectors | MPL-2.0 | Used only in `tools/`, not shipped. |
| [AdBlockID](https://github.com/realodix/AdBlockID) | Ad, video and annoyance selectors | GPL-3.0 | Updated 2026-11-09. Has no "Baca Juga" rules. |
| [ABPindo](https://github.com/ABPindo/indonesianadblockrules) | Ad selectors | GPL-3.0 | Updated 2026-11-08. |
| [AutoAllPage](https://github.com/reforget-id/AutoAllPage) | Pagination rules for 51 Indonesian sites; our `pagination` schema copies its `method` / `fullpage` model | GPL-3.0 | Last commit 2026-05-08. |
| Mercury/Postlight Parser custom extractors | Design reference for per-site rule shape | MIT | Upstream looks unmaintained; only the idea is reused. |

## Considered and rejected

| What | Why not |
|---|---|
| Bacatari (Firefox extension) | Closest existing project, but stale (last update 2025-05), 1 user, Firefox-only. |
| Show All News, Indonesia news page all | Subsets of AutoAllPage, or dead. |
| [URLCheck](https://github.com/TrianguloY/URLCheck) (CC BY 4.0) | Looked at as a base for the Android link router. The router needs far less than a general link interceptor, so `apps/android` is its own small plain-Java app with no URLCheck code. |
| Defuddle | Promising (MIT, has site extractors), but describes itself as "very much a work in progress" and has no published accuracy benchmark. Revisit as an alternative fallback; it's a one-line swap in `src/extract/fallback.ts`. |
| Retry libraries for the canary's fetch (checked 2026-12-09) | It needs one retry on a 5xx. `undici`'s `RetryAgent` is the tested choice, but it is a second HTTP client: Node 22's built-in fetch bundles undici 6, the npm package is 8, and mixing them is unsupported. `p-retry` only re-runs a function, so the 5xx check stays ours anyway, and `fetch-retry` is unmaintained since 2024. A few lines in `tools/lib/dom.ts` instead. |
| JSON-LD `articleBody` | None of the 5 outlets include it. Still used for metadata. |
| RSS full text | Summaries only on every outlet checked. Used only by the canary to discover fresh articles. |

## Licensing consequence

Shipping AdBlockID-, ABPindo- or AutoAllPage-derived data makes the project **GPL-3.0**. That fits a community-maintained project, and the repo is licensed GPL-3.0-only.
