import type { APIRoute } from 'astro';
import { allTwentyFourArticles, rawTopics } from '../lib/community-store.ts';
import { evaluatedCatalog } from '../lib/tier-ranking-engine.ts';
import { formatYuan } from '../lib/format-helpers.ts';

export const GET: APIRoute = () => {
  const payload = {
    providers: evaluatedCatalog.map((e) => ({
      type: 'provider',
      title: `${e.provider.name}（#${e.effectiveRank} · ${e.tierName}）`,
      url: `/reviews/${e.provider.slug}/`,
      keywords: [
        e.provider.name,
        e.provider.slug,
        e.provider.line_type_raw,
        e.provider.protocols_raw,
        e.provider.promo_code,
        e.tierName,
      ]
        .filter(Boolean)
        .join(' '),
      summary: `${e.lineLabel} · 月付门槛 ${formatYuan(e.entryMonthlyPrice)} · ${e.provider.plans_summary}`,
    })),
    topics: rawTopics.map((t) => ({
      type: 'topic',
      title: t.title,
      url: `/recommend/${t.slug}/`,
      keywords: t.target_keywords.join(' '),
      summary: t.summary,
    })),
    articles: allTwentyFourArticles.map((art) => ({
      type: 'article',
      title: art.doc.title,
      url: art.route,
      keywords: `${art.group} ${art.doc.target_keywords.join(' ')}`,
      summary: art.doc.summary,
    })),
  };

  return new Response(JSON.stringify(payload), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
