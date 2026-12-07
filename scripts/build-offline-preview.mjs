import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const OUTPUT_FILE = path.join(ROOT_DIR, 'local-preview.html');

function walkDir(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) {
      out.push(...walkDir(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

function decodeHtmlText(raw) {
  return raw
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .trim();
}

function escapeJsonScript(obj) {
  return JSON.stringify(obj)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

function toRouteFromDistHtml(filePath) {
  const rel = path.relative(DIST_DIR, filePath).replaceAll('\\', '/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) {
    return '/' + rel.slice(0, -'index.html'.length);
  }
  return '/' + rel;
}

function main() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    console.log('[local-preview] 未检测到 dist/index.html，先执行 npm run build...');
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const res = spawnSync(npmBin, ['run', 'build'], { cwd: ROOT_DIR, stdio: 'inherit' });
    if (res.status !== 0 || !fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
      console.error('[local-preview] 构建失败，无法生成本地预览文件。');
      process.exit(res.status ?? 1);
    }
  }

  const distFiles = walkDir(DIST_DIR);

  const cssParts = [];
  for (const file of distFiles) {
    if (file.endsWith('.css')) {
      cssParts.push(fs.readFileSync(file, 'utf8').replace(/<\/style/gi, '<\\/style'));
    }
  }
  const bundledCss = cssParts.join('\n');

  const pages = {};
  for (const file of distFiles) {
    if (!file.endsWith('.html')) continue;
    const html = fs.readFileSync(file, 'utf8');
    const route = toRouteFromDistHtml(file);
    const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(html);
    const bodyMatch = /<body\b([^>]*)>([\s\S]*)<\/body>/i.exec(html);
    const classMatch = /class="([^"]*)"/i.exec(bodyMatch?.[1] || '');

    pages[route] = {
      title: titleMatch ? decodeHtmlText(titleMatch[1]) : '2027梯子社区',
      body: bodyMatch ? bodyMatch[2] : html,
      bodyClass: classMatch
        ? classMatch[1]
        : 'flex min-h-screen flex-col bg-[#FFFFFF] text-[#141923]',
    };
  }

  const searchJsonPath = path.join(DIST_DIR, 'search-index.json');
  const searchIndex = fs.existsSync(searchJsonPath)
    ? JSON.parse(fs.readFileSync(searchJsonPath, 'utf8'))
    : {};

  const rawFiles = {};
  for (const fname of ['sitemap.xml', 'feed.xml', 'robots.txt']) {
    const p = path.join(DIST_DIR, fname);
    if (fs.existsSync(p)) {
      rawFiles['/' + fname] = fs.readFileSync(p, 'utf8');
    }
  }

  const pageCount = Object.keys(pages).length;
  const homePage = pages['/'] || {
    title: '2027梯子社区',
    body: '',
    bodyClass: 'flex min-h-screen flex-col bg-[#FFFFFF] text-[#141923]',
  };

  const outHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${homePage.title}</title>
  <style>${bundledCss}</style>
  <style>
    #sq-offline-badge {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 9999;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      border-radius: 10px;
      background: #151922;
      color: #F1F4F9;
      border: 1px solid #2B4593;
      padding: 8px 14px;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.25);
    }
    #sq-offline-badge a,
    #sq-offline-badge button {
      color: #7EE8D8;
      background: transparent;
      border: 0;
      padding: 0;
      cursor: pointer;
      font-weight: 700;
      text-decoration: none;
      white-space: nowrap;
    }
    #sq-offline-badge a:hover,
    #sq-offline-badge button:hover {
      text-decoration: underline;
    }
  </style>
