import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from '../ui/App';
import { componerAplicacion, modoDesdeURL } from './composicion';
import '../ui/estilos.css';

// El service worker cachea la app para que funcione sin conexión.
registerSW({ immediate: true });

const raiz = document.getElementById('app');
if (!raiz) throw new Error('No se encontró el elemento #app');

componerAplicacion(modoDesdeURL(location.search), __VERSION_APP__).then(
  (servicios) => render(<App servicios={servicios} />, raiz),
  (e: unknown) => {
    raiz.textContent = `No se pudo abrir el almacenamiento del teléfono: ${e instanceof Error ? e.message : String(e)}`;
  },
);
