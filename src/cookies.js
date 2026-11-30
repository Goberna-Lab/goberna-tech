// Aviso de cookies. Solo aparece si el sitio tiene medición de terceros (GA4, Tag Manager o Meta Pixel cargados en Bravo):
// scripts/bravo.mjs marca <html data-medicion> en ese caso y deja el consentimiento de Google en «denegado» desde el <head>
// (ver aplicarSeoDelSitio). Sin medición no hay aviso, y la analítica propia de Bravo (track.js) no usa cookies.
//
// La elección vive en localStorage (clave gt-cookies: "aceptado" | "rechazado"). El <head> la lee para arrancar ya concedido
// si la persona aceptó antes; acá solo se actualiza cuando elige.
const CLAVE = "gt-cookies";

const leer = () => {
  try {
    return localStorage.getItem(CLAVE);
  } catch {
    return null;
  }
};
const guardar = (valor) => {
  try {
    localStorage.setItem(CLAVE, valor);
  } catch {
    /* sin almacenamiento: se vuelve a preguntar en la próxima visita */
  }
};

/** Al rechazar, borra las cookies de Google Analytics (_ga, _ga_XXXX, _gid) que hubiera de antes. */
function borrarCookiesDeGoogle() {
  const dominios = ["", location.hostname, "." + location.hostname.replace(/^www\./, "")];
  for (const par of document.cookie.split(";")) {
    const nombre = par.split("=")[0].trim();
    if (!/^_ga|^_gid|^_gat/.test(nombre)) continue;
    for (const d of dominios) document.cookie = `${nombre}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ""}`;
  }
}

function aplicar(valor) {
  const aceptado = valor === "aceptado";
  window.gtag?.("consent", "update", { analytics_storage: aceptado ? "granted" : "denied" });
  window.fbq?.("consent", aceptado ? "grant" : "revoke");
  if (!aceptado) borrarCookiesDeGoogle();
}

export function montarCookies() {
  if (!("medicion" in document.documentElement.dataset)) return;
  const aviso = document.querySelector(".g-cookies");
  const abrir = document.querySelector(".g-cookies-abrir");
  if (!aviso) return;

  if (abrir) abrir.hidden = false;
  if (!leer()) aviso.hidden = false;

  aviso.addEventListener("click", (e) => {
    const boton = e.target.closest("[data-cookies]");
    if (!boton) return;
    guardar(boton.dataset.cookies);
    aplicar(boton.dataset.cookies);
    aviso.hidden = true;
    abrir?.focus();
  });
  // «Preferencias de cookies» del pie: la persona puede cambiar de idea cuando quiera.
  abrir?.addEventListener("click", () => {
    aviso.hidden = false;
    aviso.querySelector("button")?.focus();
  });
}
