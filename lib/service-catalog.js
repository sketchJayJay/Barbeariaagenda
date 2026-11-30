const DEFAULT_SERVICES = [
  { key: 'corte_sobrancelha', label: 'Corte + Sobrancelha', duration_min: 40, price_reais: 45 },
  { key: 'corte', label: 'Corte', duration_min: 40, price_reais: 40 },
  { key: 'corte_barba', label: 'Corte + Barba', duration_min: 50, price_reais: 50 },
  { key: 'corte_pigmentacao', label: 'Corte + Pigmentação', duration_min: 60, price_reais: 60 },
  { key: 'barba', label: 'Barba', duration_min: 20, price_reais: 20 },
  { key: 'corte_barba_pigmentacao', label: 'Corte + Barba + Pigmentação', duration_min: 60, price_reais: 70 },
];
const KEY = 'service_prices_v1';
const LOCK = 'suprema:service-prices';

function defaultPrices() {
  return { services: DEFAULT_SERVICES.map(service => ({ key: service.key, price_cents: Math.round(service.price_reais * 100) })) };
}

function validatePrices(value) {
  if (!value || !Array.isArray(value.services) || value.services.length !== DEFAULT_SERVICES.length) {
    throw new Error('Informe o preço dos seis serviços.');
  }
  const seen = new Set();
  for (const service of value.services) {
    if (!service || !DEFAULT_SERVICES.some(item => item.key === service.key) || seen.has(service.key)) {
      throw new Error('Informe cada serviço uma única vez.');
    }
    if (!Number.isInteger(service.price_cents) || service.price_cents < 0 || service.price_cents > 999999) {
      throw new Error('Informe valores entre R$ 0,00 e R$ 9.999,99, com até duas casas decimais.');
    }
    seen.add(service.key);
  }
  return { services: DEFAULT_SERVICES.map(service => ({
    key: service.key, price_cents: value.services.find(item => item.key === service.key).price_cents,
  })) };
}

function servicesFromPrices(prices) {
  const { services } = validatePrices(prices);
  return DEFAULT_SERVICES.map(service => {
    const price = services.find(item => item.key === service.key).price_cents;
    return { ...service, price_cents: price, price_reais: price / 100 };
  });
}

function createServiceCatalog(pool) {
  async function init() {
    await pool.query(`INSERT INTO suprema_settings(key,value) VALUES($1,$2::jsonb)
      ON CONFLICT(key) DO NOTHING`, [KEY, JSON.stringify(defaultPrices())]);
  }
  async function get(client = pool) {
    const result = await client.query('SELECT value FROM suprema_settings WHERE key=$1', [KEY]);
    if (!result.rows[0]) throw new Error('A tabela de serviços não foi configurada.');
    return servicesFromPrices(result.rows[0].value);
  }
  async function lockForBooking(client) {
    await client.query('SELECT pg_advisory_xact_lock_shared(hashtext($1))', [LOCK]);
  }
  async function save(value) {
    const prices = validatePrices(value);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [LOCK]);
      await client.query(`INSERT INTO suprema_settings(key,value) VALUES($1,$2::jsonb)
        ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value, updated_at=NOW()`, [KEY, JSON.stringify(prices)]);
      await client.query('COMMIT');
      return servicesFromPrices(prices);
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch {}
      throw error;
    } finally { client.release(); }
  }
  return { init, get, save, lockForBooking };
}

module.exports = { DEFAULT_SERVICES, defaultPrices, validatePrices, servicesFromPrices, createServiceCatalog };
