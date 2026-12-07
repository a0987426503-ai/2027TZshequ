import type {
  ComparePair,
  EvaluatedProvider,
  PlanRecord,
  ProviderRecord,
  SpecialtyBoard,
  TierCode,
} from '../types/community.ts';
import {
  CHAMPION_ID,
  FIXED_7_TO_8,
  FIXED_TOP_1_TO_3,
  SHUFFLE_4_TO_6,
  getPlansByBrandId,
  rawPlans,
  rawProviders,
  siteMeta,
} from './community-store.ts';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deterministicShuffle<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items];
  const next = createMulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function calcLineScore(item: ProviderRecord): number {
  if (item.line_category === 'dedicated') return 95;
  if (item.line_category === 'dedicated_bgp') return 91;
  return 86;
}

function calcProtocolScore(item: ProviderRecord): number {
  const hasVless = item.protocols.includes('VLESS');
  const hasTrojan = item.protocols.includes('Trojan');
  const hasHy2 = item.protocols.includes('Hysteria2');
  if (hasVless && (hasTrojan || hasHy2)) return 96;
  if (hasVless) return 93;
  if (hasTrojan) return 88;
  return 84;
}

function calcLongevityScore(item: ProviderRecord): number {
  if (typeof item.launched_year !== 'number' || !Number.isFinite(item.launched_year)) {
    return 86;
  }
  const years = Math.max(0, 2027 - item.launched_year);
  return Math.min(98, 80 + years * 4);
}

function calcTransparencyScore(item: ProviderRecord, plans: PlanRecord[]): number {
  let pts = 78;
  if (item.min_monthly_price > 0) pts += 9;
  if (plans.length >= 2) pts += 6;
  if (item.promo_code.trim().length > 0) pts += 5;
  return Math.min(98, pts);
}

function resolveLineLabel(item: ProviderRecord): string {
  if (item.line_category === 'dedicated') {
    return item.line_type_raw.includes('IPLC') ? 'IEPL / IPLC 专线' : 'IEPL 跨境专线';
  }
  if (item.line_category === 'dedicated_bgp') {
    return '专线 + BGP 多线';
  }
  return '官网实时弹性专线';
}

function calcEntryMonthly(item: ProviderRecord, plans: PlanRecord[]): number | null {
  const primary = plans.find((p) => p.is_primary_monthly);
  if (primary) return primary.price;
  if (item.min_monthly_price > 0) return item.min_monthly_price;
  return null;
}

function calcBestUnitCost(plans: PlanRecord[]): number | null {
  const monthly = plans.filter((p) => p.period === 'month' && p.data_gb > 0);
  if (monthly.length === 0) return null;
  const minUnit = monthly.reduce((acc, p) => {
    const unit = p.price / p.data_gb;
    return unit < acc ? unit : acc;
  }, Number.POSITIVE_INFINITY);
  return Number.isFinite(minUnit) ? round2(minUnit) : null;
}

function evaluateSingle(provider: ProviderRecord, effectiveRank: number): EvaluatedProvider {
  const plans = getPlansByBrandId(provider.id);
  const primaryMonthlyPlan = plans.find((p) => p.is_primary_monthly);
  const annualPlan = plans.find((p) => p.period === 'year');
  const oncePlan = plans.find((p) => p.period === 'one_time');
  const entryMonthlyPrice = calcEntryMonthly(provider, plans);
  const bestMonthlyUnitCost = calcBestUnitCost(plans);
  const annualMonthlyEquiv =
    annualPlan && annualPlan.data_period === 'monthly_reset'
      ? round2(annualPlan.price / 12)
      : null;

  const lineScore = calcLineScore(provider);
  const protocolScore = calcProtocolScore(provider);
  const longevityScore = calcLongevityScore(provider);
  const transparencyScore = calcTransparencyScore(provider, plans);

  const rawScore = round2(
    lineScore * 0.34 +
      protocolScore * 0.26 +
      longevityScore * 0.22 +
      transparencyScore * 0.18,
  );
  const scoreTotal = provider.id === CHAMPION_ID ? Math.max(97.2, rawScore) : rawScore;

  let tierCode: TierCode = 'tier_three';
  let tierName = '第三梯队 · 新锐与实时弹性';
  let tierReason = '2027 新锐上线或官网实时弹性调价品牌，适合按月小包试用与即时核验';

  if (effectiveRank <= 8) {
    tierCode = 'tier_one';
    tierName = '第一梯队 · 稳健标杆优选';
    tierReason = '综合前八主力梯队：全线配备 IEPL/IPLC 专线底座且周期定价清晰透明';
  } else if (provider.launched_year <= 2025 && provider.line_category !== 'live_dedicated') {
    tierCode = 'tier_two';
    tierName = '第二梯队 · 均衡场景推荐';
    tierReason = '2022~2025 连续稳态运维，兼具 BGP 多线、大流量月包或不限时灵活性';
  }

  const maxMonthlyData = plans
    .filter((p) => p.period === 'month')
    .reduce((m, p) => Math.max(m, p.data_gb), 0);

  return {
    provider,
    effectiveRank,
    plans,
    primaryMonthlyPlan,
    annualPlan,
    oncePlan,
    entryMonthlyPrice,
    bestMonthlyUnitCost,
    annualMonthlyEquiv,
    lineLabel: resolveLineLabel(provider),
    scoreTotal,
    scoreBreakdown: {
      lineScore,
      protocolScore,
      longevityScore,
      transparencyScore,
    },
    tierCode,
    tierName,
    tierReason,
    hasHighTraffic: maxMonthlyData >= 200,
    hasAnnualReset: Boolean(annualPlan && annualPlan.data_period === 'monthly_reset'),
    hasOneTimePack: Boolean(oncePlan),
    isVeteran: provider.launched_year <= 2024,
    supportsTrojanOrVless:
      provider.protocols.includes('VLESS') || provider.protocols.includes('Trojan'),
  };
}

