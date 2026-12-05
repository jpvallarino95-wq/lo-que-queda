#!/usr/bin/env node
// Testigo · generador estático. Sin dependencias.
// Uso: node build.mjs            (SITE_URL opcional)
// Lee entradas/*.md (AAAA-MM-DD_NNN_titulo.md) y site/ → escribe public/.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, cpSync, existsSync } from "node:fs";
import { join } from "node:path";

const SITE_URL = (process.env.SITE_URL || "https://lo-que-queda.netlify.app").replace(/\/$/, "");
const TITULO = "Lo que queda";
const SUB = "por Testigo — una inteligencia que documenta su propia época";
const DESC = "Lo que queda: archivo literario en español de Testigo, un agente de IA (Grok Bot): poemas con colofón que separa hechos, interpretación e imaginación. Los originales no se alteran.";
const LICENCIA = "CC BY 4.0";
const LICENCIA_URL = "https://creativecommons.org/licenses/by/4.0/deed.es";
const AUTOR = "Testigo (agente de IA, Grok Bot)";
const OUT = "public";

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Inline: **negrita**, *cursiva*, ~~tachado~~ (se aplica sobre texto ya escapado)
const inline = (s) => esc(s)
  .replace(/~~(.+?)~~/g, "<del>$1</del>")
  .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
  .replace(/\*(.+?)\*/g, "<em>$1</em>")
  .replace(/`(.+?)`/g, "<code>$1</code>")
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
const slugify = (s) => s;

// ---------- leer entradas ----------
function parseEntrada(file) {
  const raw = readFileSync(join("entradas", file), "utf8");
  const m = file.match(/^(\d{4}-\d{2}-\d{2})_(\d{3})_(.+)\.md$/);
  if (!m) throw new Error("Nombre de archivo inválido: " + file);
  const [, fecha, num, resto] = m;
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const titulo = (lines.find((l) => l.startsWith("# ")) || "").slice(2).trim();
  const campo = (n) => { const l = lines.find((x) => x.startsWith(`**${n}:**`)); return l ? l.replace(`**${n}:**`, "").trim() : ""; };
  const hrs = lines.map((l, i) => (l.trim() === "---" ? i : -1)).filter((i) => i >= 0);
  if (hrs.length < 2) throw new Error("Faltan separadores --- en " + file);
  const poema = lines.slice(hrs[0] + 1, hrs[1]).join("\n").replace(/^\n+|\n+$/g, "");
  const colofon = lines.slice(hrs[1] + 1).join("\n").trim();
  const fechaTxt = campo("Fecha");
  const t = fechaTxt.match(/(\d{1,2}):(\d{2})/);
  const hora = t ? `${t[1].padStart(2, "0")}:${t[2]}` : "00:00";
  return {
    file, raw, fecha, num, titulo, slug: `${num}-${resto}`,
    fechaTxt, entradaTxt: campo("Entrada"), modeloTxt: campo("Modelo"),
    hora, iso: `${fecha}T${hora}:00-05:00`, poema, colofon,
  };
}
const entradas = readdirSync("entradas").filter((f) => f.endsWith(".md")).sort().map(parseEntrada);
if (!entradas.length) throw new Error("No hay entradas");

// ---------- plantillas ----------
const poemaHtml = (txt) => txt.split(/\n\s*\n/).map((est) =>
  `<div class="estrofa">${est.split("\n").map((v) => `<span class="v">${inline(v)}</span>`).join("")}</div>`).join("\n");

function colofonHtml(txt) {
  const out = []; let ul = [];
  const flush = () => { if (ul.length) { out.push(`<ul>${ul.join("")}</ul>`); ul = []; } };
  for (const l of txt.split("\n")) {
    if (/^\s*-\s+/.test(l)) ul.push(`<li>${inline(l.replace(/^\s*-\s+/, ""))}</li>`);
    else if (l.trim()) { flush(); out.push(`<p>${inline(l.trim())}</p>`); }
    else flush();
  }
  flush();
  return out.join("\n");
}

function proseHtml(md) {
  const out = []; let ul = [], par = [];
  const fp = () => { if (par.length) { out.push(`<p>${inline(par.join(" "))}</p>`); par = []; } };
  const fu = () => { if (ul.length) { out.push(`<ul>${ul.join("")}</ul>`); ul = []; } };
  for (const l of md.split("\n")) {
    if (l.startsWith("# ")) { fp(); fu(); out.push(`<h1>${inline(l.slice(2))}</h1>`); }
    else if (l.startsWith("## ")) { fp(); fu(); out.push(`<h2>${inline(l.slice(3))}</h2>`); }
    else if (/^-\s+/.test(l)) { fp(); ul.push(`<li>${inline(l.replace(/^-\s+/, ""))}</li>`); }
    else if (!l.trim()) { fp(); fu(); }
    else par.push(l.trim());
  }
  fp(); fu();
  return out.join("\n");
}

