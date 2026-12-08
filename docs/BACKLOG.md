# Backlog

Work queued for the weekly run ([MAINTAINING.md](MAINTAINING.md)). One line per item: what, why, and the source (sheet submission ID, issue number, or "maintainer"). Remove an item once it ships.

## Weekly queue

### First: after 0.8.0 (released 2026-11-19)

1. Done on 2026-11-19: Chrome 0.8.0 resent (the release run's upload was refused while 0.7.0 was in review); the API could upload but not publish it until the new permissions were justified, so the user filled in the justifications and submitted it from the dashboard. Check it went live (the store page's "Version" line). Next time a release adds a permission, the user fills in its justification before the release, or the upload stays a draft.
2. Edge: 0.10.0 was uploaded and published on 2026-11-27 but the store still showed 0.9.0 (named Sapu Berita) on 2026-12-01. Check it went live; if not by 2026-12-04, look in Partner Center. (Firefox is live at 0.10.0 and switched on in 0.10.1.) Edge refused 0.10.2 (2026-12-04 daily) and 0.11.0 (2026-12-04 weekly) with "submission is in progress", so a review is still open in Partner Center; once it clears, resend the latest release.
3. Tell the user the old Tally form can be deleted: on 2026-12-02 (two weeks after 0.7.0) its sheet held no submissions at all.

### Other items

- **Old Chromium (Kiwi 107): the send question didn't show.** Not reproducible with the Popover API switched off (the question sits on top and can be tapped). Most likely the switch in Pengaturan had already been touched once, which counts as an answer. Since the UI sweep a note says when edits were sent, so this shows on the phone. Close this if the user sees the note on Kiwi. Source: user, 2026-11-18.
- **Pikiran Rakyat: pages 2+ can't be merged.** Cloudflare answers the reader's page=all request with a challenge (403), even from inside the page, and a hidden frame stays on it too. Getting past it would mean defeating bot protection, so don't. Since the UI sweep the article ends with a link to the full page; opening it passes the check and the reader sweeps it. Revisit only if Pikiran Rakyat changes its setup. Source: maintainer.
- **Detik: some paragraphs contain their subhead run into the text** ("Harga tiket dan fasilitas paramotor Cikarang Sebelum menikmati…"). It is in Detik's own text with no break, so there's nothing reliable to split on. Leave unless it turns out to be common. Source: maintainer, 2026-11-19.
- **Empty template rows keep arriving in the form sheet.** Every field is the literal placeholder (`{kind}`, `{url}`…), five so far (2026-11-20 to 2026-11-30, all recorded `wontfix`). The app always fills the fields, so something sends the raw prefill link (a link preview, crawler or someone opening the form address by hand). Check where the unfilled address is exposed and whether the form can reject placeholder rows. Source: g:11/20/2026 21:39:45, g:11/30/2026 6:05:34.
- **Extension popup: first real use on a phone.** Kiwi and Edge for Android open the popup as a sheet or page, Firefox for Android as a tab; the permission prompt for "Tawarkan…" also differs per browser. Check each once after 0.8.0 is in the stores. Source: maintainer, 2026-11-19.
- **DW www pages: inline photos are empty.** On www.dw.com the photos in the middle of an article are lazy: until scrolled to, the live page has `<img src="">`, so the clean view shows their caption only (amp.dw.com is fine since the weekly run of 2026-11-20). The URLs survive only as a template (`data-url=".../<id>_${formatId}.jpg"`) in the server HTML and in `window.__APP_STATE__`. Options: a rule option to read images from that template (format 906 is 1110px wide), or send www readers to the amp page. Source: maintainer, 2026-11-20.
- **Canary: a one-off 5xx from a site fails the whole run.** On 2026-11-23 one Kumparan sample answered HTTP 500 in CI while the other sample passed and it read fine on a rerun. Again on 2026-12-06: both KompasTV samples answered HTTP 502 in CI, read fine from the cloud an hour later. Consider treating a 5xx as a warning, or retrying it once, so the canary only goes red for real breakage (a CI tooling change, so weekly). Source: maintainer, 2026-11-23.
- **Kumparan user stories aren't recognised.** Pages like `m.kumparan.com/<user>/<slug>/full` have no id, so `articleUrl` doesn't match, the reader doesn't start and the editor offers "Usulan situs baru" for a supported site. Check the layout of these pages and widen `articleUrl` if they are real stories. Kumparan answers cloud IPs with a 403 ("IP Anda terdeteksi melakukan traffic yang tidak wajar"), so the cloud weekly run of 2026-12-04 couldn't look; check it from CI (the canary reaches Kumparan) or a home connection. Since 0.11.0 the extension button says the site is supported and offers a report instead of a new-site draft. Source: g:12/3/2026 13:05:20.
- **Canary red on The Sun: a bot check it doesn't recognise.** Since 2026-12-05 both samples answer cloud and CI IPs with HTTP 200 and a "Verifying Device" page (a JS device check, 72 chars of text), also in headless Chromium, so the canary reports `low-quality` instead of *blocked*. Teach `isChallenge` (tools/lib/dom.ts) this page, e.g. by its `<title>Verifying Device</title>`, with a test, so it counts as blocked (CI tooling, so weekly). The rule itself couldn't be checked from the cloud; check it from a home connection if readers report it. Source: canary run 47477235282.
- **Detik: "Saksikan Live detikPagi" line in the article.** A reader removed a paragraph starting "Saksikan Live detikPagi" from a detikFinance story (finance.detik.com/infrastruktur/d-8786069/rencana-impor-krl-muncul-lagi). It was gone from that page and from 30 recent news/finance articles at 13:00 WIB on 2026-12-08, and the saved pages only carry detikPagi CSS, so it is likely inserted only around the morning live show. Check a Detik article during detikPagi (roughly 06:00 to 09:00 WIB) and, if it is a paragraph, add `^saksikan live detikpagi\b` to `dropParagraphs` with a fixture. Source: g:12/7/2026 3:05:20.
- **New site: Tempo (tempo.co).** Reader's draft rule: body `article.grow.overflow-x-clip > div > div > div`, nothing removed, `articleUrl` limited to `/hukum/`; widen it to every section and check paywalled stories end cleanly. Source: g:12/7/2026 17:39:26.
- **New site: The Guardian (theguardian.com).** Reader's draft rule: body `article.dcr-1st1zkz` (a generated class, likely to change), nothing removed, `articleUrl` limited to `/us-news/…/dec/…`; needs a stable body selector and an `articleUrl` for all sections and months. Source: g:12/6/2026 13:49:22.

## Pinned by the user

Leave these alone unless the user asks.

- **Editor and feedback page design polish:**
  - blue source labels can overlap the site's own text;
  - Kompas's main photo isn't marked in the editor.
- **Testing on a real phone** (Android and iPhone).
- **iPhone Shortcut iCloud link.** It needs the user's iPhone: paste `dist/apple-loader.js` into a Shortcut once, then put the link in `site/index.html` (`ICLOUD_SHORTCUT`) and `docs/install-apple.md`.
