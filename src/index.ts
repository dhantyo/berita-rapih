import type { Article, ArticleMeta, Context, ResolvedRule, RunResult } from './types.ts';
import { adblockSelectors, findRule } from './rules/match.ts';
import { extractMetadata } from './extract/metadata.ts';
import { findLogo, groundForSrc, logoAlternates } from './extract/logo.ts';
import { extractByRule } from './extract/content.ts';
import { extractWithReadability } from './extract/fallback.ts';
import { assessQuality } from './extract/quality.ts';
import { needsNetwork, paginate, type Extractor } from './paginate/index.ts';
import { clean, dropPatterns, isDroppedText } from './clean/index.ts';
import { sanitize } from './clean/sanitize.ts';
import { prependMainVideo } from './clean/embeds.ts';
import { genericRuleFor } from './newsite.ts';
import { collapse, safeQuery, textKey } from './dom.ts';
import { applyPersonal, applyPersonalContent, matchPersonalSite } from './personal.ts';

export type { PersonalRule } from './personal.ts';
export type { Article, Context, RunResult, RuleSet } from './types.ts';
export { renderOverlay, type OverlayHandle, type OverlayOptions } from './render/overlay.ts';
export { loadRules, refreshRulesIfStale } from './rules/load.ts';
export { fetchSameOriginDocument, parseHtml } from './dom.ts';

/** Called with the first (page 1) result right away, then again once extra pages are merged in. */
export type ProgressCallback = (result: RunResult, morePagesLoading: boolean) => void;

/**
 * The whole pipeline: match → metadata → extract (rule, else Readability) → paginate → clean → sanitize → quality gate.
 * Pure with respect to the page: it reads ctx.doc but never mutates it. Rendering is the caller's choice.
 *
 * With `onProgress`, page 1 is reported before pagination starts so the reader isn't kept waiting on
 * extra network requests. The returned promise always resolves to the final (merged) result.
 */
export async function run(ctx: Context, onProgress?: ProgressCallback): Promise<RunResult> {
  try {
    // The reader's own rule: a new site only where no official rule matched (a pagination-only import doesn't count),
    // otherwise extra removals merged over the official one.
    const official = findRule(ctx.rules, ctx.url) ?? (ctx.generic ? genericRuleFor(ctx.url.hostname) : null);
    const mine = (!official || official.generic) && matchPersonalSite(ctx.personal, ctx.url, ctx.rules);
    const rule = mine || (official && ctx.personal ? applyPersonal(official, ctx.personal) : official);
    if (!rule) return report({ ok: false, reason: 'not-article' });

    const extracted = extractMetadata(ctx.doc, ctx.personal?.fields);
    // The site's own masthead logo (auto-detected, carries regional brands) beats the generic JSON-LD one.
    const masthead = findLogo(ctx.doc, rule.logo);
    const meta = masthead
      ? {
          ...extracted,
          logo: masthead.src,
          logoGround: masthead.darkGround,
          logoFallbacks: [...logoAlternates(ctx.doc, masthead.src), extracted.logo]
            .filter((u, i, all): u is string => !!u && u !== masthead.src && all.indexOf(u) === i),
        }
      : { ...extracted, logoGround: extracted.logo ? groundForSrc(ctx.doc, extracted.logo) : undefined };
    // The main photo's caption, where the site prints it beside the photo instead of in the page data (Tribun).
    // Not for a photo the reader picked themselves: the caption belongs to the site's own one.
    if (meta.image && rule.heroCaption && !ctx.personal?.fields?.image) meta.imageCaption = heroCaption(ctx.doc, rule.heroCaption);
    // A description that is itself a line the rules drop (Tribun's video pages: an app ad) is no description.
    if (meta.description && isDroppedText(meta.description, dropPatterns(rule, ctx.rules))) meta.description = undefined;
    const q = ctx.rules.common.quality;

    const byRule: Extractor = (doc) => extractByRule(doc, rule);
    let source: Article['source'] = 'rule';
    let extract: Extractor = byRule;
    let body = rule.generic ? null : byRule(ctx.doc);
    if (!body || !assessQuality(body, q).ok) {
      ctx.log(`rule ${rule.id} gave no usable body, trying Readability`);
      source = 'readability';
      extract = extractWithReadability;
      body = extract(ctx.doc);
    }
    if (!body) return report({ ok: false, reason: 'no-content' });

    if (onProgress && needsNetwork(rule, ctx)) {
      // Show page 1 now instead of waiting on the network. Use a copy: pagination may append to `body`.
      onProgress(finish(body.cloneNode(true) as HTMLElement, 1), true);
    }

    // Other pages are extracted the same way page 1 was.
    const { container, pages, unloaded } = await paginate(body, rule, extract, ctx);
    const done = finish(container, pages);
    if (done.ok && unloaded) done.article.unloaded = unloaded;
    return report(done);

    function finish(container: HTMLElement, pages: number): RunResult {
      return finishArticle(container, pages, rule!, meta, source, ctx);
    }
  } catch (err) {
    return report({ ok: false, reason: 'error', detail: String(err) });
  }

  function report(result: RunResult): RunResult {
    onProgress?.(result, false);
    return result;
  }
}

/** Text of the first caption selector that matches with some text, capped to a caption's length. */
function heroCaption(doc: Document, selectors: string[]): string | undefined {
  for (const sel of selectors) {
    const text = collapse(safeQuery(doc, sel)?.textContent);
    if (text) return text.length > 600 ? `${text.slice(0, 599).trimEnd()}…` : text;
  }
  return undefined;
}

/**
 * Some stories open with a copy of their headline as the first paragraph (Tribun: an italic `<p><em>` of the
 * title). The headline is already shown above, so the copy goes. Only the first text block is looked at.
 */
export function dropTitleEcho(container: HTMLElement, title: string | undefined): number {
  const want = textKey(title);
  if (want.length < 15) return 0;
  for (const el of container.querySelectorAll('p, h1, h2, h3, h4, h5, div')) {
    if (el.closest('figure, blockquote') || el.querySelector('p, div, h1, h2, h3, h4, h5, img, figure')) continue;
    const text = textKey(el.textContent);
    if (!text) continue;
    if (text !== want) return 0;
    el.remove();
    return 1;
  }
  return 0;
}

function finishArticle(
  container: HTMLElement,
  pages: number,
  rule: ResolvedRule,
  meta: ArticleMeta,
  source: Article['source'],
  ctx: Context,
): RunResult {
  const swept = clean(container, rule, ctx.rules, adblockSelectors(ctx.rules, ctx.url.hostname), ctx.url) + dropTitleEcho(container, meta.title);
  if (meta.video) prependMainVideo(container, meta.video);
  const content = sanitize(container);
  applyPersonalContent(content, ctx.personal, ctx.doc);
  const quality = assessQuality(content, ctx.rules.common.quality);
  if (!quality.ok) return { ok: false, reason: 'low-quality', detail: JSON.stringify(quality) };
  return { ok: true, article: { meta, content, source, pages, swept, ruleId: rule.id } };
}
