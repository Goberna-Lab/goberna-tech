// Paso de Bravo del build: corre DESPUÉS de `vite build` (npm run build) y trabaja sobre dist/.
//
//   1. pide a Bravo el SEO del sitio (/v1/public/site-seo) y los artículos publicados (/v1/public/articles);
//   2. aplica el SEO al <head> de la portada (si el cliente no cargó nada, queda lo escrito a mano);
//   3. escribe una página real por artículo en dist/blog/<slug>/index.html, con su propio SEO;
//   4. reemplaza las tarjetas del blog de la portada, y genera sitemap.xml y robots.txt.
//
// Si Bravo no responde (o no tiene artículos), usa content/seed.json y SIGUE: el sitio nunca se rompe porque
// Bravo esté caído. Eso sí, avisa fuerte (annotation de GitHub Actions) para que un deploy verde no esconda
// que se publicó el respaldo en vez del contenido vivo.
//
// Variables: BRAVO_API (default https://bravo.goberna.us) · BRAVO_TENANT (default gobernatech) · VITE_SITIO.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import {
  normalizarSeo,
  baseDelSitio,
  slugValido,
  aplicarSeoDelSitio,
  aplicarImagenPorDefecto,
  paginaDeArticulo,
  tarjetas,
  reemplazarEntreMarcas,
  sitemapXml,
  robotsTxt,
} from "./bravo-lib.mjs";

const API = (process.env.BRAVO_API || "https://bravo.goberna.us").replace(/\/+$/, "");
const TENANT = process.env.BRAVO_TENANT || "gobernatech";
const DIST = "dist";
const MAX_TARJETAS = 3;

const aviso = (msg) => console.warn(process.env.GITHUB_ACTIONS ? `::warning title=Bravo::${msg}` : `[bravo] ${msg}`);

async function pedir(ruta) {
  try {
    const res = await fetch(`${API}${ruta}`, { signal: AbortSignal.timeout(10_000), headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    aviso(`No se pudo leer ${ruta}: ${err.message}`);
    return null;
  }
}

if (!existsSync(`${DIST}/index.html`)) {
  console.error("No hay dist/index.html: corre `vite build` antes.");
  process.exit(1);
}
const seed = JSON.parse(readFileSync("content/seed.json", "utf8"));

// --- Datos ---------------------------------------------------------------------------------------------
const t = encodeURIComponent(TENANT);
const seoVivo = await pedir(`/v1/public/site-seo?tenant=${t}`);
const articulosVivos = await pedir(`/v1/public/articles?tenant=${t}&status=published`);

const seo = normalizarSeo(seoVivo ?? seed.seo);
let articulos = Array.isArray(articulosVivos) ? articulosVivos : null;
let origen = "Bravo";
if (!articulos || articulos.length === 0) {
  aviso(articulos ? "Bravo no tiene artículos publicados todavía; se usa content/seed.json." : "Se usa content/seed.json en lugar de los artículos de Bravo.");
  articulos = seed.articles;
  origen = "seed";
}
articulos = articulos.filter((a) => {
  if (slugValido(a.slug) && a.title) return true;
  aviso(`Artículo descartado por slug o título inválido: ${JSON.stringify(a.slug)}`);
  return false;
});

const base = baseDelSitio(process.env.VITE_SITIO, seo.canonical_base);
const siteName = seo.site_name || "Goberna Tech";

// --- Portada -------------------------------------------------------------------------------------------
let plantilla = readFileSync(`${DIST}/index.html`, "utf8");
plantilla = aplicarSeoDelSitio(plantilla, seo, { base });
if (seo.default_og_image_url) plantilla = aplicarImagenPorDefecto(plantilla, seo.default_og_image_url);

// Las páginas de artículo salen de la portada SIN las tarjetas nuevas: se parten de la misma plantilla.
let portada = plantilla;
if (articulos.length) portada = reemplazarEntreMarcas(portada, "posts", tarjetas(articulos.slice(0, MAX_TARJETAS)));
writeFileSync(`${DIST}/index.html`, portada);

// --- Artículos -----------------------------------------------------------------------------------------
for (const art of articulos) {
  const carpeta = `${DIST}/blog/${art.slug}`;
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(`${carpeta}/index.html`, paginaDeArticulo(plantilla, art, { base, siteName }));
}

writeFileSync(`${DIST}/sitemap.xml`, sitemapXml(base, articulos));
writeFileSync(`${DIST}/robots.txt`, robotsTxt(base));

console.log(
  `[bravo] tenant=${TENANT} · origen=${origen} · ${articulos.length} artículo(s) → dist/blog/ · base=${base}` +
    ` · pixel=${seo.meta_pixel_id ? "sí" : "no"} · ga4=${seo.ga4_id ? "sí" : "no"} · gtm=${seo.gtm_id ? "sí" : "no"}`,
);
