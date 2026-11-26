import crypto from 'node:crypto';
import path from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import type { BriefingCard, RssFeedSource } from '../../shared/types/index.js';
import { validateExternalUrl } from '../../shared/utilities/url-safety.js';
import { atomicWriteText, readValidatedJson } from '../storage/atomic-json.js';
import type { AuraLogger } from '../storage/logger.js';

const BriefingStoreSchema = z.object({
  schemaVersion: z.number().int().min(1),
  cards: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      summary: z.string(),
      source: z.string(),
      category: z.string(),
      publishedAt: z.string(),
      url: z.string(),
      saved: z.boolean(),
      dismissed: z.boolean(),
      fetchedAt: z.string(),
    }),
  ),
  lastRefreshedAt: z.string().nullable(),
});

function stripHtml(raw: unknown): string {
  const str = typeof raw === 'string' ? raw : typeof raw === 'object' && raw !== null && '#text' in raw ? String((raw as Record<string, unknown>)['#text']) : '';
  return str
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractLink(entry: Record<string, unknown>): string {
  const link = entry.link;
  if (typeof link === 'string') return link.trim();
  if (Array.isArray(link)) {
    for (const item of link) {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        if (obj['@_rel'] === 'alternate' && typeof obj['@_href'] === 'string') return obj['@_href'];
        if (typeof obj['@_href'] === 'string') return obj['@_href'];
      }
    }
  }
  if (link && typeof link === 'object') {
    const obj = link as Record<string, unknown>;
    if (typeof obj['@_href'] === 'string') return obj['@_href'];
  }
  return '';
}

