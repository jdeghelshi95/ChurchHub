// Every label for the app shell and Home in one place, in English and Spanish. The language follows the device.
const en = {
  welcome: 'Welcome', home: 'Home', giving: 'Giving', kids: 'Kids', profile: 'Profile', admin: 'Admin', settings: 'Settings', signOut: 'Sign out',
  notifications: 'Notifications', noNotifications: 'Nothing new.', markRead: 'Mark as read', openMenu: 'Open your menu',
  nextService: 'Next service', today: 'Today', tomorrow: 'Tomorrow', directions: 'Directions', serviceTimes: 'Service times',
  noServices: 'No services posted yet.', addServices: 'Add service times', upcomingEvents: 'Upcoming events', noEvents: 'No upcoming events.',
  seeAll: 'See all', events: 'Events', retry: 'Try again', loadError: 'We couldn’t load this.', forYou: 'For you',
  myFamily: 'My family', familyHint: 'The adults and children in your household.', addFamilyMember: 'Add a family member', noFamily: 'No one here yet. Add your children or your spouse.',
  child: 'A child', adult: 'Another adult', childName: 'Child’s full name', birthday: 'Birthday', allergies: 'Allergies (optional)', addChild: 'Add child',
  findAdult: 'Search by name', findHint: 'Type at least 3 letters. They’ll get a request and must accept it.', noMatch: 'No one by that name.', orInvite: 'Not here yet? Invite by email', sendInvite: 'Send invite',
  ask: 'Ask', relation: 'They are my', spouse: 'Spouse', parentRel: 'Parent', grandparent: 'Grandparent', guardian: 'Guardian', other: 'Other',
  waiting: 'Waiting for an answer', cancel: 'Cancel', accept: 'Accept', decline: 'Decline', wantsFamily: 'asked to add you to their family', you: 'you', manageKids: 'Children’s details',
};
const es: typeof en = {
  welcome: 'Bienvenido', home: 'Inicio', giving: 'Ofrendas', kids: 'Niños', profile: 'Perfil', admin: 'Administrar', settings: 'Ajustes', signOut: 'Cerrar sesión',
  notifications: 'Notificaciones', noNotifications: 'Nada nuevo.', markRead: 'Marcar como leído', openMenu: 'Abrir tu menú',
  nextService: 'Próximo servicio', today: 'Hoy', tomorrow: 'Mañana', directions: 'Cómo llegar', serviceTimes: 'Horarios de servicio',
  noServices: 'Aún no hay servicios publicados.', addServices: 'Agregar horarios', upcomingEvents: 'Próximos eventos', noEvents: 'No hay eventos próximos.',
  seeAll: 'Ver todos', events: 'Eventos', retry: 'Reintentar', loadError: 'No pudimos cargar esto.', forYou: 'Para ti',
  myFamily: 'Mi familia', familyHint: 'Los adultos y niños de tu hogar.', addFamilyMember: 'Agregar un familiar', noFamily: 'Aún no hay nadie. Agrega a tus hijos o a tu cónyuge.',
  child: 'Un niño', adult: 'Otro adulto', childName: 'Nombre completo del niño', birthday: 'Fecha de nacimiento', allergies: 'Alergias (opcional)', addChild: 'Agregar niño',
  findAdult: 'Buscar por nombre', findHint: 'Escribe al menos 3 letras. Recibirá una solicitud y debe aceptarla.', noMatch: 'Nadie con ese nombre.', orInvite: '¿Aún no está aquí? Invita por correo', sendInvite: 'Enviar invitación',
  ask: 'Pedir', relation: 'Es mi', spouse: 'Cónyuge', parentRel: 'Padre o madre', grandparent: 'Abuelo o abuela', guardian: 'Tutor', other: 'Otro',
  waiting: 'Esperando respuesta', cancel: 'Cancelar', accept: 'Aceptar', decline: 'Rechazar', wantsFamily: 'pidió agregarte a su familia', you: 'tú', manageKids: 'Datos de los niños',
};
export const locale = typeof navigator !== 'undefined' && /^es\b/i.test(navigator.language) ? 'es' : 'en';
export const t = locale === 'es' ? es : en;

/** "9:00 AM" from 'HH:MM', in the viewer's language. */
export const clock = (hm: string) => { const [h, m] = hm.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }); };
/** The weekday name for 0 (Sunday) to 6. */
export const dayLabel = (day: number, style: 'long' | 'short' = 'long') => new Date(2023, 0, 1 + day).toLocaleDateString(locale, { weekday: style });
/** The weekday (0-6), date and 'HH:MM' right now on a church's own clock. */
export function nowIn(timeZone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
