import { getProject } from '../domain/workflow.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Code-first design / staging preview generated from the brief (stub for real builds). */
export function renderPreview(projectId, kind, direction = 'A') {
  const p = getProject(projectId);
  const [bg, accent, ink] = (p.artifacts.directions || []).find((d) => d.key === direction)?.colors || ['#e0f2fe', '#0284c7', '#0f172a'];
  const pages = p.brief.type === 'landing' ? ['Home'] : ['Home', 'About', 'Services', 'Contact', ...Array.from({ length: Math.max(0, (p.brief.pages || 4) - 4) }, (_, i) => `Page ${i + 5}`)];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)} — ${kind}</title><style>body{margin:0;font-family:system-ui;color:${ink};background:#fff}header{display:flex;gap:16px;padding:16px 32px;border-bottom:1px solid #eee}
.hero{background:${bg};padding:72px 32px}.btn{background:${accent};color:#fff;padding:12px 20px;border-radius:10px;display:inline-block}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px;padding:32px}.card{border:1px solid #eee;border-radius:14px;padding:20px}
.tag{position:fixed;right:12px;bottom:12px;background:${ink};color:#fff;padding:6px 10px;border-radius:8px;font-size:12px}</style></head>
<body><header><b>${esc(p.title)}</b>${pages.map((x) => `<span>${esc(x)}</span>`).join('')}</header>
<section class="hero"><h1>${esc(p.brief.goals || 'Your new website')}</h1><p>Direction ${esc(direction)}</p><span class="btn">Get in touch</span></section>
<section class="grid">${pages.map((x) => `<div class="card"><h3>${esc(x)}</h3><p>Section layout</p></div>`).join('')}</section>
<div class="tag">${esc(kind.toUpperCase())} preview</div></body></html>`;
}
