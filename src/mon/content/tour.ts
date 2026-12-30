import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';

export const MON_TOUR_STORAGE_KEY = 'audiolab-mon-tour-dismissed';

export function isMonTourDismissed(): boolean {
  try {
    return localStorage.getItem(MON_TOUR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setMonTourDismissed(dismissed: boolean) {
  try {
    if (dismissed) localStorage.setItem(MON_TOUR_STORAGE_KEY, '1');
    else localStorage.removeItem(MON_TOUR_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

const STEPS: DriveStep[] = [
  {
    popover: {
      title: 'Bienvenido al módulo Monitores',
      description:
        'Acá simulamos tu configuración real Allen & Heath: <b>dLive S5000</b>, <b>DM0</b> con placas <b>Dante 128×128</b> y <b>gigaACE</b>, y <b>2× DX012 en cascada</b>.',
    },
  },
  {
    element: '[data-tour="mon-tabs"]',
    popover: {
      title: '3 vistas claras',
      description:
        '<b>Superficie S5000</b> (pantallas táctiles y faders con Sends on Fader) · <b>Rack DM0 y DX012</b> (placas, switches y cableado) · <b>I/O Patch</b> (qué mezcla sale por cada XLR físico).',
      side: 'bottom',
      align: 'start',
    },
  },
  {
    element: '[data-tour="mon-screens"]',
    popover: {
      title: 'Doble pantalla Harmony UI',
      description:
        'Hacé clic en una pantalla para ampliarla. En Processing podés arrastrar los puntos del PEQ. En System encontrás medidores, estado, I/O, Scenes y Routing. Con Esc volvés a la consola.',
      side: 'bottom',
      align: 'center',
    },
  },
  {
    element: '[data-tour="mon-faders"]',
    popover: {
      title: 'Faders y Sends on Fader',
      description:
        'En el banco 1 están los instrumentos y en el 3 las voces y Shot. El banco 2 tiene los auxiliares 1–8 en A y 9–14 en B. Tocá <b>Mix</b> en un auxiliar para ajustar sus envíos. Con <b>Sel</b> y <b>Routing</b> podés cambiar asignaciones y elegir PRE o POST.',
      side: 'top',
      align: 'center',
    },
  },
  {
    element: '[data-tour="mon-help"]',
    popover: {
      title: '¿Qué es esto? y Diagnóstico',
      description:
        'Pasá el mouse por cualquier control o conector para ver qué hace. El panel de Diagnóstico avisa al instante si se cae un cable gigaACE, la cascada DX012 o una salida queda en AES3.',
      side: 'left',
      align: 'start',
    },
  },
  {
    element: '[data-tour="mon-tour-btn"]',
    popover: {
      title: '¿Querés repetir esta guía?',
      description: 'Podés volver a abrir este recorrido cuando quieras desde <b>? Tour</b>.',
      side: 'bottom',
      align: 'end',
    },
  },
];

export function startMonTour(opts?: { onClose?: () => void }) {
  let active = true;
  const d = driver({
    showProgress: true,
    animate: true,
    smoothScroll: true,
    allowClose: true,
    overlayOpacity: 0.68,
    stagePadding: 6,
    stageRadius: 10,
    popoverClass: 'al-tour-popover',
    progressText: '{{current}} de {{total}}',
    nextBtnText: 'Siguiente →',
    prevBtnText: '← Anterior',
    doneBtnText: '¡Listo!',
    steps: STEPS.filter((s) => !s.element || document.querySelector(String(s.element))),
    onPopoverRender: (popover) => {
      if (popover.wrapper.querySelector('.al-tour-opt')) return;
      const opt = document.createElement('label');
      opt.className = 'al-tour-opt';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = isMonTourDismissed();
      cb.addEventListener('change', () => setMonTourDismissed(cb.checked));
      const span = document.createElement('span');
      span.textContent = 'No volver a mostrar al inicio';
      opt.append(cb, span);
      popover.footer.before(opt);
    },
    onDestroyed: () => {
      if (!active) return;
      active = false;
      opts?.onClose?.();
    },
  });
  d.drive();
  return () => {
    active = false;
    d.destroy();
  };
}