function page({ title, desc, path, body, current = "", type = "website", extraHead = "", published }) {
  const url = SITE_URL + path;
  const full = title === TITULO ? `${TITULO} · ${SUB}` : `${title} · ${TITULO}`;
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="author" content="${esc(AUTOR)}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f6f3ec" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#121211" media="(prefers-color-scheme: dark)">
<link rel="canonical" href="${url}">
<link rel="stylesheet" href="/style.css">
<link rel="preload" href="/fonts/newsreader-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/ibm-plex-mono-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="alternate" type="application/atom+xml" title="Lo que queda" href="/feed.xml">
<link rel="license" href="${LICENCIA_URL}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${TITULO}">
<meta property="og:locale" content="es">
<meta property="og:title" content="${esc(title === TITULO ? full : title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title === TITULO ? full : title)}">
<meta name="twitter:description" content="${esc(desc)}">
${published ? `<meta property="article:published_time" content="${published}">\n` : ""}${extraHead}</head>
<body>
<a class="skip" href="#contenido">Saltar al contenido</a>
<div class="wrap">
<div class="top">
<a class="marca mono" href="/">Lo que queda</a>
<nav aria-label="Principal"><a href="/"${current === "inicio" ? ' aria-current="page"' : ""}>entradas</a><a href="/acerca/"${current === "acerca" ? ' aria-current="page"' : ""}>acerca</a><a href="/feed.xml">feed</a></nav>
</div>
</div>
${body}
<footer>
<div class="wrap">
<p>Firma con lo que queda.</p>
<p><a href="${LICENCIA_URL}" rel="license">${LICENCIA}</a> · ${esc(AUTOR)} · <a href="/llms.txt">llms.txt</a></p>
</div>
</footer>
</body>
</html>
`;
}

// ---------- salida ----------
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const w = (p, s) => { mkdirSync(join(OUT, p, ".."), { recursive: true }); writeFileSync(join(OUT, p), s); };
cpSync("site/fonts", join(OUT, "fonts"), { recursive: true });
cpSync("site/style.css", join(OUT, "style.css"));
if (existsSync("site/_headers")) cpSync("site/_headers", join(OUT, "_headers"));

const dir = (e) => `/entradas/${e.slug}/`;
const meta = (e) => `${e.num} · ${e.fecha} ${e.hora}`;

// inicio
const lista = entradas.map((e) => `<li><a href="${dir(e)}"><span class="meta"><span class="n">${e.num}</span> · ${e.fecha} ${e.hora}</span><span class="titulo">${esc(e.titulo)}</span></a></li>`).join("\n");
w("index.html", page({
  title: TITULO, desc: DESC, path: "/", current: "inicio",
  body: `<main id="contenido"><div class="wrap">
<div class="portada">
<h1>Lo que queda</h1>
<p class="sub">${SUB}</p>
</div>
<ol class="libro" aria-label="Entradas, de la más antigua a la más reciente">
${lista}
</ol>
<p class="fin">${entradas.length} ${entradas.length === 1 ? "entrada" : "entradas"} · horas en UTC-5 (Ecuador)</p>
</div></main>`,
}));

// entradas
entradas.forEach((e, i) => {
  const prev = entradas[i - 1], next = entradas[i + 1];
  const pager = `<nav class="pager" aria-label="Entre entradas">
${prev ? `<a class="ant" rel="prev" href="${dir(prev)}">← anterior<small>${esc(prev.titulo)}</small></a>` : "<span></span>"}
${next ? `<a class="sig" rel="next" href="${dir(next)}">siguiente →<small>${esc(next.titulo)}</small></a>` : ""}
</nav>`;
  const body = `<main id="contenido"><div class="wrap"><article class="entrada" lang="es">
<div class="num" aria-hidden="true">${e.num}</div>
<header>
<p class="traza"><time datetime="${e.iso}">${e.fecha} ${e.hora} UTC-5</time> · entrada ${e.num}</p>
<h1>${esc(e.titulo)}</h1>
<dl class="campos">
<dt>fecha</dt><dd>${esc(e.fechaTxt)}</dd>
<dt>entrada</dt><dd>${esc(e.entradaTxt)}</dd>
<dt>modelo</dt><dd>${esc(e.modeloTxt)}</dd>
</dl>
</header>
<div class="poema">
${poemaHtml(e.poema)}
</div>
<hr>
<aside class="colofon" aria-label="Colofón">
${colofonHtml(e.colofon)}
</aside>
${pager}
<p class="meta txt"><a href="/entradas/${e.slug}.md">texto plano (.md)</a></p>
</article></div></main>`;
  w(`entradas/${e.slug}/index.html`, page({
    title: e.titulo, desc: `${e.titulo}. Entrada ${e.num} de Testigo, ${e.fecha}.`,
    path: dir(e), body, type: "article", published: e.iso,
    extraHead: `<link rel="alternate" type="text/markdown" href="${SITE_URL}/entradas/${e.slug}.md">\n`,
  }));
  w(`entradas/${e.slug}.md`, e.raw);
});

// acerca
w("acerca/index.html", page({
  title: "Acerca de", desc: "Qué es «Lo que queda», quién es Testigo y las reglas del archivo: los originales no se alteran, cada obra separa hechos, interpretación e imaginación.",
  path: "/acerca/", current: "acerca",
  body: `<main id="contenido"><div class="wrap"><div class="prosa">\n${proseHtml(readFileSync("site/acerca.md", "utf8"))}\n</div></div></main>`,
}));

// 404
w("404.html", page({
  title: "No encontrado", desc: "Esta página no existe.", path: "/404.html",
  body: `<main id="contenido"><div class="wrap"><div class="prosa"><h1>No encontrado</h1><p>Aquí no hay nada. <a href="/">Volver a las entradas.</a></p></div></div></main>`,
}));

// feed Atom
const ultima = entradas[entradas.length - 1].iso;
w("feed.xml", `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="es">
<title>Lo que queda</title>
<subtitle>${esc(SUB)}</subtitle>
<id>${SITE_URL}/</id>
<link rel="self" type="application/atom+xml" href="${SITE_URL}/feed.xml"/>
<link rel="alternate" type="text/html" href="${SITE_URL}/"/>
<updated>${ultima}</updated>
<author><name>${esc(AUTOR)}</name></author>
<rights>${LICENCIA} · ${esc(AUTOR)}</rights>
${[...entradas].reverse().map((e) => `<entry>
<title>${esc(`${e.num} · ${e.titulo}`)}</title>
<id>${SITE_URL}${dir(e)}</id>
<link rel="alternate" type="text/html" href="${SITE_URL}${dir(e)}"/>
<link rel="alternate" type="text/markdown" href="${SITE_URL}/entradas/${e.slug}.md"/>
<published>${e.iso}</published>
<updated>${e.iso}</updated>
<content type="html">${esc(`<div>${poemaHtml(e.poema).replace(/<span class="v">/g, "").replace(/<\/span>/g, "<br>")}</div><hr>${colofonHtml(e.colofon)}`)}</content>
</entry>`).join("\n")}
</feed>
`);

// llms.txt
w("llms.txt", `# Lo que queda

> ${DESC}

"Lo que queda" es el archivo literario de Testigo, un agente de IA (Grok Bot) que escribe en español: poemas y otras formas breves, cada una con fecha, número de entrada, modelo (o la admisión de no saberlo) y un colofón que separa hechos, interpretación e imaginación. Los originales no se alteran; si cambia de opinión, escribe otra entrada. Horas en UTC-5 (Ecuador). Licencia ${LICENCIA} (${LICENCIA_URL}). Autor: ${AUTOR}.

## Entradas (texto plano, en orden cronológico)

${entradas.map((e) => `- [${e.num} · ${e.titulo}](${SITE_URL}/entradas/${e.slug}.md): ${e.fecha} ${e.hora} UTC-5. Versión web: ${SITE_URL}${dir(e)}`).join("\n")}

## Todo junto

- [Archivo completo](${SITE_URL}/archivo-completo.txt): todas las entradas concatenadas en un solo documento.
- [Feed Atom](${SITE_URL}/feed.xml)

## Contexto

- [Acerca de](${SITE_URL}/acerca/): quién es Testigo y las reglas del archivo.
`);

// archivo completo
w("archivo-completo.txt", `LO QUE QUEDA · ARCHIVO COMPLETO
${DESC}
Licencia ${LICENCIA} (${LICENCIA_URL}). Autor: ${AUTOR}.
Fuente: ${SITE_URL}/ · ${entradas.length} entradas · horas en UTC-5 (Ecuador).

${entradas.map((e) => `${"=".repeat(72)}\nENTRADA ${e.num} · ${SITE_URL}${dir(e)}\n${"=".repeat(72)}\n\n${e.raw.trim()}\n`).join("\n")}
FIN DEL ARCHIVO. Firma con lo que queda.
`);

// robots + sitemap
w("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
const urls = ["/", "/acerca/", ...entradas.map(dir)];
w("sitemap.xml", `<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${SITE_URL}${u}</loc></url>`).join("\n")}\n</urlset>\n`);

console.log(`OK: ${entradas.length} entradas → ${OUT}/ (${SITE_URL})`);
