const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bookingClock, isFutureStart } = require('../lib/booking-time');

test('a data e o relógio da agenda seguem São Paulo, mesmo quando UTC já virou o dia', () => {
  assert.deepEqual(bookingClock(new Date('2026-11-04T01:30:00Z')), { today: '2026-11-03', minute: 22 * 60 + 30 });
  assert.deepEqual(bookingClock(new Date('2026-11-04T03:00:00Z')), { today: '2026-11-04', minute: 0 });
});

test('hoje aceita horários futuros e recusa o minuto atual e os horários que passaram', () => {
  const clock = bookingClock(new Date('2026-11-03T17:20:45Z'));
  assert.equal(isFutureStart('2026-11-03', 14 * 60, clock), false);
  assert.equal(isFutureStart('2026-11-03', 14 * 60 + 20, clock), false);
  assert.equal(isFutureStart('2026-11-03', 14 * 60 + 40, clock), true);
});

test('a regra de horário de hoje não elimina horários de amanhã nem libera datas passadas', () => {
  const clock = bookingClock(new Date('2026-11-03T23:59:00Z'));
  assert.equal(isFutureStart('2026-11-04', 8 * 60, clock), true);
  assert.equal(isFutureStart('2026-11-02', 20 * 60, clock), false);
});
