// Pruebas de scripts/bravo-lib.mjs. Corren con `npm test` (node --test, sin dependencias).
import test from "node:test";
import assert from "node:assert/strict";
import {
  esc,
  slugValido,
  normalizarSeo,
  baseDelSitio,
  ponerMeta,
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

const PLANTILLA = `<!doctype html>
<html lang="es">
  <head>
    <title>Goberna Tech | Inicio</title>
    <meta
      name="description"
      content="Descripción de la portada"
    />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="https://gobernatech.com/" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Goberna Tech" />
    <meta property="og:locale" content="es_PE" />
    <meta property="og:title" content="Goberna Tech | Inicio" />
    <meta property="og:description" content="Descripción de la portada" />
    <meta property="og:url" content="https://gobernatech.com/" />
    <meta property="og:image" content="https://gobernatech.com/og-imagen.jpg?v=4" />
    <meta property="og:image:secure_url" content="https://gobernatech.com/og-imagen.jpg?v=4" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Logo" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Goberna Tech | Inicio" />
    <meta name="twitter:description" content="Descripción de la portada" />
    <meta name="twitter:image" content="https://gobernatech.com/og-imagen.jpg?v=4" />
    <meta name="twitter:image:alt" content="Logo" />
    <meta name="theme-color" content="#020819" />
  </head>
  <body class="g">
    <a class="skip" href="#nosotros">Saltar</a>
    <main id="home"><a href="#blog">Blog</a>
      <!-- bravo:posts:inicio -->
      <div class="g-posts"><article class="g-post">viejo</article></div>
      <!-- bravo:posts:fin -->
    </main>
    <main id="articulo" class="g-pag g-art" hidden>
      <!-- bravo:articulo:inicio -->
      <article>viejo</article>
      <!-- bravo:articulo:fin -->
    </main>
  </body>
</html>`;

const ART = {
  slug: "ganaste-ahora-que",
  title: "Ganaste, ¿ahora qué?",
  excerpt: "Después de la victoria.",
  body_html: "<p>Hola</p><h2>Sub</h2>",
  cover_image_url: "https://gobernatech.com/img/blog-100-dias.webp",
  card_image_url: "https://gobernatech.com/img/blog-100-dias.webp",
  category: "Comunicación política",
  seo_title: null,
  seo_description: null,
  og_image_url: "https://gobernatech.com/img/blog-100-dias.webp",
  canonical_url: null,
  noindex: false,
  published_at: "2026-11-26T00:00:00.000Z",
};
const BASE = "https://gobernatech.com/";

test("esc escapa lo que rompe HTML y atributos", () => {
  assert.equal(esc(`<a href="x">'&`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
  assert.equal(esc(null), "");
});

test("slugValido rechaza todo lo que no sea un slug plano (evita escribir fuera de dist/blog)", () => {
  assert.equal(slugValido("ganaste-ahora-que"), true);
  for (const mal of ["", "../x", "a/b", "A", "a b", ".", "-a", "a".repeat(200)]) assert.equal(slugValido(mal), false, mal);
});

test("normalizarSeo deja pasar lo válido y anula lo que no cumple su forma", () => {
  const bueno = normalizarSeo({
    site_name: "Goberna Tech", locale: "es_PE", default_og_image_url: "https://x.com/og.jpg",
    org_logo_url: "https://x.com/logo.png", same_as: ["https://linkedin.com/company/x", "javascript:alert(1)"],
    meta_pixel_id: "513556103518928", ga4_id: "G-ABCD1234", gtm_id: "GTM-ABC123",
    gsc_site_verification: "abcDEF123_-xyz456", canonical_base: "https://gobernatech.com",
  });
  assert.equal(bueno.meta_pixel_id, "513556103518928");
  assert.deepEqual(bueno.same_as, ["https://linkedin.com/company/x"]);
  assert.equal(bueno.canonical_base, "https://gobernatech.com/");

  const malo = normalizarSeo({
    site_name: `Evil"><script>`, locale: "xx", meta_pixel_id: "12ab'); alert(1);//", ga4_id: "UA-1", gtm_id: "x",
    default_og_image_url: "javascript:alert(1)", gsc_site_verification: "<x>",
  });
  for (const v of Object.values({ ...malo, same_as: null })) assert.equal(v, null);
  assert.deepEqual(malo.same_as, []);
  assert.deepEqual(normalizarSeo(null).same_as, []);
});

test("baseDelSitio toma el primer candidato válido, con barra final", () => {
  assert.equal(baseDelSitio(undefined, "https://a.com/x", "https://b.com/"), "https://a.com/x/");
  assert.equal(baseDelSitio("", null, "no-es-url"), "https://gobernatech.com/");
});

test("ponerMeta reemplaza metas de una línea y de varias, escapando el valor", () => {
  const h = ponerMeta(ponerMeta(PLANTILLA, "description", `Dice "hola"`), "og:title", "T & T");
  assert.match(h, /name="description"\s+content="Dice &quot;hola&quot;"/);
  assert.match(h, /property="og:title" content="T &amp; T"/);
  assert.equal(ponerMeta(PLANTILLA, "no-existe", "x"), PLANTILLA);
});

test("aplicarSeoDelSitio no cambia nada de lo escrito a mano si el SEO viene vacío, salvo el JSON-LD", () => {
  const h = aplicarSeoDelSitio(PLANTILLA, normalizarSeo(null), { base: BASE });
  assert.match(h, /og:site_name" content="Goberna Tech"/);
  assert.doesNotMatch(h, /fbq|gtag|googletagmanager|google-site-verification/);
  assert.match(h, /application\/ld\+json/);
  assert.match(h, /"@type":"Organization"/);
});

test("aplicarSeoDelSitio inyecta pixel, GA4, GTM y verificación de Search Console", () => {
  const seo = normalizarSeo({ site_name: "Goberna", locale: "es_MX", meta_pixel_id: "123456789012345", ga4_id: "G-ABCD1234", gtm_id: "GTM-ABC123", gsc_site_verification: "tokenTOKEN123456", same_as: ["https://linkedin.com/company/x"], org_logo_url: "https://x.com/l.png" });
  const h = aplicarSeoDelSitio(PLANTILLA, seo, { base: BASE });
  assert.match(h, /og:site_name" content="Goberna"/);
  assert.match(h, /og:locale" content="es_MX"/);
  assert.match(h, /fbq\('init','123456789012345'\)/);
  assert.match(h, /<noscript><img[^>]+tr\?id=123456789012345/);
  assert.match(h, /gtag\/js\?id=G-ABCD1234/);
  assert.match(h, /GTM-ABC123/);
  assert.match(h, /name="google-site-verification" content="tokenTOKEN123456"/);
  assert.match(h, /"sameAs":\["https:\/\/linkedin.com\/company\/x"\]/);
  // Los <noscript> con <img> van en el body, no en el head (no son válidos ahí).
  assert.ok(h.indexOf("tr?id=123456789012345") > h.indexOf("<body"));
});

test("aplicarImagenPorDefecto cambia og:image y twitter:image y quita las medidas que ya no valen", () => {
  const h = aplicarImagenPorDefecto(PLANTILLA, "https://x.com/og.png");
  assert.match(h, /og:image" content="https:\/\/x.com\/og.png"/);
  assert.match(h, /twitter:image" content="https:\/\/x.com\/og.png"/);
  assert.doesNotMatch(h, /og:image:width|og:image:height|og:image:type/);
});

test("paginaDeArticulo arma la página con su propio SEO y deja el cuerpo tal cual", () => {
  const h = paginaDeArticulo(PLANTILLA, ART, { base: BASE, siteName: "Goberna Tech" });
  assert.match(h, /<title>Ganaste, ¿ahora qué\? \| Goberna Tech<\/title>/);
  assert.match(h, /rel="canonical" href="https:\/\/gobernatech.com\/blog\/ganaste-ahora-que\/"/);
  assert.match(h, /og:type" content="article"/);
  assert.match(h, /og:image" content="https:\/\/gobernatech.com\/img\/blog-100-dias.webp"/);
  assert.match(h, /name="robots" content="index, follow"/);
  assert.match(h, /<html lang="es" data-bravo-articulo/);
  assert.match(h, /<div class="g-art-cuerpo"><p>Hola<\/p><h2>Sub<\/h2><\/div>/);
  assert.match(h, /"@type":"Article"/);
  assert.match(h, /"datePublished":"2026-11-26T00:00:00.000Z"/);
  // La portada queda oculta y el artículo visible.
  assert.match(h, /<main id="home" hidden/);
  assert.doesNotMatch(h, /<main id="articulo"[^>]*hidden/);
  // Los enlaces internos de la portada pasan a absolutos: desde /blog/x/ un "#blog" no lleva a ningún lado.
  assert.match(h, /href="\/#nosotros"/);
  assert.match(h, /href="\/#blog"/);
  assert.doesNotMatch(h, /<article>viejo/);
});

test("paginaDeArticulo respeta noindex, seo_title, seo_description y canonical propio", () => {
  const h = paginaDeArticulo(PLANTILLA, { ...ART, noindex: true, seo_title: "Título SEO", seo_description: "Desc SEO", canonical_url: "https://otro.com/a" }, { base: BASE, siteName: "Goberna Tech" });
  assert.match(h, /name="robots" content="noindex, follow"/);
  assert.match(h, /<title>Título SEO \| Goberna Tech<\/title>/);
  assert.match(h, /name="description"\s+content="Desc SEO"/);
  assert.match(h, /rel="canonical" href="https:\/\/otro.com\/a"/);
});

test("paginaDeArticulo no deja que un título o un excerpt rompan el HTML ni el JSON-LD", () => {
  const h = paginaDeArticulo(PLANTILLA, { ...ART, title: `</script><script>alert(1)</script>`, excerpt: `"><img src=x onerror=alert(1)>` }, { base: BASE, siteName: "Goberna Tech" });
  assert.doesNotMatch(h, /<script>alert\(1\)<\/script>/);
  assert.doesNotMatch(h, /<img src=x onerror/);
  const ld = h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g).join("");
  assert.doesNotMatch(ld.replace(/<\/?script[^>]*>/g, ""), /</);
});

test("paginaDeArticulo sin imagen propia deja la imagen de compartir de la portada", () => {
  const h = paginaDeArticulo(PLANTILLA, { ...ART, cover_image_url: null, og_image_url: null }, { base: BASE, siteName: "Goberna Tech" });
  assert.match(h, /og:image" content="https:\/\/gobernatech.com\/og-imagen.jpg\?v=4"/);
  assert.doesNotMatch(h, /g-art-portada/);
});

test("tarjetas y reemplazarEntreMarcas cambian solo lo que hay entre los comentarios", () => {
  const t = tarjetas([ART, { ...ART, slug: "otro", title: "Otro <b>", card_image_url: null }]);
  assert.match(t, /href="\/blog\/ganaste-ahora-que\/"/);
  assert.match(t, /Otro &lt;b&gt;/);
  const h = reemplazarEntreMarcas(PLANTILLA, "posts", t);
  assert.doesNotMatch(h, /g-post">viejo/);
  assert.match(h, /<article>viejo/); // la otra zona no se toca
  assert.match(h, /bravo:posts:inicio -->[\s\S]*g-post[\s\S]*<!-- bravo:posts:fin/);
  assert.match(h, /<main id="articulo"/);
  assert.equal(reemplazarEntreMarcas("sin marcas", "posts", "x"), "sin marcas");
});

test("sitemap incluye portada y artículos indexables; robots apunta al sitemap", () => {
  const x = sitemapXml(BASE, [ART, { ...ART, slug: "oculto", noindex: true }]);
  assert.match(x, /<loc>https:\/\/gobernatech.com\/<\/loc>/);
  assert.match(x, /<loc>https:\/\/gobernatech.com\/blog\/ganaste-ahora-que\/<\/loc><lastmod>2026-11-26<\/lastmod>/);
  assert.doesNotMatch(x, /oculto/);
  assert.match(robotsTxt(BASE), /Sitemap: https:\/\/gobernatech.com\/sitemap.xml/);
  assert.match(robotsTxt(BASE), /Disallow: \/panel\//);
});

test("paginaDeListado muestra todos los artículos, con su propio SEO y sin dejar de ser la misma página", () => {
  const otro = { ...ART, slug: "segundo", title: "Segundo <artículo>", published_at: "2026-11-20T00:00:00.000Z" };
  const h = paginaDeListado(PLANTILLA, [ART, otro], { base: BASE, siteName: "Goberna Tech" });
  assert.match(h, /<title>Blog \| Goberna Tech<\/title>/);
  assert.match(h, /rel="canonical" href="https:\/\/gobernatech.com\/blog\/"/);
  assert.match(h, /name="robots" content="index, follow"/);
  assert.match(h, /<html lang="es" data-bravo-articulo/);
  assert.match(h, /<main id="articulo" class="g-pag g-listado">/);
  assert.match(h, /href="\/blog\/ganaste-ahora-que\/"/);
  assert.match(h, /href="\/blog\/segundo\/"/);
  assert.match(h, /Segundo &lt;artículo&gt;/);
  assert.ok(h.indexOf("ganaste-ahora-que") < h.indexOf("segundo/"), "mantiene el orden que manda Bravo");
  assert.match(h, /"@type":"CollectionPage"/);
  assert.match(h, /<main id="home" hidden/);
  assert.doesNotMatch(h, /<article>viejo/);
});

test("paginaDeListado sin artículos avisa y no se deja indexar", () => {
  const h = paginaDeListado(PLANTILLA, [], { base: BASE, siteName: "Goberna Tech" });
  assert.match(h, /Todavía no hay artículos publicados/);
  assert.match(h, /name="robots" content="noindex, follow"/);
});

test("activarVerTodo apunta «Ver todo» a /blog/ y no toca otra cosa", () => {
  const html = '<a class="g-btn g-btn-linea-oro" href="#blog" data-pendiente>Ver todo</a><a href="#blog">Blog</a>';
  assert.equal(activarVerTodo(html), '<a class="g-btn g-btn-linea-oro" href="/blog/" data-pendiente>Ver todo</a><a href="#blog">Blog</a>');
});

test("el sitemap incluye /blog/ sólo si hay algo indexable, y el artículo apunta al listado", () => {
  assert.match(sitemapXml(BASE, [ART]), /<loc>https:\/\/gobernatech.com\/blog\/<\/loc><lastmod>2026-11-26<\/lastmod>/);
  assert.doesNotMatch(sitemapXml(BASE, []), /\/blog\//);
  assert.doesNotMatch(sitemapXml(BASE, [{ ...ART, noindex: true }]), /\/blog\//);
  const h = paginaDeArticulo(PLANTILLA, ART, { base: BASE, siteName: "Goberna Tech" });
  assert.match(h, /<a href="\/blog\/">Blog<\/a>/);
  assert.match(h, /class="g-art-volver" href="\/blog\/"/);
});

test("con medición, el consentimiento por defecto va ANTES que GA4/GTM/Pixel y todo arranca denegado", () => {
  const seo = normalizarSeo({ ga4_id: "G-ABCD1234", meta_pixel_id: "123456789012345" });
  const h = aplicarSeoDelSitio(PLANTILLA, seo, { base: BASE });
  const consent = h.indexOf("gtag('consent','default'");
  assert.ok(consent > 0, "debe haber un consent default");
  assert.ok(consent < h.indexOf("gtag/js?id=G-ABCD1234"), "antes de cargar gtag.js");
  assert.ok(consent < h.indexOf("fbq('init'"), "antes de iniciar el Pixel");
  assert.match(h, /analytics_storage:ok\?'granted':'denied'/);
  assert.match(h, /ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'/);
  assert.match(h, /<html lang="es" data-medicion/);
  // El Pixel arranca revocado salvo que la persona ya haya aceptado antes.
  assert.match(h, /fbq\('consent','revoke'\)/);
  assert.ok(h.indexOf("fbq('consent','revoke')") < h.indexOf("fbq('init'"));
});

test("sin medición no hay consentimiento ni marca data-medicion (el aviso de cookies no aparece)", () => {
  const h = aplicarSeoDelSitio(PLANTILLA, normalizarSeo(null), { base: BASE });
  assert.doesNotMatch(h, /consent|data-medicion|gt-cookies/);
});
