// Paso de Bravo del build: corre DESPUÉS de `vite build` (npm run build) y trabaja sobre dist/.
//
//   1. pide a Bravo el SEO del sitio (/v1/public/site-seo) y los artículos publicados (/v1/public/articles);
//   2. aplica el SEO al <head> de la portada (si el cliente no cargó nada, queda lo escrito a mano);
//   3. escribe el listado dist/blog/index.html y una página real por artículo en dist/blog/<slug>/index.html, con su propio SEO;
//   4. reemplaza las tarjetas del blog de la portada, y genera sitemap.xml y robots.txt.
//
// Los artículos viven SOLO en Bravo. Si Bravo no responde al pedirlos, el build FALLA: un deploy que se publicara sin
// blog pisaría el sitio bueno con uno peor, y fallar deja el anterior en pie. (BRAVO_OFFLINE=1 lo permite, para trabajar
// sin red: el blog sale vacío.) El SEO sí degrada: sin él el sitio queda con lo escrito a mano en index.html.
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
  paginaDeListado,
  activarVerTodo,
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

// Tres intentos: un timeout suelto de la red no tiene que tumbar un deploy.
async function pedir(ruta) {
  let ultimo;
  for (let intento = 1; intento <= 3; intento++) {
    try {
      const res = await fetch(`${API}${ruta}`, { signal: AbortSignal.timeout(10_000), headers: { accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      ultimo = err;
      if (intento < 3) await new Promise((r) => setTimeout(r, 2000 * intento));
    }
  }
  aviso(`No se pudo leer ${ruta}: ${ultimo.message}`);
  return null;
}

if (!existsSync(`${DIST}/index.html`)) {
  console.error("No hay dist/index.html: corre `vite build` antes.");
  process.exit(1);
}
// content/seed.json: sólo el SEO de respaldo, sin artículos.
const seed = JSON.parse(readFileSync("content/seed.json", "utf8"));

// --- Datos ---------------------------------------------------------------------------------------------
const t = encodeURIComponent(TENANT);
const seoVivo = await pedir(`/v1/public/site-seo?tenant=${t}`);
const articulosVivos = await pedir(`/v1/public/articles?tenant=${t}&status=published`);

const seo = normalizarSeo(seoVivo ?? seed.seo);
if (!Array.isArray(articulosVivos) && process.env.BRAVO_OFFLINE !== "1") {
  console.error("Bravo no respondió con los artículos: se cancela el build para no publicar un sitio sin blog. (BRAVO_OFFLINE=1 para trabajar sin red.)");
  process.exit(1);
}
let articulos = Array.isArray(articulosVivos) ? articulosVivos : [];
const origen = Array.isArray(articulosVivos) ? "Bravo" : "sin red (BRAVO_OFFLINE)";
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
portada = activarVerTodo(portada);
writeFileSync(`${DIST}/index.html`, portada);

// --- Páginas sueltas: la misma medición (GA4/GTM/Pixel con Consent Mode) y datos del sitio, con su propio título y SEO ---------
for (const pagina of [`${DIST}/campañas-2027/index.html`]) {
  if (existsSync(pagina)) writeFileSync(pagina, aplicarSeoDelSitio(readFileSync(pagina, "utf8"), seo, { base }));
}

// --- Artículos -----------------------------------------------------------------------------------------
mkdirSync(`${DIST}/blog`, { recursive: true });
writeFileSync(`${DIST}/blog/index.html`, paginaDeListado(plantilla, articulos, { base, siteName }));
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
