// Inscripción al webinar Campañas Ganadoras 2027 (campañas-2027/index.html). Los datos van a Bravo con
// formulario: "campanas-2027" para distinguirlos de los del contacto de la portada.
import "@fontsource/catamaran/latin-400.css";
import "@fontsource/catamaran/latin-500.css";
import "@fontsource/catamaran/latin-600.css";
import "@fontsource/montserrat/latin-700.css";
import "./campanas.css";
import { enviarLead, WSP_VENTAS } from "./bravo-contacto.js";

document.documentElement.classList.add("js");
document.getElementById("year").textContent = new Date().getFullYear();

/* Entrada de los textos (si el dispositivo no pide reducir el movimiento). */
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.querySelectorAll(".cg-rev").forEach((el, i) => el.style.setProperty("--d", `${Math.min(i, 5) * 90}ms`));
  requestAnimationFrame(() => document.body.classList.add("cg-listo"));
} else {
  document.body.classList.add("cg-listo");
}

const form = document.getElementById("cg-form");
const pais = form.elements.pais;
const telefono = form.elements.telefono;

// El código del país elegido entra al teléfono si todavía está vacío (o solo tiene otro código).
pais.addEventListener("change", () => {
  const codigo = pais.selectedOptions[0].dataset.codigo;
  if (codigo && /^(\+\d{1,4}\s?)?$/.test(telefono.value.trim())) telefono.value = `+${codigo} `;
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const aviso = form.querySelector(".cg-aviso");
  const boton = form.querySelector('button[type="submit"]');
  const avisar = (html, error) => {
    aviso.hidden = false;
    aviso.classList.toggle("es-error", error);
    aviso.innerHTML = html;
  };
  if (!form.checkValidity()) {
    avisar("Completa todos los campos con un correo válido.", true);
    form.querySelector(":invalid")?.focus();
    return;
  }
  const v = (nombre) => form.elements[nombre].value.trim();
  const datos = {
    name: v("nombre"),
    email: v("correo"),
    phone: v("telefono"),
    website: form.elements.website.value,
    // En el panel, el mensaje resume la inscripción de un vistazo; los campos sueltos van además en `extra`.
    message: `Campañas Ganadoras 2027 · ${v("cargo")} · ${v("jurisdiccion")} · ${v("pais")}`,
    formulario: "campanas-2027",
    pais: v("pais"),
    codigo_pais: pais.selectedOptions[0].dataset.codigo || "",
    cargo: v("cargo"),
    jurisdiccion: v("jurisdiccion"),
  };
  const texto = boton.textContent;
  boton.disabled = true;
  boton.textContent = "Enviando…";
  try {
    await enviarLead(datos, { formId: "campanas-2027", interes: "campanas-2027" });
    form.reset();
    avisar(`¡Listo, ${datos.name.split(" ")[0]}! Tu inscripción quedó registrada. Te enviaremos el enlace de Zoom.`, false);
  } catch (err) {
    console.warn("[campañas 2027]", err);
    avisar(
      `No pudimos enviar tus datos. Intenta de nuevo en unos minutos o <a href="${WSP_VENTAS}" target="_blank" rel="noopener">escríbenos por WhatsApp</a>.`,
      true,
    );
  } finally {
    boton.disabled = false;
    boton.textContent = texto;
  }
});
