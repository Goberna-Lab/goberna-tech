// Lógica pura del paso de Bravo en el build (scripts/bravo.mjs): SEO del sitio, página de cada artículo,
// tarjetas del blog, sitemap y robots. Sin red ni archivos, para poder probarla (scripts/bravo-lib.test.mjs).
//
// Todo lo que viene de Bravo es DATO, no código: se valida otra vez acá y se escapa al escribirlo en el HTML.
// (El servidor ya lo valida, pero un UPDATE directo a la base o un seed no pasan por él: ADR 0012 de Bravo.)

const BASE_POR_DEFECTO = "https://gobernatech.com/";

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Un slug es plano: se usa como nombre de carpeta en dist/blog, así que nada de «..» ni barras. */
export const slugValido = (s) => typeof s === "string" && /^[a-z0-9][a-z0-9-]{0,119}$/.test(s);

/** Sólo http(s). Devuelve la URL normalizada o null. */
export function urlHttp(v) {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------
// SEO del sitio (GET /v1/public/site-seo)
// ---------------------------------------------------------------------------------------------------------

const forma = (re) => (v) => (typeof v === "string" && re.test(v.trim()) ? v.trim() : null);

export function normalizarSeo(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const base = urlHttp(r.canonical_base);
  return {
    // Único texto libre: viaja al <head>. Se le prohíben los caracteres que cierran un atributo o una etiqueta.
    site_name: forma(/^[^<>"'`\u0000-\u001f\u2028\u2029]{1,120}$/)(r.site_name),
    locale: forma(/^[a-z]{2}_[A-Z]{2}$/)(r.locale),
    default_og_image_url: urlHttp(r.default_og_image_url),
    org_logo_url: urlHttp(r.org_logo_url),
    same_as: (Array.isArray(r.same_as) ? r.same_as : []).map(urlHttp).filter(Boolean).slice(0, 10),
    meta_pixel_id: forma(/^\d{8,20}$/)(r.meta_pixel_id),
    ga4_id: forma(/^G-[A-Z0-9]{4,15}$/)(r.ga4_id),
    gtm_id: forma(/^GTM-[A-Z0-9]{4,10}$/)(r.gtm_id),
    gsc_site_verification: forma(/^[A-Za-z0-9_-]{10,100}$/)(r.gsc_site_verification),
    canonical_base: base ? (base.endsWith("/") ? base : base + "/") : null,
  };
}

/** La dirección pública del sitio, con «/» al final: el primer candidato que sea una URL http(s). */
export function baseDelSitio(...candidatos) {
  for (const c of candidatos) {
    const u = urlHttp(c);
    if (u) return u.endsWith("/") ? u : u + "/";
  }
  return BASE_POR_DEFECTO;
}

// ---------------------------------------------------------------------------------------------------------
// Edición del <head>
// ---------------------------------------------------------------------------------------------------------

/** Cambia el content de un <meta> (property o name). Si la etiqueta no existe, no toca nada. */
export function ponerMeta(html, clave, valor) {
  const re = new RegExp(`(<meta\\s+(?:property|name)="${escRe(clave)}"\\s+content=")[^"]*("\\s*/?>)`);
  return re.test(html) ? html.replace(re, (_, a, b) => a + esc(valor) + b) : html;
}

function quitarMeta(html, clave) {
  return html.replace(new RegExp(`[ \\t]*<meta\\s+(?:property|name)="${escRe(clave)}"\\s+content="[^"]*"\\s*/?>[ \\t]*\\n?`), "");
}

function ponerCanonical(html, url) {
  return html.replace(/(<link rel="canonical" href=")[^"]*(")/, (_, a, b) => a + esc(url) + b);
}

function ponerTitulo(html, titulo) {
  return html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(titulo)}</title>`);
}

/** JSON para un <script type="application/ld+json">: sin «<» (cerraría el script) ni separadores de línea de JS. */
function jsonLd(obj) {
  const json = JSON.stringify(obj).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return `<script type="application/ld+json">${json}</script>`;
}

function antesDeCerrarHead(html, bloque) {
  return html.replace(/[ \t]*<\/head>/, () => `${bloque}\n  </head>`);
}

function alInicioDelBody(html, bloque) {
  return html.replace(/(<body[^>]*>)/, (_, b) => `${b}\n${bloque}`);
}

/**
 * El SEO que el cliente edita en Bravo (Ajustes → SEO y medición), aplicado al <head> de cualquier página.
 * Lo que no viene (null) deja lo escrito a mano en index.html: el sitio degrada a como estaba.
 */
export function aplicarSeoDelSitio(html, seo, { base }) {
  let h = html;
  if (seo.site_name) h = ponerMeta(h, "og:site_name", seo.site_name);
  if (seo.locale) h = ponerMeta(h, "og:locale", seo.locale);

  const cabeza = [];
  if (seo.gsc_site_verification) cabeza.push(`<meta name="google-site-verification" content="${esc(seo.gsc_site_verification)}" />`);

  cabeza.push(
    jsonLd({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": `${base}#organizacion`,
          name: seo.site_name || "Goberna Tech",
          url: base,
          logo: seo.org_logo_url || `${base}apple-touch-icon.png`,
          ...(seo.same_as.length ? { sameAs: seo.same_as } : {}),
        },
        { "@type": "WebSite", "@id": `${base}#sitio`, url: base, name: seo.site_name || "Goberna Tech", inLanguage: (seo.locale || "es_PE").replace("_", "-"), publisher: { "@id": `${base}#organizacion` } },
      ],
    }),
  );

  const cuerpo = [];
  const hayMedicion = !!(seo.gtm_id || seo.ga4_id || seo.meta_pixel_id);
  if (hayMedicion) {
    // Consent Mode de Google: TODO arranca denegado y solo pasa a «granted» si la persona ya aceptó antes (src/cookies.js guarda la
    // elección en localStorage, clave gt-cookies). Va ANTES que gtm.js / gtag.js / fbq: si va después, ya salieron con cookies.
    // Define gtag aquí porque el de GA4 viene después.
    cabeza.push(
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}var ok=false;try{ok=localStorage.getItem('gt-cookies')==='aceptado'}catch(e){}gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:ok?'granted':'denied'});</script>`,
    );
    h = h.replace(/<html lang="es"/, '<html lang="es" data-medicion');
  }
  if (seo.gtm_id) {
    cabeza.push(
      `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${seo.gtm_id}');</script>`,
    );
    cuerpo.push(`<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${seo.gtm_id}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`);
  }
  if (seo.ga4_id) {
    cabeza.push(
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${seo.ga4_id}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${seo.ga4_id}');</script>`,
    );
  }
  if (seo.meta_pixel_id) {
    cabeza.push(
      `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');var ok=false;try{ok=localStorage.getItem('gt-cookies')==='aceptado'}catch(e){}if(!ok)fbq('consent','revoke');fbq('init','${seo.meta_pixel_id}');fbq('track','PageView');</script>`,
    );
    // Un <noscript> con <img> no es válido dentro del <head>: va al comienzo del body.
    cuerpo.push(`<noscript><img height="1" width="1" style="display:none" alt="" src="https://www.facebook.com/tr?id=${seo.meta_pixel_id}&amp;ev=PageView&amp;noscript=1" /></noscript>`);
  }

  h = antesDeCerrarHead(h, cabeza.map((c) => "    " + c).join("\n"));
  if (cuerpo.length) h = alInicioDelBody(h, cuerpo.map((c) => "    " + c).join("\n"));
  return h;
}

