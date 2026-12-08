import siteData from '../data/site.json' with { type: 'json' };

const SUBDOMAIN_PREFIX_RE = /^(?:www|blog|go|m|cdn)\./i;

/**
 * 统一规范为主域名（严禁生成子域名或末尾斜杠）。
 */
export function normalizeApexOrigin(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    const cleanHost = parsed.host.replace(SUBDOMAIN_PREFIX_RE, '');
    return `https://${cleanHost}`.replace(/\/$/, '');
  } catch {
    return undefined;
  }
}

export function getPrimaryOrigin(): string {
  const fromEnv =
    normalizeApexOrigin(typeof process !== 'undefined' ? process.env?.SITE_URL : undefined) ??
    normalizeApexOrigin(typeof process !== 'undefined' ? process.env?.SITE_DOMAIN : undefined);
  const fromSite = normalizeApexOrigin(siteData.base_url) ?? normalizeApexOrigin(siteData.domain);
  return fromEnv ?? fromSite ?? 'https://2027tizishequ.mom';
}

export function getPrimaryHost(): string {
  return new URL(getPrimaryOrigin()).host;
}

export function buildCanonicalUrl(routePath: string): string {
  const cleanOrigin = getPrimaryOrigin().replace(/\/$/, '');
  const normalized = routePath.startsWith('/') ? routePath : `/${routePath}`;
  return `${cleanOrigin}${normalized}`;
}
