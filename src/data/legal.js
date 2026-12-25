// Contenido estático de las páginas legales. Los términos y la privacidad vienen
// del backend (useTextosLegales); la política de cookies se escribe aquí porque
// describe cómo funciona este frontend.

export const LEGAL_CONTACT_EMAIL = 'arokelina@gmail.com'

// Datos de cada página: ruta, título del <h1>, <title> y <meta name="description">.
export const LEGAL_PAGES = {
  terminos: {
    path: '/terminos',
    label: 'Términos',
    title: 'Términos y condiciones',
    metaTitle: 'Términos y condiciones · Pasos Saludables',
    description:
      'Términos y condiciones de la reserva de horas y la atención podológica de Podología Clínica Pasos Saludables.',
  },
  privacidad: {
    path: '/privacidad',
    label: 'Privacidad',
    title: 'Política de privacidad',
    metaTitle: 'Política de privacidad · Pasos Saludables',
    description:
      'Cómo Podología Clínica Pasos Saludables trata sus datos personales y cómo ejercer sus derechos según la Ley 19.628.',
  },
  cookies: {
    path: '/cookies',
    label: 'Cookies',
    title: 'Política de cookies',
    metaTitle: 'Política de cookies · Pasos Saludables',
    description:
      'Qué guarda este sitio en su navegador y con qué servicios externos se conecta: sin cookies propias ni analítica.',
  },
}

// Orden de los enlaces del footer.
export const LEGAL_LINKS = [LEGAL_PAGES.terminos, LEGAL_PAGES.privacidad, LEGAL_PAGES.cookies]

// Fecha de esta versión de la política de cookies (AAAA-MM-DD).
export const COOKIES_UPDATED = '2026-12-25'

// Mismo formato que parseLegalText (utils/legalText.js). Un párrafo puede ser un
// texto o una lista de partes: texto suelto o { texto, href } para un enlace.
export const COOKIES_BLOCKS = [
  {
    tipo: 'parrafo',
    texto:
      'Esta página explica qué guarda este sitio en su navegador y cuándo un servicio externo puede usar cookies.',
  },
  { tipo: 'titulo', id: 'resumen', texto: 'Resumen' },
  {
    tipo: 'lista',
    items: [
      'Este sitio no usa cookies propias.',
      'No usamos herramientas de analítica, de publicidad ni de seguimiento.',
      'No incrustamos mapas, videos ni otro contenido de otros sitios.',
    ],
  },
  {
    tipo: 'parrafo',
    texto:
      'Por eso no le pedimos aceptar cookies al entrar: el sitio no las instala por su cuenta.',
  },
  { tipo: 'titulo', id: 'sitio-publico', texto: 'Al visitar el sitio' },
  {
    tipo: 'parrafo',
    texto:
      'Cuando usted ve los servicios, reserva una hora o lee estas páginas, el sitio no guarda nada en su navegador.',
  },
  { tipo: 'titulo', id: 'panel', texto: 'Panel de la clínica' },
  {
    tipo: 'parrafo',
    texto:
      'El panel de administración lo usa solo el personal de la clínica. Para funcionar, guarda estos datos en el almacenamiento del navegador. No son cookies y no se comparten con terceros:',
  },
  {
    tipo: 'lista',
    items: [
      'podogest_token y podogest_refresh (almacenamiento local): mantienen la sesión iniciada. Solo se envían a nuestro servidor y se borran al cerrar sesión.',
      'podogest_ocultar_montos (almacenamiento local): recuerda si eligió ocultar los montos de ganancias.',
      'podogest_open_months (almacenamiento de sesión): recuerda qué meses del listado de citas dejó abiertos. Se borra al cerrar la pestaña.',
      'podogest_chunk_reload (almacenamiento de sesión): anota cuándo se recargó el panel tras un error de carga, para no recargarlo en bucle. Se borra al cerrar la pestaña.',
    ],
  },
  { tipo: 'titulo', id: 'fuentes', texto: 'Fuentes tipográficas' },
  {
    tipo: 'parrafo',
    texto:
      'Las fuentes del sitio se sirven desde este mismo sitio. Su navegador no se conecta a Google Fonts ni a otro servicio para descargarlas.',
  },
  { tipo: 'titulo', id: 'servicios-externos', texto: 'Servicios externos' },
  {
    tipo: 'parrafo',
    texto:
      'El sitio está alojado en Vercel. Para mostrar los horarios disponibles, los textos legales y registrar su reserva, se conecta con nuestro servidor, alojado en Render. Como en cualquier sitio web, estos proveedores reciben datos técnicos de la conexión, como su dirección IP. En el panel, las fotos de las fichas se descargan desde el almacenamiento de Neon.',
  },
  {
    tipo: 'parrafo',
    texto:
      'Los enlaces a Google Maps ("Abrir en Google Maps" y "Cómo llegar"), Instagram y WhatsApp llevan a esos servicios solo si usted los pulsa. Desde ese momento se aplican sus propias políticas de privacidad y de cookies.',
  },
  { tipo: 'titulo', id: 'como-borrar', texto: 'Cómo borrar estos datos' },
  {
    tipo: 'parrafo',
    texto:
      'Puede borrar lo que este sitio guardó desde la configuración de su navegador, en la sección de privacidad o de datos de sitios. En el panel, cerrar sesión borra los datos de la sesión.',
  },
  { tipo: 'titulo', id: 'dudas', texto: 'Dudas y contacto' },
  {
    tipo: 'parrafo',
    texto: [
      'Si tiene dudas, escríbanos a ',
      { texto: LEGAL_CONTACT_EMAIL, href: `mailto:${LEGAL_CONTACT_EMAIL}` },
      '. Para saber cómo tratamos sus datos personales, lea nuestra ',
      { texto: 'política de privacidad', to: '/privacidad' },
      '.',
    ],
  },
]
