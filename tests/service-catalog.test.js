const { test } = require('node:test');
const assert = require('node:assert/strict');
const { defaultPrices, validatePrices, servicesFromPrices } = require('../lib/service-catalog');

test('a tabela atualizada mantém barba e corte com barba nos valores anteriores', () => {
  const prices = Object.fromEntries(servicesFromPrices(defaultPrices()).map(service => [service.key, service.price_reais]));
  assert.deepEqual(prices, { corte_sobrancelha:45, corte:40, corte_barba:50, corte_pigmentacao:60, barba:20, corte_barba_pigmentacao:70 });
});

test('preços editados aceitam centavos e mantêm as durações e os nomes dos serviços', () => {
  const edited = defaultPrices();
  edited.services.find(service => service.key === 'corte').price_cents = 4750;
  const corte = servicesFromPrices(edited).find(service => service.key === 'corte');
  assert.equal(corte.price_reais, 47.5);
  assert.equal(corte.price_cents, 4750);
  assert.equal(corte.duration_min, 40);
  assert.equal(corte.label, 'Corte');
});

test('recusa preços negativos, incompletos, não numéricos ou serviços duplicados', () => {
  assert.throws(() => validatePrices({ services:[] }), /seis serviços/);
  for (const invalid of [-1, 1.5, null, '4000', Infinity, NaN, 1000000]) {
    const prices = defaultPrices();
    prices.services[0].price_cents = invalid;
    assert.throws(() => validatePrices(prices), /valores entre/);
  }
  const duplicate = defaultPrices();
  duplicate.services[1].key = duplicate.services[0].key;
  assert.throws(() => validatePrices(duplicate), /única vez/);
});
