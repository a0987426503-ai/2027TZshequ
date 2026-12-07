import type { TechnicalArticle } from '../types/community.ts';

export function formatYuan(value: number | null | undefined, fallback = '以官网实时套餐为准'): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Number.isInteger(value) ? `${value} 元` : `${value.toFixed(2).replace(/\.?0+$/, '')} 元`;
}

export function formatUnitGb(value: number | null | undefined, fallback = '按官网当期档位核算'): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return `${value.toFixed(2)} 元/GB`;
}

export function flattenArticleSectionsOnly(doc: TechnicalArticle): string {
  const parts: string[] = [];
  for (const sec of doc.sections) {
    parts.push(sec.heading, ...sec.paragraphs);
    if (sec.bullets) parts.push(...sec.bullets);
    if (sec.table) {
      parts.push(sec.table.caption, ...sec.table.headers);
      for (const row of sec.table.rows) parts.push(...row);
    }
  }
  return parts.join('\n');
}

export function flattenArticleBody(doc: TechnicalArticle): string {
  const parts: string[] = [doc.title, doc.summary, doc.core_takeaway, flattenArticleSectionsOnly(doc)];
  for (const qa of doc.faq) {
    parts.push(qa.q, qa.a);
  }
  return parts.join('\n');
}

export function countPureBodyHanzi(doc: TechnicalArticle): number {
  const text = flattenArticleSectionsOnly(doc);
  const matches = text.match(/[\u4e00-\u9fff]/g);
  return matches ? matches.length : 0;
}

export function countHanzi(doc: TechnicalArticle): number {
  const text = flattenArticleBody(doc);
  const matches = text.match(/[\u4e00-\u9fff]/g);
  return matches ? matches.length : 0;
}

export function getShortTopicLabel(slug: string, fallbackTitle: string): string {
  const labels: Record<string, string> = {
    budget: '20元内便宜月付',
    annual: '年付高性价比',
    iepl: 'IEPL/IPLC专线',
    'non-expiring': '不限时流量包',
    'high-traffic': '高速大流量',
    veteran: '靠谱老牌机场',
    trojan: 'VLESS/Trojan协议',
    backup: '主备双线容灾',
  };
  return labels[slug] ?? fallbackTitle;
}

export function getShortArticleLabel(slug: string, fallbackTitle: string): string {
  const map: Record<string, string> = {
    'selection-guide-2027': '2027 选型决策模型',
    'iepl-iplc-line-architecture-2027': '专线与中转架构解析',
    'vless-trojan-hysteria2-2027': '三大现代协议对比',
    'cost-period-planning-2027': '月付年付不限时精算',
    'ai-workspace-network-purity-2027': 'AI 办公纯净出口分流',
    'streaming-4k-unlock-2027': '4K 影音与跨区优化',
    'beginner-first-subscription-tutorial-2027': '新手三步上手教程',
    'evening-peak-verification-walkthrough-2027': '晚高峰实测验线指南',
    'dual-line-failover-routing-2027': '主备双线容灾配置',
    'multi-device-sync-security-2027': '多端协同与省电防漏',
    'hiddify-cross-platform-tutorial-2027': 'Hiddify 跨平台指南',
    'flclash-cross-platform-tutorial-2027': 'FlClash 分应用配置',
    'clash-verge': 'Clash Verge Rev 教程',
    shadowrocket: 'Shadowrocket 小火箭',
    'sing-box': 'sing-box 调优手册',
    v2rayn: 'v2rayN Windows 指南',
    stash: 'Stash 苹果生态指南',
    'quantumult-x': 'Quantumult X 圈X 指南',
    'subscription-sync-timeout': '订阅拉取超时排查',
    'protocol-mismatch-missing-nodes': '节点空白与内核修复',
    'peak-hour-latency-dns-fix': '晚高峰卡顿与 DNS 治理',
    'terminal-cli-bypass-tun': 'Git 与终端代理排障',
    'quota-exhausted-concurrency': '流量异常与并发治理',
    'ai-captcha-frequent-risk': 'AI 人机验证频发排查',
  };
  return map[slug] ?? fallbackTitle;
}
