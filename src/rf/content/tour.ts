import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';

export const TOUR_STORAGE_KEY = 'audiolab-rf-tour-dismissed';

export function isTourDismissed(): boolean {
  try {
    return localStorage.getItem(TOUR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTourDismissed(dismissed: boolean) {
  try {
    if (dismissed) localStorage.setItem(TOUR_STORAGE_KEY, '1');
    else localStorage.removeItem(TOUR_STORAGE_KEY);
  } catch {
    /* ignore storage errors */
  }
}

const STEPS: DriveStep[] = [
  {
    popover: {
      title: 'Bienvenido al módulo RF',
      description:
        'Acá simulamos la microfonía inalámbrica y los in-ears del domingo: equipos reales, cableado, escenario y Wireless Workbench. Este recorrido rápido te muestra dónde está cada cosa.',
    },
  },
  {
    element: '[data-tour="modes"]',
    popover: {
      title: 'Explorar o Lecciones',
      description:
        'Usá <b>Explorar</b> para probar libremente y romper cosas. Pasá a <b>Lecciones</b> para seguir ejercicios guiados paso a paso (desde conocer el rack hasta coordinar en Workbench).',
      side: 'right',
      align: 'start',
    },
  },
  {
    element: '[data-tour="explore-tools"]',
    popover: {
      title: 'Escenarios y fallas',
      description:
        'Podés arrancar con <b>Domingo listo</b> (todo andando) o con el <b>Rack apagado</b>. Abajo tenés fallas agrupadas (RF, in-ears, transmisores) para provocar problemas reales y practicar diagnóstico.',
      side: 'right',
      align: 'start',
    },
  },
  {
    element: '[data-tour="tabs"]',
    popover: {
      title: '4 vistas del sistema',
      description:
        '<b>Rack (frente)</b> para operar equipos · <b>Rack (atrás)</b> para cablear BNC/XLR/RJ45 · <b>Escenario</b> para mover personas y antenas · <b>Wireless Workbench</b> para escanear y coordinar frecuencias.',
      side: 'bottom',
      align: 'start',
    },
  },
  {
    element: '[data-tour="rack-front"]',
    popover: {
      title: 'Frente del rack',
      description:
        'Arriba están los <b>2 ULXD4Q</b> (mics), en el medio los <b>4 P10T</b> (in-ears) y abajo el combinador <b>PA821B</b>. Las ruedas se pueden <b>arrastrar arriba/abajo</b>, girar con la rueda del mouse o hacer clic para presionar.',
      side: 'bottom',
      align: 'center',
    },
  },
  {
    element: '[data-tour="hands"]',
    popover: {
      title: 'En tu mano y bandeja',
      description:
        'Elegí cualquier transmisor (<b>ULXD1/2</b>) o bodypack (<b>P10R+</b>, <b>P9HW</b>) de la bandeja para operarlo, cargar su batería y alinearlo con una ventana <b>IR</b> del rack antes de presionar <b>SYNC</b>.',
      side: 'top',
      align: 'center',
    },
  },
  {
    element: '[data-tour="help"]',
    popover: {
      title: 'Inspector "¿Qué es esto?"',
      description:
        'Pasá el mouse por <b>cualquier botón, LED, pantalla o conector</b> del sistema para leer exactamente qué hace y algún tip práctico.',
      side: 'left',
      align: 'start',
    },
  },
  {
    element: '[data-tour="diag"]',
    popover: {
      title: 'Diagnóstico en vivo',
      description:
        'Si falta bias en las antenas, un cable está mal puesto, hay interferencia o batería baja, aparece acá al instante indicando qué equipo revisar.',
      side: 'left',
      align: 'start',
    },
  },
  {
    element: '[data-tour="log"]',
    popover: {
      title: 'Registro de acciones',
      description:
        'Muestra un historial rápido de lo que fue pasando: cables conectados/desconectados, syncs, cambios en antenas y avisos de Workbench.',
      side: 'left',
      align: 'end',
    },
  },
  {
    element: '[data-tour="tour-btn"]',
    popover: {
      title: '¿Querés repetir el tour?',
      description:
        'Cuando quieras volver a ver esta guía, tocá el botón <b>? Tour</b> acá arriba. ¡Listo para arrancar!',
      side: 'bottom',
      align: 'end',
    },
  },
];

export function startRfTour(opts?: { onClose?: () => void }) {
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
      cb.checked = isTourDismissed();
      cb.addEventListener('change', () => setTourDismissed(cb.checked));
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
