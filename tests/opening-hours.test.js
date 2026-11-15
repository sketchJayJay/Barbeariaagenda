const { test } = require('node:test');
const assert = require('node:assert/strict');
const { defaultHours, validateHours, hoursForDate, bookingHoursError, availableSlots } = require('../lib/opening-hours');

const clock = { today: '2026-11-14', minute: 0 };
const startTimes = (hours, date, duration = 40) => availableSlots(hours, date, duration, 20, [], clock).map(slot => slot.label);

test('domingo não oferece horários e rejeita uma tentativa de reserva direta', () => {
  const hours = defaultHours();
  assert.deepEqual(startTimes(hours, '2026-11-15'), []);
  assert.equal(bookingHoursError(hours, '2026-11-15', 13 * 60, 40, 20).code, 'closed_day');
  assert.equal(hoursForDate(hours, '2026-11-15').label, 'Domingo');
});

test('segunda começa às 13h e recusa horários anteriores', () => {
  const hours = defaultHours();
  assert.equal(startTimes(hours, '2026-11-16')[0], '13:00');
  assert.equal(bookingHoursError(hours, '2026-11-16', 12 * 60 + 40, 40, 20).code, 'outside_hours');
  assert.equal(bookingHoursError(hours, '2026-11-16', 13 * 60, 40, 20), null);
  assert.equal(bookingHoursError(hours, '2026-11-16', 13 * 60 + 10, 40, 20).code, 'invalid_time');
});

test('terça a sábado preservam o expediente anterior', () => {
  const hours = defaultHours();
  for (const date of ['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21']) {
    assert.equal(startTimes(hours, date)[0], '08:00');
    assert.equal(startTimes(hours, date).at(-1), '19:40');
  }
  assert.equal(startTimes(defaultHours('09:00', '18:00'), '2026-11-17')[0], '09:00');
});

test('o administrador pode abrir domingo, fechar outro dia e mudar o início e o fim', () => {
  const hours = defaultHours();
  Object.assign(hours.days[0], { enabled: true, open: '09:10', close: '11:10' });
  hours.days[2].enabled = false;
  Object.assign(hours.days[1], { open: '14:30', close: '17:00' });
  const saved = validateHours(hours);
  assert.equal(startTimes(saved, '2026-11-15')[0], '09:10');
  assert.equal(startTimes(saved, '2026-11-15').at(-1), '10:30');
  assert.equal(bookingHoursError(saved, '2026-11-15', 550, 40, 20), null);
  assert.deepEqual(startTimes(saved, '2026-11-17'), []);
  assert.equal(startTimes(saved, '2026-11-16')[0], '14:30');
  assert.equal(bookingHoursError(saved, '2026-11-16', 780, 40, 20).code, 'outside_hours');
});

test('o término precisa caber no expediente para serviços de todas as durações', () => {
  const hours = defaultHours();
  for (const duration of [20, 40, 50, 60]) {
    const slots = availableSlots(hours, '2026-11-16', duration, 20, [], clock);
    assert.ok(slots.length > 0);
    for (const slot of slots) {
      assert.ok(slot.value + duration <= 20 * 60 + 20);
      assert.equal(bookingHoursError(hours, '2026-11-16', slot.value, duration, 20), null);
    }
  }
  assert.equal(bookingHoursError(hours, '2026-11-16', 20 * 60, 20, 20), null);
  assert.equal(bookingHoursError(hours, '2026-11-16', 20 * 60, 40, 20).code, 'outside_hours');
});

test('horários novos continuam respeitando ocupação, serviços adjacentes e o relógio de São Paulo', () => {
  const hours = defaultHours();
  const busy = [{ start: 800, end: 840 }];
  const slots = availableSlots(hours, '2026-11-16', 40, 20, busy, { today: '2026-11-16', minute: 799 });
  assert.equal(slots[0].label, '14:00');
  assert.deepEqual(availableSlots(hours, '2026-11-16', 40, 20, [], { today: '2026-11-17', minute: 0 }), []);
});

test('configuração incompleta, dias repetidos e horários inválidos são recusados', () => {
  assert.throws(() => validateHours({ days: [] }), /sete dias/);
  const duplicate = defaultHours();
  duplicate.days[1].day = 0;
  assert.throws(() => validateHours(duplicate), /única vez/);
  for (const invalid of [null, '8:00', '24:00', '13:70', '25:00']) {
    const hours = defaultHours();
    hours.days[1].open = invalid;
    assert.throws(() => validateHours(hours), /horários válidos/);
  }
  const reversed = defaultHours();
  reversed.days[1].close = '12:00';
  assert.throws(() => validateHours(reversed), /encerramento/);
  const enabled = defaultHours();
  enabled.days[0].enabled = 'false';
  assert.throws(() => validateHours(enabled), /horários válidos/);
});
