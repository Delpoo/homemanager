function AJUSTES_CLASS(DCLogic) {
  class Component extends DCLogic {
    constructor(props) {
      super(props);
      this.state = {
        lang: 'en',
        toast: '',
        help: {},
        view: 'rooms',
        theme: 'auto',
        layers: GS.layers !== false,
        layerOff: {},
        showLink: 'unlinked',
        grid: 'normal',
        sizesOn: true,
        house: 100,
        roomV: 160,
        min: 60,
        max: 200,
        zoom: 'house',
        initial: null,
        local: null,
        showing: 'orig',
        alts: [
          { id: 'furn', name: 'With furniture', light: 'furn', dark: 'furnDark', bg: '#FFFFFF' },
          { id: 'night', name: 'Night', light: '', dark: 'night', bg: '#1B221E' },
        ],
      };
      Object.assign(this.state, { view: 'list' });
    }

    componentDidMount() {
      this.goTo = e => this.setState({ view: e.detail, toast: '', stack: [] });
      window.addEventListener('hm-ajustes', this.goTo);
    }
    componentWillUnmount() {
      window.removeEventListener('hm-ajustes', this.goTo);
    }

    dict() {
      return {
        close: ['Close', 'Cerrar'],
        back: ['Back', 'Volver'],
        settings: ['Settings', 'Ajustes'],
        originalPlan: ['Original plan', 'Plano original'],
        wholeHouse: ['Whole house', 'Casa entera'],
        homeView: ['Back to the initial view', 'Volver a la vista inicial'],
        gMyHome: ['My home', 'Mi casa'],
        gScreens: ['Screens', 'Pantallas'],
        gControls: ['Controls', 'Controles'],
        gAlerts: ['Alerts & automations', 'Avisos'],
        gMaint: ['Maintenance', 'Mantenimiento'],
        gHelp: ['Help', 'Ayuda'],
        sRooms: ['Plan and spaces', 'Plano y espacios'],
        sHomes: ['Homes', 'Hogares'],
        sNow: ['Now panel', 'Panel Ahora'],
        sLook: ['Appearance', 'Apariencia'],
        sSize: ['Size and initial view', 'Tamaño y vista inicial'],
        sRemotes: ['Remote controls', 'Controles'],
        sAlerts: ['Alerts', 'Alertas'],
        sAutos: ['Automations', 'Automatizaciones'],
        sHealth: ['Home status', 'Estado de la casa'],
        sData: ['Data & copies', 'Datos y copias'],
        sHelp: ['Help', 'Ayuda'],
        pRooms: [
          'The drawing of your home and its spaces: names, shapes and order.',
          'El dibujo de tu casa y sus espacios: nombres, formas y orden.',
        ],
        pHomes: ['Choose which home is shown or start a new one.', 'Elegí qué hogar se muestra o empezá uno nuevo.'],
        pNow: ['What the Now panel shows, beside the plan.', 'Qué muestra el panel Ahora, al costado del plano.'],
        pLook: [
          'Light or dark, which layers show and how symbols move. Only in this browser.',
          'Claro u oscuro, qué capas se ven y cómo se mueven los símbolos. Sólo en este navegador.',
        ],
        pSize: [
          'How much symbols grow with the zoom and which view the plan opens in.',
          'Cuánto crecen los símbolos con el zoom y en qué vista abre el plano.',
        ],
        pRemotes: ['Infrared and radio remotes you learned.', 'Controles infrarrojos y de radio que aprendiste.'],
        pAlerts: [
          'Warnings and highlights when a reading crosses a limit. They never send commands.',
          'Avisos y resaltados cuando una lectura pasa un límite. Nunca envían comandos.',
        ],
        pAutos: ['When → Do. Saved in Home Assistant.', 'Cuando → Hacer. Se guardan en Home Assistant.'],
        pHealth: ['What is not working and how to fix it.', 'Lo que no está funcionando y cómo arreglarlo.'],
        pData: ['Copies of the plan to keep, move or go back.', 'Copias del plano para guardar, mover o volver atrás.'],
        pHelp: [
          'How HomeManager is used and what each thing means.',
          'Cómo se usa HomeManager y qué significa cada cosa.',
        ],
        notInMock: [
          'This section is not part of this mockup; it stays as today.',
          'Esta sección no es parte de esta maqueta; queda como hoy.',
        ],

        light: ['Light', 'Claro'],
        dark: ['Dark', 'Oscuro'],

        themeL: ['Theme', 'Tema'],
        gAnim: ['Animations', 'Animaciones'],
        aAll: ['All', 'Todas'],
        aAlerts: ['Alerts only', 'Sólo alertas'],
        aNone: ['None', 'Ninguna'],
        automatic: ['Automatic', 'Automático'],
        showLayers: ['Show layers', 'Mostrar capas'],
        thisBrowser: ['Only in this browser', 'Sólo en este navegador'],
        showLink: ['Show link', 'Mostrar vínculo'],
        onlyUnlinked: ['Only unlinked', 'Sólo sin vincular'],
        always: ['Always', 'Siempre'],
        never: ['Never', 'Nunca'],
        gridMove: ['Grid when moving', 'Cuadrícula al mover'],
        noGrid: ['None', 'Sin'],
        fine: ['Fine', 'Fina'],
        normal: ['Normal', 'Normal'],
        coarse: ['Coarse', 'Gruesa'],
        gridPreview: ['Grid preview', 'Vista de la cuadrícula'],

        linked: ['Linked', 'Vinculado'],
        unlinked: ['Not linked', 'Sin vincular'],
        symSizes: ['Symbol size', 'Tamaño de los símbolos'],
        growZoom: ['Let symbols change size with the zoom', 'Que los símbolos cambien de tamaño con el zoom'],
        house: ['Whole house', 'Casa entera'],
        roomView: ['Room view', 'Vista por espacio'],
        minimum: ['Minimum', 'Mínimo'],
        maximum: ['Maximum', 'Máximo'],
        initialView: ['Initial view', 'Vista inicial'],
        saveInitial: ['Save current view', 'Guardar la vista actual'],
        onlyDevice: ['Only on this device', 'Sólo en este equipo'],
        removeInitial: ['Remove initial view', 'Quitar vista inicial'],
        forgetDevice: ['Forget this device’s', 'Olvidar la de este equipo'],
        opensWhole: ['The plan opens whole', 'El plano abre entero'],
        opensAt: ['The plan opens at:', 'El plano abre en:'],
        noLocal: ['This device uses the same view', 'Este equipo usa la misma vista'],
        localAt: ['This device opens at:', 'Este equipo abre en:'],

        tInitial: ['Saved: the plan will open here.', 'Guardada: el plano abrirá acá.'],
        h_theme: [
          'Light or dark look of HomeManager. Automatic follows Home Assistant. Only in this browser.',
          'Aspecto claro u oscuro de HomeManager. Automático sigue a Home Assistant. Sólo en este navegador.',
        ],
        h_layers: [
          'Shows the layer buttons on the plan (Controls, Sensors, Energy, Infrastructure) to hide groups of symbols at once. Only in this browser.',
          'Muestra en el plano los botones de capas (Controles, Sensores, Energía, Infraestructura) para ocultar grupos de símbolos de una vez. Sólo en este navegador.',
        ],
        h_link: [
          'A small chain mark on each symbol that tells whether it is linked to a Home Assistant device.\nOnly unlinked: the mark appears only where a link is missing (orange).\nAlways: every symbol shows it.\nNever: no marks.',
          'Una marquita de cadena en cada símbolo que dice si está vinculado a un dispositivo de Home Assistant.\nSólo sin vincular: la marca aparece sólo donde falta el vínculo (naranja).\nSiempre: todos los símbolos la muestran.\nNunca: sin marcas.',
        ],
        h_grid: [
          'When you move a symbol in edit mode it jumps from cell to cell of this grid, so symbols stay aligned. Fine = 0.5 %, Normal = 1 %, Coarse = 2.5 % of the plan.\nHold Alt to move it freely; on touch screens, press and hold the symbol to move it.',
          'Cuando movés un símbolo en modo edición, salta de celda en celda de esta cuadrícula y así quedan alineados. Fina = 0,5 %, Normal = 1 %, Gruesa = 2,5 % del plano.\nCon Alt se mueve libre; en pantallas táctiles, mantené pulsado el símbolo para moverlo.',
        ],
        h_sizes: [
          'On: symbols grow when you zoom in, never smaller than Minimum or bigger than Maximum.\nWhole house: their size when you see the whole plan. Room view: their size when you zoom into one space.\nOff: all symbols always keep the same size. Each symbol can still have its own size in its sheet.',
          'Encendido: los símbolos crecen al hacer zoom, nunca menos que Mínimo ni más que Máximo.\nCasa entera: su tamaño cuando ves todo el plano. Vista por espacio: su tamaño cuando hacés zoom a un espacio.\nApagado: todos los símbolos tienen siempre el mismo tamaño. Cada símbolo puede tener igual su propio tamaño en su ficha.',
        ],
        h_initial: [
          'Where the plan opens.\nSave current view: everyone opens there. Only on this device: just this phone or computer.\nThe ⌂ button on the plan goes back to it.',
          'Dónde abre el plano.\nGuardar la vista actual: todos abren ahí. Sólo en este equipo: sólo este teléfono o computadora.\nEl botón ⌂ del plano vuelve a ella.',
        ],
      };
    }

    icons() {
      return {
        sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
        moon: 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',
        eyeOff:
          'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6C3.9 8.3 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
        gridNone: 'M4 4h16v16H4z',
        gridFine: 'M4 4h16v16H4zM8 4v16M12 4v16M16 4v16M4 8h16M4 12h16M4 16h16',
        gridCoarse: 'M4 4h16v16H4zM12 4v16M4 12h16',
        nothing: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
        loop: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
        stopIc: 'M7 7h10v10H7z',
        send: 'M4 12l16-8-6 16-2-6z',
        sensor: 'M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10',
        sink: 'M12 4v10M8 10l4 4 4-4M5 19h14',
        burst: 'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
        relFlat: 'M5 8h14v8H5z',
        swapIc: 'M4 7h13l-3-3M20 17H7l3 3',
        zones: 'M3 21l4-1 12-12-3-3L4 17zM14 6l3 3M14 21h7',
        compareIc: 'M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M12 2v22',
        area: 'M3 20h18M5 16l4-5 4 3 6-8V20H5z',
        line: 'M3 20h18M5 16l4-5 4 3 6-8',
        close: 'M6 6l12 12M18 6L6 18',
        back: 'M15 6l-6 6 6 6',
        chevDown: 'M6 9l6 6 6-6',
        chevRight: 'M9 6l6 6-6 6',
        check: 'M5 12l5 5 9-10',
        plus: 'M12 5v14M5 12h14',
        help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.6M12 17h.01',
        info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01',
        gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
        floor: 'M3 3h18v18H3zM12 3v10M12 13h9M3 13h5',
        homes: 'M3 11l9-7 9 7M5 9.5V20h14V9.5M9 20v-6h6v6',
        now: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
        theme: 'M12 21a9 9 0 1 0 0-18v18zM12 3a9 9 0 0 1 0 18',
        zoomIc: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM21 21l-5.5-5.5M10.5 7.5v6M7.5 10.5h6',
        remote: 'M8 2h8v20H8zM12 6h.01M10 11h4M10 15h4',
        bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
        robot: 'M6 8h12v11H6zM12 4v4M9 13h.01M15 13h.01M9.5 16.5h5M3 12v4M21 12v4',
        steth: 'M5 3v5a5 5 0 0 0 10 0V3M10 13v3a5 5 0 0 0 10 0v-2M20 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
        db: 'M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
        layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
        home: 'M3 11l9-7 9 7M5 9.5V20h14V9.5',
        compare:
          'M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M12 2v20M8 9l-3 3 3 3M16 9l3 3-3 3',
        grip: 'M9 6a1.5 1.5 0 1 0 0-.01zM15 6a1.5 1.5 0 1 0 0-.01zM9 12a1.5 1.5 0 1 0 0-.01zM15 12a1.5 1.5 0 1 0 0-.01zM9 18a1.5 1.5 0 1 0 0-.01zM15 18a1.5 1.5 0 1 0 0-.01z',
        pencil: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3',
        trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
        arrowUp: 'M12 19V5M6 11l6-6 6 6',
        arrowDown: 'M12 5v14M6 13l6 6 6-6',
        copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
        dotsV: 'M12 5h.01M12 12h.01M12 19h.01',
        swap: 'M4 7h13l-3-3M20 17H7l3 3',
        alignIc: 'M4 4h6M4 4v6M20 4h-6M20 4v6M4 20h6M4 20v-6M20 20h-6M20 20v-6M9 9h6v6H9z',
        warn: 'M12 3l10 18H2zM12 10v5M12 18h.01',
        dropper: 'M15 4l5 5-2 2-5-5zM13 6l-8 8v5h5l8-8',
        download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
        upload: 'M12 21V9M7 14l5-5 5 5M4 3h16',
        link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
        linkOff: 'M4 4l16 16M10 14a4 4 0 0 0 5.7 0M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
        grid: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
        focus: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
        save: 'M5 3h11l3 3v15H5zM8 3v6h7V3M8 21v-7h8v7',
        device: 'M4 5h16v11H4zM8 21h8M12 16v5',
        deviceOff: 'M4 5h16v11H4zM8 21h8M12 16v5M3 3l18 18',
        house: 'M3 11l9-7 9 7M5 9.5V20h14V9.5M9 20v-6h6v6',
        crop: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
        collapse: 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7',
        expand: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
        ac: 'M3 5h18v8H3zM6 10h12M7.5 16.5c0 1.2-1 1.8-1 3M12 16v3.5M16.5 16.5c0 1.2 1 1.8 1 3',
        bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
        thermo: 'M10 4a2 2 0 1 1 4 0v10a4 4 0 1 1-4 0zM12 9v7',
        curtain: 'M4 4h16M6 4v16M18 4v16M6 4c3 4 3 12 0 16M18 4c-3 4-3 12 0 16',
        fridge: 'M6 3h12v18H6zM6 10h12M9 6v2M9 13v3',
        router: 'M3 14h18v6H3zM7 17h.01M11 17h.01M8 10a6 6 0 0 1 8 0M5.5 7.5a10 10 0 0 1 13 0',
      };
    }

    renderVals() {
      const s = env.join ? { ...this.state, ...homeSizes19() } : this.state;
      const D = this.dict();
      const li = (this.props.lang || s.lang) === 'es' ? 1 : 0;
      const L = {};
      for (const k of Object.keys(D)) L[k] = D[k][li];
      const I = this.icons();
      const set = patch => () => this.setState(patch);
      const segc = on => 'sg' + (on ? ' on' : '');
      const tg = on => 'tog' + (on ? ' y' : '');
      const toast = text => this.setState({ toast: text });
      const H = {},
        HC = {},
        HQ = {};
      for (const k of ['rooms', 'spaces', 'images', 'ha', 'theme', 'layers', 'link', 'grid', 'sizes', 'initial']) {
        H[k] = !!s.help[k];
        HC[k] = 'hq' + (s.help[k] ? ' on' : '');
        HQ[k] = () => this.setState({ help: { ...s.help, [k]: !s.help[k] } });
      }
      const dark = s.theme === 'dark';

      const IMG = {
        orig: { floor: '#FBFAF6', wall: '#55665B', window: '#A9C7D8', label: '#8C9A92', furn: '', bg: '#F4F5F0' },
        origDark: { floor: '#222A25', wall: '#8FA394', window: '#4F6E80', label: '#7F8C84', furn: '', bg: '#121714' },
        furn: {
          floor: '#FFFFFF',
          wall: '#55665B',
          window: '#A9C7D8',
          label: '#8C9A92',
          furn: '#E7E2D6',
          bg: '#F4F5F0',
        },
        furnDark: {
          floor: '#232B26',
          wall: '#8FA394',
          window: '#4F6E80',
          label: '#7F8C84',
          furn: '#38423B',
          bg: '#121714',
        },
        night: { floor: '#1F2A33', wall: '#6F8797', window: '#3E5A6B', label: '#7D93A2', furn: '', bg: '#121A20' },
        blue: { floor: '#1E4E79', wall: '#E8F1F8', window: '#9CC3E0', label: '#BFD6E8', furn: '', bg: '#173E61' },
      };
      const ORIG = { id: 'orig', name: L.originalPlan, light: 'orig', dark: 'origDark', bg: '#F4F5F0' };
      const allViews = [ORIG, ...s.alts];
      const cur = allViews.find(v => v.id === s.showing) || ORIG;
      const imgKey = dark ? cur.dark || cur.light : cur.light || cur.dark;
      const im = IMG[imgKey] || IMG.orig;
      const z = s.zoom === 'living' ? 1.55 : 1;
      const rooms = rooms3();
      const room0 = rooms[0];
      const [ox, oy] = room0 ? room0[2] : [0, 0];
      const gridPx = { none: 0, fine: 10, normal: 20, coarse: 50 }[s.grid];
      const plan = {
        bg: cur.id !== 'orig' && cur.bg && cur.bg !== 'transparent' ? cur.bg : im.bg,
        label: im.label,
        tf: 'scale(' + z + ')',
        origin: ox + 'px ' + oy + 'px',
        showGrid: s.view === 'look' && gridPx > 0,
        gridS: gridPx,
        gridC: dark ? 'rgba(255,255,255,.22)' : 'rgba(31,42,36,.2)',
      };

      const pct = s.sizesOn ? Math.max(s.min, Math.min(s.max, s.zoom === 'living' ? s.roomV : s.house)) : 100;
      const tr = (x, y) => [Math.round(ox + (x - ox) * z), Math.round(oy + (y - oy) * z)];
      const SY = homeModel()
        .symbols()
        .map(y => {
          const at = planPx(y.position);
          return {
            x: at.x,
            y: at.y,
            ic: I[y.icon] || ICONS[y.icon] || ICONS.grid4,
            linked: y.entities.length > 0 || y.haDevices.length > 0,
            layer: homeModel().layerOf(y.id),
          };
        });
      const syms = SY.filter(y => !(s.layers && s.layerOff[y.layer])).map(y => {
        const [x, yy] = tr(y.x, y.y);
        const size = Math.round((40 * pct) / 100);
        const mark = s.showLink === 'always' || (s.showLink === 'unlinked' && !y.linked);
        return {
          x,
          y: yy,
          s: size,
          h: Math.round(size / 2),
          iz: Math.round(size * 0.5),
          ic: y.ic,
          mark,
          markBg: y.linked ? '#4F7A5A' : '#D98B1F',
          markIc: y.linked ? I.link : I.linkOff,
          markTitle: y.linked ? L.linked : L.unlinked,
        };
      });

      const sections = {
        rooms: [L.sRooms, I.floor, L.pRooms],
        homes: [L.sHomes, I.homes, L.pHomes],
        now: [L.sNow, I.now, L.pNow],
        look: [L.sLook, ICONS.palette, L.pLook],
        size: [L.sSize, I.zoomIc, L.pSize],
        remotes: [L.sRemotes, I.remote, L.pRemotes],
        alerts: [L.sAlerts, I.bell, L.pAlerts],
        autos: [L.sAutos, I.robot, L.pAutos],
        health: [L.sHealth, I.steth, L.pHealth],
        data: [L.sData, I.db, L.pData],
        help: [L.sHelp, I.help, L.pHelp],
      };
      const live = ['rooms', 'homes', 'look', 'size', 'now', 'alerts', 'autos', 'health'];
      const groups = [
        [L.gMyHome, ['rooms', 'homes']],
        [L.gScreens, ['now', 'look', 'size']],
        [L.gControls, ['remotes']],
        [L.gAlerts, ['alerts', 'autos']],
        [L.gMaint, ['health', 'data']],
        [L.gHelp, ['help']],
      ].map(([title, ids]) => ({
        title,
        rows: ids.map(id => ({
          name: sections[id][0],
          ic: sections[id][1],
          purpose: sections[id][2],
          tag: live.includes(id) || id === 'remotes' ? '' : '—',
          cls: 'nbrow' + (live.includes(id) || id === 'remotes' ? '' : ' off'),
          open: () =>
            id === 'remotes'
              ? typeof go === 'function' && go('controles')
              : id === 'now'
                ? typeof go === 'function' && go('paneles')
                : live.includes(id)
                  ? this.setState(o => ({ view: id, stack: [...(o.stack || []), o.view] }))
                  : toast(L.notInMock),
        })),
      }));
      const groupOf = {
        rooms: L.gMyHome,
        homes: L.gMyHome,
        look: L.gScreens,
        size: L.gScreens,
        now: L.gScreens,
        alerts: L.gAlerts,
        autos: L.gAlerts,
        health: L.gMaint,
      };

      const setSize = k => e => {
        const key = { house: 'whole', roomV: 'space' }[k] || k;
        if (env.join) putSettings19({ size: { ...homeModel().home().settings.size, [key]: Number(e.target.value) } });
        this.setState({ [k]: Number(e.target.value) });
      };
      const sizeRows = [
        ['house', L.house, I.house],
        ['roomV', L.roomView, I.crop],
        ['min', L.minimum, I.collapse],
        ['max', L.maximum, I.expand],
      ].map(([k, label, ic]) => ({ label, ic, value: s[k], set: setSize(k), off: !s.sizesOn }));
      const setInitial = zoom =>
        putSettings19({
          initialView: zoom && (zoom === 'living' && room0 ? { space: room0[0], zoom: 1.55 } : { space: '', zoom: 1 }),
        });
      const roomName = room0 ? room0[1][0] : '';
      const viewName = v => (v === 'living' ? roomName : L.wholeHouse);

      const title = s.view === 'list' ? L.settings : sections[s.view][0];
      return {
        L,
        I,
        H,
        HC,
        HQ,
        plan,
        planBg: html`<${PlanBg} />`,
        rooms: rooms.map(([id, n, , at]) => ({ id, n: n[0], x: at[0], y: at[1] })),
        hasRoom: !!room0,
        roomName,
        syms,
        groups,
        sizeRows,
        showMini: true,
        rootCls: 'root' + (dark ? ' dark' : ''),

        hasToast: !!s.toast,
        toast: s.toast,
        clearToast: set({ toast: '' }),

        zoomHouseCls: segc(s.zoom === 'house'),
        zoomRoomCls: segc(s.zoom === 'living'),
        zoomHouse: set({ zoom: 'house' }),
        zoomRoom: set({ zoom: 'living' }),
        goHome: set({ zoom: s.local || s.initial || 'house' }),
        layers: s.layers,
        layersTog: tg(s.layers),
        toggleLayers: () => {
          this.setState({ layers: !s.layers });
          setGlobal({ layers: !s.layers });
        },
        inList: s.view === 'list',
        inSection: s.view !== 'list',
        goList: () => {
          const st = s.stack || [];
          if (st.length) this.setState({ view: st[st.length - 1], stack: st.slice(0, -1) });
          else if (NAV.length) navBack();
          else this.setState({ view: 'list' });
        },
        backMark: (s.stack || []).length || !NAV.length ? '' : undefined,
        closePanel: () => window.hmCloseSettings19(),
        crumb: s.view === 'list' ? 'HomeManager' : groupOf[s.view],
        title,
        isRooms: s.view === 'rooms',
        isLook: s.view === 'look',
        isSize: s.view === 'size',
        isAlerts: s.view === 'alerts',
        isAutos: s.view === 'autos',
        styleEl: s.view === 'look' ? h(StyleLook22, {}) : null,
        alertsEl: s.view === 'alerts' ? h(AjAlerts19, { toast }) : null,
        roomsEl: s.view === 'rooms' ? h(AjFondo19, { toast, key: HOME_GEN }) : null,
        homesEl: s.view === 'homes' ? h(AjHomes19, { toast }) : null,
        healthEl: s.view === 'health' ? h(AjHealth19, { toast }) : null,
        isHomes: s.view === 'homes',
        isHealth: s.view === 'health',
        autosEl: s.view === 'autos' ? h(AjAutos20, { toast }) : null,

        themeOpts: [
          ['auto', L.automatic + (li ? ' · como el sistema' : ' · like the system'), ICONS.themeAuto22],
          ['light', L.light, I.sun],
          ['dark', L.dark, I.moon],
        ].map(([v, label, ic]) => ({ label, ic, cls: segc(s.theme === v), pick: set({ theme: v }) })),
        animOpts: [
          ['all', L.aAll],
          ['alerts', L.aAlerts],
          ['none', L.aNone],
        ].map(([v, label]) => ({ label, cls: segc(GS.anim === v), pick: () => setGlobal({ anim: v }) })),
        linkOpts: [
          ['unlinked', L.onlyUnlinked, I.linkOff],
          ['always', L.always, I.link],
          ['never', L.never, I.eyeOff],
        ].map(([v, label, ic]) => ({ label, ic, cls: segc(s.showLink === v), pick: set({ showLink: v }) })),
        gridOpts: [
          ['none', L.noGrid, '', I.gridNone],
          ['fine', L.fine, li ? ' · 0,5 %' : ' · 0.5 %', I.gridFine],
          ['normal', L.normal, ' · 1 %', I.grid],
          ['coarse', L.coarse, li ? ' · 2,5 %' : ' · 2.5 %', I.gridCoarse],
        ].map(([v, l, sub, ic]) => ({ label: l + sub, ic, cls: segc(s.grid === v), pick: set({ grid: v }) })),
        sizesOn: s.sizesOn,
        sizesTog: tg(s.sizesOn),
        toggleSizes: () => {
          if (env.join) putSettings19({ size: { ...homeModel().home().settings.size, grow: !s.sizesOn } });
          this.setState({ sizesOn: !s.sizesOn });
        },
        initialText: s.initial ? L.opensAt + ' ' + viewName(s.initial) : L.opensWhole,
        localText: s.local ? L.localAt + ' ' + viewName(s.local) : L.noLocal,
        saveInitial: () => {
          if (env.join) setInitial(s.zoom);
          this.setState({ initial: s.zoom, toast: env.join ? withSave19() : L.tInitial });
        },
        saveLocal: () => this.setState({ local: s.zoom, toast: L.tInitial }),
        clearInitial: () => {
          if (env.join) setInitial(null);
          this.setState({ initial: null });
        },
        clearLocal: set({ local: null }),
        noInitial: !s.initial,
        noLocal: !s.local,
      };
    }
  }
  return Component;
}
