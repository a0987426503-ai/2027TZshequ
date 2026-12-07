import type { APIRoute } from 'astro';
import { buildSitemapXml } from '../lib/xml-syndication.ts';

export const GET: APIRoute = () => {
  return new Response(buildSitemapXml(), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
