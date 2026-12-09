// Daily live check: newest article per site (via RSS) + each rule's samples must pass the pipeline.
// Exit code 1 if any site fails, so the GitHub Action goes red and emails the maintainer.
import { run } from '../src/index.ts';
import { assembleRuleSet } from './lib/rules.ts';
import { findRule } from '../src/rules/match.ts';
import { documentFromHtml, fetchHtml, nodeContext } from './lib/dom.ts';

const rules = assembleRuleSet();
let failures = 0;
let blocked = 0;
let gone = 0;
let serverErrors = 0;
// 401/403/429, a bot check instead of the page (lib/dom.ts isChallenge), or a dropped connection means the site refused
// the CI runner's datacenter IP, not that the rule broke.
const BLOCKED = /^(Error: HTTP (401|403|429) |Error: HTTP \d+ challenge |TypeError: fetch failed|TimeoutError)/;
// A 5xx that persisted through fetchHtml's retry: the site's server is failing, which no rule change can fix.
const SERVER_ERROR = /^Error: HTTP 5\d\d /;

async function newestFromFeed(feed: string): Promise<string | undefined> {
  try {
    const { html: xml } = await fetchHtml(feed);
    return xml.match(/<item>[\s\S]*?<link>(?:<!\[CDATA\[)?\s*([^<\]\s]+)/)?.[1];
  } catch {
    return undefined;
  }
}

for (const site of rules.sites) {
  if (site.noCanary) {
    console.log(`⏭  ${site.id} skipped (blocks non-browser requests; verified in a browser)`);
    continue;
  }
  const newest = site.feed ? await newestFromFeed(site.feed) : undefined;
  // Feeds carry more than articles (infographics, videos, galleries); only check what the rule is for.
  const fresh = newest && findRule(rules, new URL(newest))?.id === site.id ? newest : undefined;
  if (newest && !fresh) console.log(`⏭  ${site.id} newest feed item isn't an article page: ${newest}`);
  const urls = [...new Set([fresh, ...(site.samples ?? [])].filter((u): u is string => !!u))];

  for (const url of urls) {
    try {
      const { html, finalUrl } = await fetchHtml(url);
      // An article the site took down often redirects to the home page: the sample is gone, the rule may be fine.
      if (new URL(finalUrl).pathname.replace(/\/+$/, '') === '' && new URL(url).pathname.length > 1) {
        gone++;
        console.log(`::warning title=${site.id} sample is gone::${url} now redirects to the home page; replace it in rules/sites/${site.id}.json`);
        continue;
      }
      const result = await run(nodeContext(documentFromHtml(html, finalUrl), finalUrl, rules));
      if (!result.ok) throw new Error(`${result.reason} ${result.detail ?? ''}`);
      // A rule that silently falls back to Readability is a rule that broke.
      if (result.article.source !== 'rule' && !site.readabilityBody) throw new Error('site rule no longer matches (fell back to Readability)');
      const chars = (result.article.content.textContent ?? '').replace(/\s+/g, ' ').trim().length;
      console.log(`✅ ${site.id} ${chars} chars, ${result.article.pages} page(s)  ${url}`);
    } catch (err) {
      if (BLOCKED.test(String(err))) {
        blocked++;
        console.log(`::warning title=${site.id} blocked the canary::${String(err)}`);
        continue;
      }
      if (SERVER_ERROR.test(String(err))) {
        serverErrors++;
        console.log(`::warning title=${site.id} server error::${String(err)} (twice); if it repeats on later days, check the site in a browser`);
        continue;
      }
      failures++;
      console.log(`❌ ${site.id}  ${url}\n   ${String(err)}`);
    }
  }
}

if (blocked) console.log(`${blocked} request(s) blocked by the site; check those in a browser.`);
if (serverErrors) console.log(`${serverErrors} request(s) failed with a server error twice; not counted as a broken rule.`);
if (gone) console.log(`${gone} sample(s) gone (redirect to the home page); replace them.`);
process.exit(failures ? 1 : 0);
