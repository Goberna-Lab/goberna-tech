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

/* Entrada (src/campanas.css, «Entrada»): los campos entran uno tras otro y todo arranca cuando el flyer ya se puede pintar, para
   que no se anime un hueco. Si la imagen tarda, arranca igual a los 1,2 s. Con «reducir movimiento» el CSS no anima nada. */
[...document.querySelectorAll(".cg-caja > *, #cg-form > *")].forEach((el, i) => el.style.setProperty("--i", Math.min(i, 12)));
const flyer = document.querySelector(".cg-flyer");
Promise.race([flyer.decode().catch(() => {}), new Promise((r) => setTimeout(r, 1200))]).then(() => document.body.classList.add("cg-listo"));

const form = document.getElementById("cg-form");
const pais = form.elements.pais;
const telefono = form.elements.telefono;

// Cargos a elección por país (lista del equipo, 17/12/2026). Con un país que no está aquí, el cargo se escribe a mano.
const CARGOS = {
  México: [
    "Diputados federales",
    "Gobernadores (en 17 estados)",
    "Diputados locales",
    "Presidentes municipales / Alcaldes",
    "Síndicos, regidores y concejales",
    "Magistrados y jueces (Poder Judicial federal y local)",
  ],
  Guatemala: [
    "Presidente y Vicepresidente",
    "Diputados al Congreso (lista nacional y distritales)",
    "Alcaldes",
    "Síndicos y concejales municipales",
    "Diputados al Parlamento Centroamericano (Parlacen)",
  ],
};
const OTRO_CARGO = "Otro cargo";
const cargoLista = form.elements.cargo_lista;
const cargoTexto = form.elements.cargo;

// Muestra el desplegable o el campo de texto. El oculto queda desactivado: no se valida ni se envía.
function mostrarCargo() {
  const conLista = !!CARGOS[pais.value];
  const escribe = !conLista || cargoLista.value === OTRO_CARGO;
  cargoLista.hidden = cargoLista.disabled = !conLista;
  cargoTexto.hidden = cargoTexto.disabled = !escribe;
  cargoTexto.placeholder = conLista ? "Escribe el cargo" : "Ej.: Alcalde, Diputado";
}

function ponerCargos() {
  const lista = CARGOS[pais.value];
  if (lista) {
    cargoLista.innerHTML = '<option value="" selected disabled>Elige el cargo</option>';
    for (const c of [...lista, OTRO_CARGO]) cargoLista.add(new Option(c, c));
  }
  cargoTexto.value = "";
  mostrarCargo();
}

pais.addEventListener("change", () => {
  // El código del país elegido entra al teléfono si todavía está vacío (o solo tiene otro código).
  const codigo = pais.selectedOptions[0].dataset.codigo;
  if (codigo && /^(\+\d{1,4}\s?)?$/.test(telefono.value.trim())) telefono.value = `+${codigo} `;
  ponerCargos();
});
cargoLista.addEventListener("change", () => {
  mostrarCargo();
  if (!cargoTexto.hidden) cargoTexto.focus();
});
// El cargo elegido: el del desplegable o, si no hay lista o se eligió «Otro cargo», el escrito.
const cargoElegido = () => (cargoTexto.disabled ? cargoLista.value : cargoTexto.value.trim());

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
  const cargo = cargoElegido();
  const datos = {
    name: v("nombre"),
    email: v("correo"),
    phone: v("telefono"),
    website: form.elements.website.value,
    // En el panel, el mensaje resume la inscripción de un vistazo; los campos sueltos van además en `extra`.
    message: `Campañas Ganadoras 2027 · ${cargo} · ${v("jurisdiccion")} · ${v("pais")}`,
    formulario: "campanas-2027",
    pais: v("pais"),
    codigo_pais: pais.selectedOptions[0].dataset.codigo || "",
    cargo,
    jurisdiccion: v("jurisdiccion"),
  };
  const texto = boton.textContent;
  boton.disabled = true;
  boton.textContent = "Enviando…";
  try {
    await enviarLead(datos, { formId: "campanas-2027", interes: "campanas-2027" });
    form.reset();
    ponerCargos();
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
