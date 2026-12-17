// Páginas que arma el build. Sin este archivo Vite solo arma index.html.
//   · campañas-2027/: inscripción al webinar Campañas Ganadoras 2027; campanas-2027/ (sin eñe) redirige a ella.
// SOLO_PORTADA=1 arma solo index.html: lo usa `npm run standalone`, que mete la portada en un archivo y no sabría
// juntar los trozos que Vite separa cuando hay varias páginas.
import { resolve } from "node:path";
import { defineConfig } from "vite";

const raiz = import.meta.dirname;
const paginas = { main: resolve(raiz, "index.html") };
if (!process.env.SOLO_PORTADA) {
  paginas.campanas = resolve(raiz, "campañas-2027/index.html");
  paginas.campanasSinEnie = resolve(raiz, "campanas-2027/index.html");
}

export default defineConfig({
  build: { rollupOptions: { input: paginas } },
});