export class BriefingService {
  private readonly filePath: string;
  private cards: BriefingCard[] = [];
  private lastRefreshedAt: string | null = null;
  private readonly parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: true,
  });

  constructor(
    briefingsDir: string,
    private readonly logger?: AuraLogger,
    private readonly fetchFn: typeof fetch = globalThis.fetch.bind(globalThis),
  ) {
    this.filePath = path.join(briefingsDir, 'briefings.json');
  }

  async load(): Promise<{ cards: BriefingCard[]; lastRefreshedAt: string | null }> {
    const stored = await readValidatedJson(
      this.filePath,
      BriefingStoreSchema,
      { schemaVersion: 1, cards: [], lastRefreshedAt: null },
      (err) => this.logger?.warn('briefing', `Recovered briefings JSON: ${String(err)}`),
    );
    this.cards = stored.cards;
    this.lastRefreshedAt = stored.lastRefreshedAt;
    return { cards: this.list(), lastRefreshedAt: this.lastRefreshedAt };
  }

  list(includeDismissed = false): BriefingCard[] {
    return this.cards
      .filter((c) => includeDismissed || !c.dismissed)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  parseRssXml(xmlText: string, feed: RssFeedSource): BriefingCard[] {
    const doc = this.parser.parse(xmlText) as Record<string, unknown>;
    const fetchedAt = new Date().toISOString();
    const out: BriefingCard[] = [];

    // RSS 2.0
    const rss = doc.rss as Record<string, unknown> | undefined;
    const channel = (rss?.channel ?? doc.channel) as Record<string, unknown> | undefined;
    const rssItems = channel?.item
      ? Array.isArray(channel.item)
        ? channel.item
        : [channel.item]
      : [];

    for (const rawItem of rssItems.slice(0, 6)) {
      const item = rawItem as Record<string, unknown>;
      const title = stripHtml(item.title);
      const url = extractLink(item);
      const valid = validateExternalUrl(url);
      if (!title || !valid.valid || !valid.normalizedUrl) continue;

      const summary = stripHtml(item.description ?? item['content:encoded'] ?? '').slice(0, 260);
      const pubDateRaw = typeof item.pubDate === 'string' ? item.pubDate : typeof item['dc:date'] === 'string' ? item['dc:date'] : '';
      const parsedDate = pubDateRaw && !Number.isNaN(Date.parse(pubDateRaw)) ? new Date(pubDateRaw).toISOString() : fetchedAt;

      out.push({
        id: `brf_${crypto.createHash('sha256').update(valid.normalizedUrl).digest('hex').slice(0, 16)}`,
        title,
        summary: summary || `Published on ${feed.name}.`,
        source: feed.name,
        category: feed.category,
        publishedAt: parsedDate,
        url: valid.normalizedUrl,
        saved: false,
        dismissed: false,
        fetchedAt,
      });
    }

    // Atom
    const atomFeed = doc.feed as Record<string, unknown> | undefined;
    const atomEntries = atomFeed?.entry
      ? Array.isArray(atomFeed.entry)
        ? atomFeed.entry
        : [atomFeed.entry]
      : [];

    for (const rawEntry of atomEntries.slice(0, 6)) {
      const entry = rawEntry as Record<string, unknown>;
      const title = stripHtml(entry.title);
      const url = extractLink(entry);
      const valid = validateExternalUrl(url);
      if (!title || !valid.valid || !valid.normalizedUrl) continue;

      const summary = stripHtml(entry.summary ?? entry.content ?? '').slice(0, 260);
      const dateRaw = typeof entry.updated === 'string' ? entry.updated : typeof entry.published === 'string' ? entry.published : '';
      const parsedDate = dateRaw && !Number.isNaN(Date.parse(dateRaw)) ? new Date(dateRaw).toISOString() : fetchedAt;

      out.push({
        id: `brf_${crypto.createHash('sha256').update(valid.normalizedUrl).digest('hex').slice(0, 16)}`,
        title,
        summary: summary || `Published on ${feed.name}.`,
        source: feed.name,
        category: feed.category,
        publishedAt: parsedDate,
        url: valid.normalizedUrl,
        saved: false,
        dismissed: false,
        fetchedAt,
      });
    }

    return out;
  }

  async refreshFromFeeds(
    feeds: RssFeedSource[],
    categories: string[],
  ): Promise<{ cards: BriefingCard[]; lastRefreshedAt: string | null; errors: Array<{ feed: string; message: string }> }> {
    const activeFeeds = feeds.filter(
      (f) => f.enabled && (categories.length === 0 || categories.includes(f.category)),
    );
    const errors: Array<{ feed: string; message: string }> = [];
    const existingById = new Map(this.cards.map((c) => [c.id, c]));
    const freshCards: BriefingCard[] = [];

    await Promise.all(
      activeFeeds.map(async (feed) => {
        const urlCheck = validateExternalUrl(feed.url);
        if (!urlCheck.valid || !urlCheck.normalizedUrl) {
          errors.push({ feed: feed.name, message: urlCheck.reason ?? 'Invalid feed URL' });
          return;
        }
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 9000);
          const res = await this.fetchFn(urlCheck.normalizedUrl, {
            signal: controller.signal,
            headers: { 'User-Agent': 'AURA-Personal-AI/1.0 (+RSS Reader)' },
          });
          clearTimeout(timer);
          if (!res.ok) {
            errors.push({ feed: feed.name, message: `HTTP ${res.status}` });
            return;
          }
          const xml = await res.text();
          const parsed = this.parseRssXml(xml, feed);
          for (const card of parsed) {
            const prev = existingById.get(card.id);
            freshCards.push(
              prev
                ? { ...card, saved: prev.saved, dismissed: prev.dismissed }
                : card,
            );
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push({ feed: feed.name, message: msg });
          this.logger?.warn('briefing', `Feed "${feed.name}" failed: ${msg}`);
        }
      }),
    );

    if (freshCards.length > 0) {
      // Preserve saved/historical items + merge newly fetched items
      const mergedMap = new Map<string, BriefingCard>();
      for (const oldCard of this.cards) {
        if (oldCard.saved) mergedMap.set(oldCard.id, oldCard);
      }
      for (const card of freshCards) {
        mergedMap.set(card.id, card);
      }
      this.cards = Array.from(mergedMap.values())
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
        .slice(0, 60);
      this.lastRefreshedAt = new Date().toISOString();
      await this.save();
    }

    return {
      cards: this.list(),
      lastRefreshedAt: this.lastRefreshedAt,
      errors,
    };
  }

  async toggleSave(id: string): Promise<BriefingCard | null> {
    const idx = this.cards.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    this.cards[idx] = { ...this.cards[idx], saved: !this.cards[idx].saved };
    await this.save();
    return this.cards[idx];
  }

  async dismiss(id: string): Promise<boolean> {
    const idx = this.cards.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    this.cards[idx] = { ...this.cards[idx], dismissed: true };
    await this.save();
    return true;
  }

  private async save(): Promise<void> {
    await atomicWriteText(
      this.filePath,
      JSON.stringify(
        {
          schemaVersion: 1,
          cards: this.cards,
          lastRefreshedAt: this.lastRefreshedAt,
        },
        null,
        2,
      ),
    );
  }
}
