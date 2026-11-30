const { isFutureStart } = require('./booking-time');

const DAY_LABELS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const SETTINGS_KEY = 'opening_hours_v1';
const LOCK_KEY = 'suprema:opening-hours';

function minuteOf(time) {
  if (typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

function timeOf(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

function validateHours(value) {
  if (!value || !Array.isArray(value.days) || value.days.length !== 7) {
    throw new Error('Configure os sete dias da semana.');
  }
  const seen = new Set();
  const days = value.days.map(day => {
    if (!day || !Number.isInteger(day.day) || day.day < 0 || day.day > 6 || seen.has(day.day)) {
      throw new Error('Cada dia da semana deve aparecer uma única vez.');
    }
    seen.add(day.day);
    const open = minuteOf(day.open), close = minuteOf(day.close);
    if (typeof day.enabled !== 'boolean' || open === null || close === null || close <= open) {
      throw new Error(`${DAY_LABELS[day.day]}: informe horários válidos, com o encerramento depois da abertura.`);
    }
    return { day: day.day, label: DAY_LABELS[day.day], enabled: day.enabled, open: day.open, close: day.close };
  });
  return { days: days.sort((a, b) => a.day - b.day) };
}

function defaultHours(open = '08:00', close = '20:20') {
  return validateHours({ days: DAY_LABELS.map((label, day) => ({
    day, enabled: day !== 0, open: day === 1 ? '13:00' : open, close,
  })) });
}

function hoursForDate(hours, date) {
  // A data da reserva é um dia civil de São Paulo, independente do fuso do servidor.
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return hours.days.find(item => item.day === day);
}

function bookingHoursError(hours, date, start, duration, step) {
  const day = hoursForDate(hours, date);
  if (!day || !day.enabled) return { code: 'closed_day', error: 'A barbearia está fechada nessa data. Escolha outro dia para agendar seu horário.' };
  const open = minuteOf(day.open), close = minuteOf(day.close);
  if (!Number.isInteger(start) || start < open || start + duration > close) {
    return { code: 'outside_hours', error: `Nessa data, o horário de funcionamento é das ${day.open} às ${day.close}. O serviço precisa terminar até o encerramento.` };
  }
  if ((start - open) % step !== 0) return { code: 'invalid_time', error: 'Horário inválido. Escolha uma das opções disponíveis.' };
  return null;
}

function availableSlots(hours, date, duration, step, busy = [], clock) {
  const day = hoursForDate(hours, date);
  if (!day?.enabled) return [];
  const slots = [], close = minuteOf(day.close);
  for (let start = minuteOf(day.open); start + duration <= close; start += step) {
    const conflict = busy.some(item => start < item.end && start + duration > item.start);
    if (!conflict && isFutureStart(date, start, clock)) slots.push({ value: start, label: timeOf(start) });
  }
  return slots;
}

function createOpeningHours(pool, { open, close, settingsKey = SETTINGS_KEY, lockKey = LOCK_KEY, initialHours } = {}) {
  async function init() {
    await pool.query(`CREATE TABLE IF NOT EXISTS suprema_settings (
      key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await pool.query(`INSERT INTO suprema_settings(key,value) VALUES($1,$2::jsonb)
      ON CONFLICT(key) DO NOTHING`, [settingsKey, JSON.stringify(initialHours ? validateHours(initialHours) : defaultHours(open, close))]);
  }

  async function get(client = pool) {
    const result = await client.query('SELECT value FROM suprema_settings WHERE key=$1', [settingsKey]);
    if (!result.rows[0]) throw new Error('Os horários de atendimento não foram configurados.');
    return validateHours(result.rows[0].value);
  }

  async function lockForBooking(client) {
    // Reservas podem correr em paralelo; salvar o expediente aguarda as confirmações em andamento.
    await client.query('SELECT pg_advisory_xact_lock_shared(hashtext($1))', [lockKey]);
  }

  async function save(value) {
    const hours = validateHours(value);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [lockKey]);
      await client.query(`INSERT INTO suprema_settings(key,value) VALUES($1,$2::jsonb)
        ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value, updated_at=NOW()`, [settingsKey, JSON.stringify(hours)]);
      await client.query('COMMIT');
      return hours;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch {}
      throw error;
    } finally {
      client.release();
    }
  }

  return { init, get, save, lockForBooking };
}

module.exports = { defaultHours, validateHours, hoursForDate, bookingHoursError, availableSlots, createOpeningHours };
