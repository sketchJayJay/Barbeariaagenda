const { test } = require('node:test');
const assert = require('node:assert/strict');
const { BARBERS, OWNER_ID, bookingWithBarber, davidHours } = require('../lib/barbers');
const { availableSlots, bookingHoursError } = require('../lib/opening-hours');

test('os profissionais são Peterson Portes e David Damasceno; o legado pertence ao Peterson', () => {
  assert.deepEqual(BARBERS.map(barber => barber.name), ['Peterson Portes', 'David Damasceno']);
  assert.equal(bookingWithBarber({ id:1 }).barber_id, OWNER_ID);
  assert.equal(bookingWithBarber({ id:2, barber_id:'david-damasceno' }).barber_name, 'David Damasceno');
});

test('David atende somente de quarta a sábado, a partir das 17h, encerrando às 21h', () => {
  const hours = davidHours(), clock = { today:'2026-11-30', minute:0 };
  for (const date of ['2027-01-03','2027-01-04','2027-01-05']) {
    assert.deepEqual(availableSlots(hours, date, 40, 20, [], clock), []);
    assert.equal(bookingHoursError(hours, date, 1020, 40, 20).code, 'closed_day');
  }
  for (const date of ['2027-01-06','2027-01-07','2027-01-08','2027-01-09']) {
    const slots = availableSlots(hours, date, 40, 20, [], clock);
    assert.equal(slots[0].label, '17:00');
    assert.equal(slots.at(-1).label, '20:20');
    assert.equal(bookingHoursError(hours, date, 1000, 40, 20).code, 'outside_hours');
    assert.equal(bookingHoursError(hours, date, 1240, 40, 20).code, 'outside_hours');
  }
});

test('todos os serviços de David terminam dentro do expediente, respeitando conflitos', () => {
  for (const duration of [20,40,50,60]) {
    const slots = availableSlots(davidHours(), '2027-01-06', duration, 20, [{ start:1020, end:1060 }], { today:'2026-11-30', minute:0 });
    assert.ok(slots.length > 0);
    for (const slot of slots) {
      assert.ok(slot.value >= 1060);
      assert.ok(slot.value + duration <= 1260);
    }
  }
});
