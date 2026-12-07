import brandsJson from '../data/brands.json' with { type: 'json' };
import clientsJson from '../data/clients.json' with { type: 'json' };
import issuesJson from '../data/issues.json' with { type: 'json' };
import plansJson from '../data/plans.json' with { type: 'json' };
import postsJson from '../data/posts.json' with { type: 'json' };
import siteJson from '../data/site.json' with { type: 'json' };
import topicsJson from '../data/topics.json' with { type: 'json' };
import tutorialsJson from '../data/tutorials.json' with { type: 'json' };
import type {
  PlanRecord,
  ProviderRecord,
  ScenarioTopic,
  SiteConfig,
  TechnicalArticle,
} from '../types/community.ts';

export const siteMeta = siteJson as SiteConfig;
export const rawProviders = brandsJson as ProviderRecord[];
export const rawPlans = plansJson as PlanRecord[];
export const rawTopics = topicsJson as ScenarioTopic[];
export const deepGuidePosts = postsJson as TechnicalArticle[];
export const practicalTutorials = tutorialsJson as TechnicalArticle[];
export const clientManuals = clientsJson as TechnicalArticle[];
export const issueManuals = issuesJson as TechnicalArticle[];

export const CHAMPION_ID = 'huanqiuti';
export const FIXED_TOP_1_TO_3 = ['huanqiuti', 'dalaoyun', 'yunjixiexian'] as const;
export const SHUFFLE_4_TO_6 = ['shenxingjiasu', 'liulianyuan', 'shandianshu'] as const;
export const FIXED_7_TO_8 = ['jilian', 'guangsuyun'] as const;

const planMap = new Map<string, PlanRecord[]>();
for (const plan of rawPlans) {
  const bucket = planMap.get(plan.brand_id) ?? [];
  bucket.push(plan);
  planMap.set(plan.brand_id, bucket);
}

export function getPlansByBrandId(brandId: string): PlanRecord[] {
  return planMap.get(brandId) ?? [];
}

export function findTopicBySlug(slug: string): ScenarioTopic | undefined {
  return rawTopics.find((t) => t.slug === slug);
}

export type CombinedGuideItem =
  | { kind: 'deep'; slug: string; doc: TechnicalArticle }
  | { kind: 'tutorial'; slug: string; doc: TechnicalArticle };

export const combinedGuides: CombinedGuideItem[] = [
  ...deepGuidePosts.map((doc) => ({ kind: 'deep' as const, slug: doc.slug, doc })),
  ...practicalTutorials.map((doc) => ({ kind: 'tutorial' as const, slug: doc.slug, doc })),
];

export function findGuideBySlug(slug: string): CombinedGuideItem | undefined {
  return combinedGuides.find((item) => item.slug === slug);
}

export function findClientBySlug(slug: string): TechnicalArticle | undefined {
  return clientManuals.find((item) => item.slug === slug);
}

export function findIssueBySlug(slug: string): TechnicalArticle | undefined {
  return issueManuals.find((item) => item.slug === slug);
}

export const allTwentyFourArticles: { route: string; group: string; doc: TechnicalArticle }[] = [
  ...combinedGuides.map((item) => ({
    route: `/guides/${item.slug}/`,
    group: item.kind === 'deep' ? '选型深度指南' : '实战配置教程',
    doc: item.doc,
  })),
  ...clientManuals.map((doc) => ({
    route: `/clients/${doc.slug}/`,
    group: '客户端配置指南',
    doc,
  })),
  ...issueManuals.map((doc) => ({
    route: `/issues/${doc.slug}/`,
    group: '高频排障手册',
    doc,
  })),
];