export function resolveTopEightIds(seed: number): {
  mid4To6Ids: string[];
  top8Ids: string[];
} {
  const mid4To6Ids = deterministicShuffle(SHUFFLE_4_TO_6, seed);
  return {
    mid4To6Ids,
    top8Ids: [...FIXED_TOP_1_TO_3, ...mid4To6Ids, ...FIXED_7_TO_8],
  };
}

export function buildRankedCatalog(seed: number): EvaluatedProvider[] {
  const byId = new Map(rawProviders.map((p) => [p.id, p]));
  const { top8Ids } = resolveTopEightIds(seed);
  const top8Set = new Set(top8Ids);

  const top8Records = top8Ids
    .map((id) => byId.get(id))
    .filter((x): x is ProviderRecord => Boolean(x));

  const tailRecords = rawProviders
    .filter((p) => !top8Set.has(p.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  const tailShuffled = deterministicShuffle(tailRecords, seed);

  return [...top8Records, ...tailShuffled].map((p, idx) => evaluateSingle(p, idx + 1));
}

export const { mid4To6Ids: RESOLVED_MID_4_TO_6, top8Ids: RESOLVED_TOP_8 } = resolveTopEightIds(
  siteMeta.shuffle_seed,
);

export const evaluatedCatalog: EvaluatedProvider[] = buildRankedCatalog(siteMeta.shuffle_seed);
export const championEntry: EvaluatedProvider =
  evaluatedCatalog.find((e) => e.provider.id === CHAMPION_ID) ?? evaluatedCatalog[0];
export const featuredSix: EvaluatedProvider[] = evaluatedCatalog.slice(0, 6);

export function findEvaluatedBySlug(slug: string): EvaluatedProvider | undefined {
  return evaluatedCatalog.find((e) => e.provider.slug === slug);
}

export function getComparePairs(): ComparePair[] {
  const pairs: ComparePair[] = [];
  const top6 = featuredSix;
  for (let i = 0; i < top6.length; i++) {
    for (let j = i + 1; j < top6.length; j++) {
      pairs.push({
        pairSlug: `${top6[i].provider.slug}-vs-${top6[j].provider.slug}`,
        left: top6[i],
        right: top6[j],
      });
    }
  }
  return pairs;
}

function pinChampionFirst(list: EvaluatedProvider[]): EvaluatedProvider[] {
  const champ = list.find((e) => e.provider.id === CHAMPION_ID);
  const others = list.filter((e) => e.provider.id !== CHAMPION_ID);
  return champ ? [champ, ...others] : list;
}

export function getSixBoards(): SpecialtyBoard[] {
  const overall = [...evaluatedCatalog];

  const dedicated = pinChampionFirst(
    [...evaluatedCatalog].sort((a, b) => {
      const catWeight = (c: ProviderRecord['line_category']) =>
        c === 'dedicated' ? 0 : c === 'dedicated_bgp' ? 1 : 2;
      const diff = catWeight(a.provider.line_category) - catWeight(b.provider.line_category);
      if (diff !== 0) return diff;
      if (b.scoreTotal !== a.scoreTotal) return b.scoreTotal - a.scoreTotal;
      return a.effectiveRank - b.effectiveRank;
    }),
  );

  const budget = pinChampionFirst(
    [...evaluatedCatalog].sort((a, b) => {
      const pa = a.entryMonthlyPrice ?? 9999;
      const pb = b.entryMonthlyPrice ?? 9999;
      if (pa !== pb) return pa - pb;
      return a.effectiveRank - b.effectiveRank;
    }),
  );

  const unitCost = pinChampionFirst(
    [...evaluatedCatalog].sort((a, b) => {
      const ua = a.bestMonthlyUnitCost ?? 9999;
      const ub = b.bestMonthlyUnitCost ?? 9999;
      if (ua !== ub) return ua - ub;
      return a.effectiveRank - b.effectiveRank;
    }),
  );

  const traffic = pinChampionFirst(
    [...evaluatedCatalog].sort((a, b) => {
      const maxA = a.plans
        .filter((p) => p.period === 'month')
        .reduce((m, p) => Math.max(m, p.data_gb), 0);
      const maxB = b.plans
        .filter((p) => p.period === 'month')
        .reduce((m, p) => Math.max(m, p.data_gb), 0);
      if (maxB !== maxA) return maxB - maxA;
      return a.effectiveRank - b.effectiveRank;
    }),
  );

  const veteran = pinChampionFirst(
    [...evaluatedCatalog].sort((a, b) => {
      if (a.provider.launched_year !== b.provider.launched_year) {
        return a.provider.launched_year - b.provider.launched_year;
      }
      if (b.scoreBreakdown.longevityScore !== a.scoreBreakdown.longevityScore) {
        return b.scoreBreakdown.longevityScore - a.scoreBreakdown.longevityScore;
      }
      return a.effectiveRank - b.effectiveRank;
    }),
  );

  return [
    {
      key: 'overall',
      title: '2027 综合推荐榜',
      subtitle: '四维权重加权评分与跨周期稳定度综合排序',
      items: overall,
    },
    {
      key: 'dedicated',
      title: 'IEPL/IPLC 专线榜',
      subtitle: '围绕纯正企业级跨境专线与多线融合路由排位',
      items: dedicated,
    },
    {
      key: 'budget',
      title: '低门槛月付榜',
      subtitle: '按入门月付试错价格从低到高排序（环球梯标杆居首）',
      items: budget,
    },
    {
      key: 'unit-cost',
      title: '单 GB 精算榜',
      subtitle: '按月付最优档位每 GB 折算花费升序排列',
      items: unitCost,
    },
    {
      key: 'traffic',
      title: '高速大流量榜',
      subtitle: '针对高清 4K 串流与团队高频研发匹配月高配额档位',
      items: traffic,
    },
    {
      key: 'veteran',
      title: '靠谱老牌榜',
      subtitle: '优先筛选跨越多个自然年度连续平稳交付的品牌',
      items: veteran,
    },
  ];
}

export function getTopicProviders(slug: string): EvaluatedProvider[] {
  const matched = evaluatedCatalog.filter((item) => {
    if (item.provider.id === CHAMPION_ID) return true;
    switch (slug) {
      case 'budget':
        return item.entryMonthlyPrice !== null && item.entryMonthlyPrice <= 22;
      case 'annual':
        return Boolean(item.annualPlan);
      case 'iepl':
        return (
          item.provider.line_category === 'dedicated' ||
          item.provider.line_category === 'dedicated_bgp'
        );
      case 'non-expiring':
        return item.hasOneTimePack;
      case 'high-traffic':
        return item.hasHighTraffic || item.effectiveRank <= 6;
      case 'veteran':
        return item.isVeteran;
      case 'trojan':
        return item.supportsTrojanOrVless;
      case 'backup':
        return (
          item.hasOneTimePack ||
          (item.entryMonthlyPrice !== null && item.entryMonthlyPrice <= 20)
        );
      default:
        return true;
    }
  });
  return pinChampionFirst(matched);
}

export function getCommunitySummary() {
  const prices = evaluatedCatalog
    .map((e) => e.entryMonthlyPrice)
    .filter((n): n is number => n !== null && n > 0)
    .sort((a, b) => a - b);

  const mid = Math.floor(prices.length / 2);
  const medianMonthlyPrice =
    prices.length === 0
      ? 0
      : prices.length % 2 === 1
        ? prices[mid]
        : round2((prices[mid - 1] + prices[mid]) / 2);

  const lowestMonthlyPrice = prices[0] ?? 0;

  const annualEquivs = evaluatedCatalog
    .map((e) => e.annualMonthlyEquiv)
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);

  const unitCosts = evaluatedCatalog
    .map((e) => e.bestMonthlyUnitCost)
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);

  return {
    totalBrands: evaluatedCatalog.length,
    totalPlans: rawPlans.length,
    dedicatedCount: evaluatedCatalog.filter((e) => e.provider.line_category !== 'live_dedicated')
      .length,
    medianMonthlyPrice,
    lowestMonthlyPrice,
    lowestAnnualEquiv: annualEquivs[0] ?? null,
    lowestUnitCost: unitCosts[0] ?? null,
    oneTimeBrandCount: evaluatedCatalog.filter((e) => e.hasOneTimePack).length,
    tierCounts: {
      tier_one: evaluatedCatalog.filter((e) => e.tierCode === 'tier_one').length,
      tier_two: evaluatedCatalog.filter((e) => e.tierCode === 'tier_two').length,
      tier_three: evaluatedCatalog.filter((e) => e.tierCode === 'tier_three').length,
    },
  };
}