</head>
<body class="${homePage.bodyClass}">
  <div id="sq-offline-root" class="flex min-h-screen flex-col"></div>

  <div id="sq-offline-badge" role="status" aria-label="本地单文件离线预览提示">
    <span>2027梯子社区 · 单文件离线预览 (${pageCount} 页)</span>
    <a href="/">首页</a>
    <a href="/ranking/">机场排行</a>
    <a href="/tier-list/">三梯队</a>
    <button type="button" id="sq-offline-close" aria-label="关闭提示">×</button>
  </div>

  <script>
    (function () {
      const PAGES = ${escapeJsonScript(pages)};
      const SEARCH_INDEX = ${escapeJsonScript(searchIndex)};
      const RAW_FILES = ${escapeJsonScript(rawFiles)};

      const rootEl = document.getElementById('sq-offline-root');
      const badgeEl = document.getElementById('sq-offline-badge');
      const closeBtn = document.getElementById('sq-offline-close');

      if (closeBtn && badgeEl) {
        closeBtn.addEventListener('click', function () {
          badgeEl.style.display = 'none';
        });
      }

      const nativeFetch = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
      window.fetch = function (input, init) {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (url === '/search-index.json' || url.endsWith('/search-index.json')) {
          return Promise.resolve(
            new Response(JSON.stringify(SEARCH_INDEX), {
              status: 200,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            })
          );
        }
        if (nativeFetch) return nativeFetch(input, init);
        return Promise.reject(new Error('Offline preview'));
      };

      function normalizeRoute(rawPath) {
        let p = (rawPath || '/').split('?')[0].split('#')[0];
        if (!p.startsWith('/')) p = '/' + p;
        const last = p.split('/').pop() || '';
        if (p !== '/' && !p.endsWith('/') && !last.includes('.')) {
          p += '/';
        }
        return p;
      }

      function parseTargetUrl(target) {
        let str = target || '/';
        let hash = '';
        const hashIdx = str.indexOf('#');
        if (hashIdx >= 0) {
          hash = str.slice(hashIdx);
          str = str.slice(0, hashIdx);
        }
        let search = '';
        const qIdx = str.indexOf('?');
        if (qIdx >= 0) {
          search = str.slice(qIdx);
          str = str.slice(0, qIdx);
        }
        return {
          path: normalizeRoute(str),
          search,
          hash,
        };
      }

      function escapeHtmlText(text) {
        return text
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;');
      }

      function runPageInlineScripts(container) {
        const scripts = Array.from(container.querySelectorAll('script'));
        for (const oldScript of scripts) {
          const type = (oldScript.getAttribute('type') || '').toLowerCase();
          if (type === 'application/ld+json') continue;
          const code = (oldScript.textContent || '').replaceAll(
            'window.location.search',
            '(window.__SQ_OFFLINE_SEARCH__ || "")'
          );
          const fresh = document.createElement('script');
          fresh.textContent = '(function(){\\n' + code + '\\n})();';
          oldScript.replaceWith(fresh);
        }
      }

      let ignoreHashChange = false;

      function showRawTextPage(filePath) {
        const home = PAGES['/'];
        document.title = filePath + ' — 2027梯子社区本地预览';
        rootEl.innerHTML = home.body;
        const mainEl = rootEl.querySelector('main');
        if (mainEl) {
          mainEl.innerHTML =
            '<div class="rounded-2xl border border-[#DCE1EA] bg-[#F4F5F7] p-6 space-y-4">' +
              '<div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE1EA] pb-3">' +
                '<h1 class="text-lg font-extrabold text-[#141923]">静态文件本地预览：' + escapeHtmlText(filePath) + '</h1>' +
                '<a href="/" class="rounded-lg bg-[#2B4593] px-3 py-1.5 text-xs font-extrabold text-white whitespace-nowrap hover:bg-[#1E326E]">返回首页</a>' +
              '</div>' +
              '<pre class="overflow-x-auto rounded-xl border border-[#DCE1EA] bg-white p-4 font-mono text-xs leading-relaxed text-[#3B4454]">' +
                escapeHtmlText(RAW_FILES[filePath]) +
              '</pre>' +
            '</div>';
        }
        window.scrollTo(0, 0);
      }

      function goToRoute(target, pushHash) {
        const parsed = parseTargetUrl(target);
        const routeWithQuery = parsed.path + parsed.search;

        if (pushHash) {
          const nextHash = '#' + routeWithQuery;
          if (window.location.hash !== nextHash) {
            ignoreHashChange = true;
            window.location.hash = nextHash;
            setTimeout(function () {
              ignoreHashChange = false;
            }, 0);
          }
        }

        if (Object.prototype.hasOwnProperty.call(RAW_FILES, parsed.path)) {
          showRawTextPage(parsed.path);
          return;
        }

        const page = PAGES[parsed.path] || PAGES['/'];
        document.title = page.title;
        document.body.className = page.bodyClass;
        window.__SQ_OFFLINE_SEARCH__ = parsed.search;

        rootEl.innerHTML = page.body;
        runPageInlineScripts(rootEl);

        if (parsed.hash && parsed.hash.length > 1) {
          const targetId = decodeURIComponent(parsed.hash.slice(1));
          const el = document.getElementById(targetId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
            return;
          }
        }
        window.scrollTo(0, 0);
      }

      document.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
          return;
        }
        const anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!anchor) return;
        if (anchor.hasAttribute('download')) return;
        const targetAttr = anchor.getAttribute('target');
        if (targetAttr && targetAttr !== '_self') return;

        const href = anchor.getAttribute('href') || '';
        if (!href) return;

        if (href.startsWith('#')) {
          if (href.startsWith('#/')) {
            e.preventDefault();
            goToRoute(href.slice(1), true);
            return;
          }
          e.preventDefault();
          const id = decodeURIComponent(href.slice(1));
          const targetEl = id ? document.getElementById(id) : null;
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: 'smooth' });
          }
          return;
        }

        if (/^(?:https?:|mailto:|tel:|javascript:)/i.test(href)) {
          return;
        }

        if (href.startsWith('/')) {
          e.preventDefault();
          goToRoute(href, true);
        }
      });

      document.addEventListener('submit', function (e) {
        const form = e.target;
        if (!form || form.tagName !== 'FORM') return;
        const action = form.getAttribute('action') || '';
        if (!action.startsWith('/')) return;
        e.preventDefault();
        const fd = new FormData(form);
        const params = new URLSearchParams();
        for (const [k, v] of fd.entries()) {
          params.append(k, String(v));
        }
        const qs = params.toString();
        goToRoute(action + (qs ? '?' + qs : ''), true);
      });

      window.addEventListener('hashchange', function () {
        if (ignoreHashChange) return;
        const h = window.location.hash || '';
        if (h.startsWith('#/')) {
          goToRoute(h.slice(1), false);
        } else if (!h || h === '#') {
          goToRoute('/', false);
        }
      });

      const initialHash = window.location.hash || '';
      if (initialHash.startsWith('#/')) {
        goToRoute(initialHash.slice(1), false);
      } else {
        goToRoute('/', false);
      }
    })();
  </script>
</body>
</html>
`;

  fs.writeFileSync(OUTPUT_FILE, outHtml, 'utf8');
  const sizeKb = (Buffer.byteLength(outHtml, 'utf8') / 1024).toFixed(1);
  console.log(`[local-preview] 已生成单文件离线预览: ${OUTPUT_FILE} (内置 ${pageCount} 页, ${sizeKb} KB)`);
}

main();