/** La imagen para compartir por defecto del sitio. Las medidas del archivo anterior ya no valen: se quitan. */
export function aplicarImagenPorDefecto(html, url) {
  let h = html;
  for (const k of ["og:image", "og:image:secure_url", "twitter:image"]) h = ponerMeta(h, k, url);
  for (const k of ["og:image:type", "og:image:width", "og:image:height"]) h = quitarMeta(h, k);
  return h;
}

// ---------------------------------------------------------------------------------------------------------
// Artículos
// ---------------------------------------------------------------------------------------------------------

export function reemplazarEntreMarcas(html, nombre, contenido) {
  const ini = `<!-- bravo:${nombre}:inicio -->`;
  const fin = `<!-- bravo:${nombre}:fin -->`;
  const a = html.indexOf(ini);
  const b = html.indexOf(fin);
  if (a === -1 || b === -1 || b < a) return html;
  return html.slice(0, a + ini.length) + "\n" + contenido + "\n" + html.slice(b);
}

const fechaLarga = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-PE", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
};

const sinEtiquetas = (html) => String(html ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/** Tarjetas del blog de la portada: la URL de cada una es la de su página real (/blog/<slug>/). */
export function tarjetas(articulos) {
  return articulos
    .map((a) => {
      const foto = urlHttp(a.card_image_url || a.cover_image_url);
      return `            <article class="g-post">
              ${foto ? `<img src="${esc(foto)}" alt="" width="682" height="368" loading="lazy" />` : ""}
              <div>
                <h3><a href="/blog/${esc(a.slug)}/">${esc(a.title)}</a></h3>
                <p class="g-post-meta"><img src="/isotipo.svg" alt="" width="20" height="20" /><span><b>Goberna Tech</b>${esc(a.category || "")}</span></p>
              </div>
            </article>`;
    })
    .join("\n");
}

/**
 * La página de un artículo: la misma portada del sitio (cabecera, pie, estilos y el JS) con el SEO propio del
 * artículo y su contenido ya dentro del HTML, para que Google y las redes lo lean sin ejecutar nada.
 */
export function paginaDeArticulo(plantilla, art, { base, siteName }) {
  const url = base + "blog/" + art.slug + "/";
  const canonical = urlHttp(art.canonical_url) || url;
  const titulo = art.seo_title || art.title;
  const descripcion = art.seo_description || art.excerpt || sinEtiquetas(art.body_html).slice(0, 160);
  const imagen = urlHttp(art.og_image_url || art.cover_image_url);
  const portada = urlHttp(art.cover_image_url);

  // Antes de meter el contenido: «#x» pasa a «/#x». Desde /blog/<slug>/ un «#blog» no llevaría a la portada.
  let h = plantilla.replace(/href="#/g, 'href="/#');

  h = ponerTitulo(h, `${titulo} | ${siteName}`);
  h = ponerMeta(h, "description", descripcion);
  h = ponerMeta(h, "robots", art.noindex ? "noindex, follow" : "index, follow");
  h = ponerCanonical(h, canonical);
  h = ponerMeta(h, "og:type", "article");
  h = ponerMeta(h, "og:title", titulo);
  h = ponerMeta(h, "og:description", descripcion);
  h = ponerMeta(h, "og:url", canonical);
  h = ponerMeta(h, "twitter:title", titulo);
  h = ponerMeta(h, "twitter:description", descripcion);
  if (imagen) {
    h = aplicarImagenPorDefecto(h, imagen);
    h = ponerMeta(h, "og:image:alt", art.title);
    h = ponerMeta(h, "twitter:image:alt", art.title);
  }

  const extra = [];
  if (art.published_at) extra.push(`<meta property="article:published_time" content="${esc(art.published_at)}" />`);
  if (art.category) extra.push(`<meta property="article:section" content="${esc(art.category)}" />`);
  extra.push(
    jsonLd({
      "@context": "https://schema.org",
      "@type": "Article",
      mainEntityOfPage: canonical,
      headline: art.title,
      description: descripcion,
      ...(imagen ? { image: [imagen] } : {}),
      datePublished: art.published_at,
      ...(art.category ? { articleSection: art.category } : {}),
      inLanguage: "es",
      author: { "@type": "Organization", name: siteName },
      publisher: { "@type": "Organization", name: siteName, logo: { "@type": "ImageObject", url: `${base}apple-touch-icon.png` } },
    }),
  );
  h = antesDeCerrarHead(h, extra.map((c) => "    " + c).join("\n"));

  h = h.replace(/<html lang="es"/, '<html lang="es" data-bravo-articulo');
  h = h.replace(/<main id="home"/, '<main id="home" hidden');
  h = h.replace(/(<main id="articulo"[^>]*?)\s+hidden/, "$1");

  const fecha = fechaLarga(art.published_at);
  const cuerpo = `      <article class="g-wrap g-art-in">
        <nav class="g-art-ruta" aria-label="Ruta"><a href="/blog/">Blog</a><span aria-hidden="true">/</span><span>${esc(art.category || "Artículo")}</span></nav>
        <h1>${esc(art.title)}</h1>
        ${art.excerpt ? `<p class="g-art-bajada">${esc(art.excerpt)}</p>` : ""}
        <p class="g-post-meta"><img src="/isotipo.svg" alt="" width="20" height="20" /><span><b>Goberna Tech</b>${esc(art.category || "")}</span>${fecha ? `<time class="g-art-fecha" datetime="${esc(art.published_at)}">${esc(fecha)}</time>` : ""}</p>
        ${portada ? `<figure class="g-art-portada"><img src="${esc(portada)}" alt="" loading="eager" /></figure>` : ""}
        <div class="g-art-cuerpo">${art.body_html ?? ""}</div>
        <aside class="g-art-cta">
          <p><strong>¿Quieres llevar esto a tu gestión?</strong> Conversemos sobre tu estrategia.</p>
          <a class="g-btn g-btn-oro" href="/#contacto">Agenda una reunión</a>
        </aside>
        <a class="g-art-volver" href="/blog/">← Volver al blog</a>
      </article>`;
  return reemplazarEntreMarcas(h, "articulo", cuerpo);
}


const INTRO_BLOG = "Explora artículos de opinión, análisis de actualidad y contenidos especializados en gobierno, política, innovación y liderazgo.";

/** «Ver todo» de la portada: en el HTML de origen apunta a #blog (todavía sin listado); en el build pasa a /blog/. */
export function activarVerTodo(html) {
  return html.replace(/(<a class="g-btn g-btn-linea-oro" href=")#blog(" data-pendiente>)/, "$1/blog/$2");
}

/** /blog/: todos los artículos publicados, del más nuevo al más viejo (el orden que ya trae la API). */
export function paginaDeListado(plantilla, articulos, { base, siteName }) {
  const url = base + "blog/";
  const titulo = `Blog | ${siteName}`;
  let h = plantilla.replace(/href="#/g, 'href="/#');
  h = ponerTitulo(h, titulo);
  h = ponerMeta(h, "description", INTRO_BLOG);
  h = ponerMeta(h, "robots", articulos.length ? "index, follow" : "noindex, follow");
  h = ponerCanonical(h, url);
  h = ponerMeta(h, "og:title", titulo);
  h = ponerMeta(h, "og:description", INTRO_BLOG);
  h = ponerMeta(h, "og:url", url);
  h = ponerMeta(h, "twitter:title", titulo);
  h = ponerMeta(h, "twitter:description", INTRO_BLOG);
  h = antesDeCerrarHead(
    h,
    "    " +
      jsonLd({
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: titulo,
        description: INTRO_BLOG,
        url,
        inLanguage: "es",
        mainEntity: { "@type": "ItemList", itemListElement: articulos.map((a, i) => ({ "@type": "ListItem", position: i + 1, url: `${base}blog/${a.slug}/`, name: a.title })) },
      }),
  );
  h = h.replace(/<html lang="es"/, '<html lang="es" data-bravo-articulo');
  h = h.replace(/<main id="home"/, '<main id="home" hidden');
  h = h.replace(/<main id="articulo" class="g-pag g-art"[^>]*>/, '<main id="articulo" class="g-pag g-listado">');

  const cuerpo = `      <div class="g-wrap">
        <nav class="g-art-ruta" aria-label="Ruta"><a href="/">Inicio</a><span aria-hidden="true">/</span><span>Blog</span></nav>
        <p class="g-kicker">Blog</p>
        <h1>Artículos y análisis</h1>
        <p class="g-pag-p">${esc(INTRO_BLOG)}</p>
${articulos.length ? `        <div class="g-posts">\n${tarjetas(articulos)}\n        </div>` : `        <p class="g-pag-p">Todavía no hay artículos publicados.</p>`}
      </div>`;
  return reemplazarEntreMarcas(h, "articulo", cuerpo);
}

// ---------------------------------------------------------------------------------------------------------
// Sitemap y robots
// ---------------------------------------------------------------------------------------------------------

export function sitemapXml(base, articulos) {
  const urls = [`  <url><loc>${esc(base)}</loc></url>`];
  const indexables = articulos.filter((a) => !a.noindex && slugValido(a.slug));
  if (indexables.length) urls.push(`  <url><loc>${esc(base + "blog/")}</loc><lastmod>${String(indexables[0].published_at || "").slice(0, 10)}</lastmod></url>`);
  for (const a of articulos) {
    if (a.noindex || !slugValido(a.slug)) continue;
    const dia = String(a.published_at || "").slice(0, 10);
    urls.push(`  <url><loc>${esc(base + "blog/" + a.slug + "/")}</loc>${/^\d{4}-\d{2}-\d{2}$/.test(dia) ? `<lastmod>${dia}</lastmod>` : ""}</url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

// /panel/ es el panel de Bravo (login del cliente): no hay nada que indexar ahí.
export const robotsTxt = (base) => `User-agent: *\nAllow: /\nDisallow: /panel/\n\nSitemap: ${base}sitemap.xml\n`;
