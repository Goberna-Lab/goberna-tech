// Envío de un formulario a Bravo, el panel de Goberna (los leads se ven en gobernatech.com/panel/, tenant "gobernatech").
// Lo usan el formulario de contacto de la portada (home.js) y el de Campañas Ganadoras 2027 (campanas.js).
//
// Bravo guarda name, email, phone y message en sus columnas, y cualquier otro campo (pais, cargo…) en `extra`: no hace falta
// tocar Bravo para agregar campos. Pide al menos un correo o un teléfono. El tenant tiene que existir en Bravo; si no,
// responde 404 y la persona ve el aviso de error con el enlace a WhatsApp.
export const BRAVO_CONTACTO = "https://bravo.goberna.us/v1/public/contact";
export const BRAVO_TENANT = "gobernatech"; // el mismo de index.html (track.js) y de scripts/bravo.mjs
export const WSP_VENTAS = "https://wa.me/51907772155";

// Manda el lead y, si Bravo confirma que lo guardó, la conversión a GA4 (`generate_lead`) y a Meta (`Lead`), sin datos
// personales. `gtag` y `fbq` solo existen si el cliente cargó su ID en Bravo (Ajustes → SEO y medición). Lanza si falla.
export async function enviarLead(campos, { formId, interes }) {
  // Recorrido de la visita (UTM, dispositivo, scroll…): lo expone track.js y viaja pegado al lead. Se pide AL ENVIAR, no
  // antes. Primero va el contexto, para que ningún campo del formulario se pise.
  const contexto = (typeof window.bravoContexto === "function" && window.bravoContexto()) || {};
  const res = await fetch(BRAVO_CONTACTO, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...contexto, tenant: BRAVO_TENANT, ...campos }),
  });
  if (!res.ok) throw new Error(`Bravo respondió ${res.status}`);
  if (typeof window.gtag === "function") window.gtag("event", "generate_lead", { form_id: formId, interes: interes || "general" });
  if (typeof window.fbq === "function") window.fbq("track", "Lead");
}
