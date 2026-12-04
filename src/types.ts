import type { PersonalRule } from './personal.ts';

// Shared types. Mirrors rules/schema.json; keep them in sync.

export type Pagination =
  | { method: 'none' }
  | { method: 'inline'; notes?: string }
  | { method: 'param'; fullpage: string; stripPathPage?: boolean; onlyIf?: string }
  | { method: 'fetch'; pageLinks: string; maxPages?: number };

export interface RuleOverrides {
  body?: string[];
  /** Blocks that belong at the top of the article but sit outside the body (an editor's summary, a photo gallery). */
  lead?: string[];
  /** Blocks that continue the article after the body but sit outside it (a photo slider after the intro). */
  trail?: string[];
  bodyAll?: boolean;
  remove?: string[];
  dropParagraphs?: string[];
  pagination?: Pagination;
}

export interface SiteRule extends RuleOverrides {
  id: string;
  name: string;
  domains: string[];
  articleUrl: string;
  body: string[];
  pagination: Pagination;
  variants?: Array<RuleOverrides & { when: string }>;
  logo?: string[];
  /** The main photo's caption, when the site prints it outside the body (Tribun). First match wins. */
  heroCaption?: string[];
  noCanary?: boolean;
  /** No stable body hook: the body comes from Readability on purpose, so the canary accepts that. */
  readabilityBody?: boolean;
  feed?: string;
  samples?: string[];
  verified?: string;
  notes?: string;
}

/** Pagination-only rule imported from AutoAllPage, for sites without a hand-written SiteRule. */
export interface PaginationOnlyRule {
  id: string;
  hostname: string; // regex source
  path: string; // regex source
  pagination: Pagination;
}

export interface CommonRules {
  version: number;
  dropParagraphs: string[];
  remove: string[];
  /** Regexes for summary-box headings ("Ringkasan Berita:"); matching boxes are rebuilt as a clean list. */
  summaryHeadings?: string[];
  quality: { minChars: number; maxLinkDensity: number };
}

export interface RuleSet {
  /** Monotonic version (YYYYMMDDHHmm). Remote rules replace bundled ones only if newer. */
  version: number;
  common: CommonRules;
  sites: SiteRule[];
  paginationOnly: PaginationOnlyRule[];
  /** Cosmetic hiding selectors per registrable domain, imported from AdBlockID/ABPindo. */
  adblock: Record<string, string[]>;
}

/** A SiteRule with its matching variant merged in and defaults filled. */
export interface ResolvedRule {
  id: string;
  name: string;
  body: string[];
  lead: string[];
  trail: string[];
  bodyAll: boolean;
  remove: string[];
  dropParagraphs: string[];
  pagination: Pagination;
  logo: string[];
  /** The main photo's caption outside the body (SiteRule.heroCaption). */
  heroCaption?: string[];
  /** True when only pagination is known (AutoAllPage import) and the body must come from Readability. */
  generic: boolean;
}

export interface ArticleMeta {
  title: string;
  byline?: string;
  published?: string;
  image?: string;
  /** The main photo's caption, when the site prints it outside the body (rule.heroCaption). */
  imageCaption?: string;
  siteName?: string;
  /** Outlet's official logo (absolute URL), shown in the overlay's masthead. */
  logo?: string;
  /** The dark colour the site draws its logo on (white lettering), detected from the live page. Unset = light ground. */
  logoGround?: string;
  section?: string;
  description?: string;
  /**
   * The outlet's other logos on the page (footer, JSON-LD), in order. Tried when the masthead logo's server
   * forbids reading its pixels (no CORS), before falling back to a plate. Merdeka: footer logo is readable.
   */
  logoFallbacks?: string[];
  /** The story's own video (YouTube embed address) when the page is a video story. */
  video?: string;
  /** The editor, when the outlet names one (Tribun's NewsArticle.editor). */
  editor?: string;
  /** The title with its italics kept (`<i>…</i>` only), when the outlet marks words in italic. */
  titleMarkup?: string;
}

export interface Article {
  meta: ArticleMeta;
  /** Cleaned, sanitized article body (detached element). */
  content: HTMLElement;
  source: 'rule' | 'readability';
  pages: number;
  /** The article goes on, but its other pages couldn't be loaded: a link to them on the site (render: a notice). */
  unloaded?: string;
  /** How many distractions were removed (Baca Juga boxes, ads, promos, embeds), for the sweep line. */
  swept: number;
  ruleId?: string;
}

export type RunResult =
  | { ok: true; article: Article }
  | { ok: false; reason: FailReason; detail?: string };

export type FailReason = 'not-article' | 'no-content' | 'low-quality' | 'error';

export interface Context {
  doc: Document;
  url: URL;
  rules: RuleSet;
  /** Fetches a same-origin URL and returns an inert parsed Document. Injected so Node tests/canary can provide their own. */
  fetchDocument: (url: URL) => Promise<Document>;
  log: (msg: string, data?: unknown) => void;
  /** The reader's personal rule for this outlet (src/personal.ts), already picked from settings. */
  personal?: PersonalRule;
  /** A page of a site with no rule is read as a generic article (Readability): the bookmark's "new site" mode (src/newsite.ts). */
  generic?: boolean;
}

/**
 * The article as the official rule alone makes it (no personal rule), for the editor: to retire entries the
 * rule already covers, to reset a page to it, and to draw what the rule removes.
 */
export interface OfficialView {
  article: Article;
  rule: ResolvedRule;
  /** Every selector the pipeline removes: common + site + adblock. */
  removeSelectors: string[];
}
