const { createOpeningHours, defaultHours } = require('./opening-hours');

const OWNER_ID = 'peterson-portes';
const BARBERS = [
  { id: OWNER_ID, name: 'Peterson Portes', role: 'Proprietário' },
  { id: 'david-damasceno', name: 'David Damasceno', role: 'Barbeiro' },
];

function davidHours() {
  return { days: defaultHours().days.map(day => ({ ...day, enabled: day.day >= 3 && day.day <= 6, open: '17:00', close: '21:00' })) };
}

function barberFor(id) { return BARBERS.find(barber => barber.id === id); }
function bookingWithBarber(booking) {
  const barber = barberFor(booking.barber_id || OWNER_ID) || barberFor(OWNER_ID);
  return { ...booking, barber_id: barber.id, barber_name: barber.name };
}

function createBarbers(pool, options) {
  const schedules = new Map([
    [OWNER_ID, createOpeningHours(pool, options)],
    ['david-damasceno', createOpeningHours(pool, { settingsKey: 'opening_hours_david_v1', lockKey: 'suprema:opening-hours:david', initialHours: davidHours() })],
  ]);
  async function init() { for (const schedule of schedules.values()) await schedule.init(); }
  async function list() {
    return Promise.all(BARBERS.map(async barber => ({ ...barber, opening_hours: await schedules.get(barber.id).get() })));
  }
  function schedule(id) { return schedules.get(id); }
  return { init, list, schedule };
}

module.exports = { OWNER_ID, BARBERS, barberFor, bookingWithBarber, davidHours, createBarbers };
