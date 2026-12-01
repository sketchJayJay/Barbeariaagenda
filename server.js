const express = require("express");
const path = require("path");
const crypto = require("crypto");
const { Pool } = require("pg");
const { createWhatsApp } = require("./lib/whatsapp");
const { bookingClock, isFutureStart } = require("./lib/booking-time");
const { validateHours, hoursForDate, bookingHoursError, availableSlots } = require('./lib/opening-hours');
const { DEFAULT_SERVICES: SERVICES, validatePrices, createServiceCatalog } = require('./lib/service-catalog');
const { OWNER_ID, barberFor, bookingWithBarber, createBarbers } = require('./lib/barbers');
let serviceCatalog;
let barbers;
let whatsapp;
let openingHours;

const app = express();

app.use('/api', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// ---- Config ----
const PORT = Number(process.env.PORT || 3000);
const DATABASE_URL = process.env.DATABASE_URL || "";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const FINANCE_PASSWORD = process.env.FINANCE_PASSWORD || ADMIN_PASSWORD || "";
const OWNER_WHATSAPP = (process.env.OWNER_WHATSAPP || "5532998195165").replace(/\D/g, "");
const TZ = process.env.TZ || "America/Sao_Paulo";

// Horário de funcionamento e passo da agenda
const OPEN_MIN = parseHHMM(process.env.OPEN_TIME || "08:00", 8 * 60);
const CLOSE_MIN = parseHHMM(process.env.CLOSE_TIME || "20:20", 20 * 60 + 20);
const SLOT_STEP = Math.max(5, Math.min(120, Number(process.env.SLOT_STEP_MIN || 20) || 20));



let pool = null;

function getPool() {
  if (!pool) {
    if (!DATABASE_URL) throw new Error("FALTOU DATABASE_URL");
    const useSSL = String(process.env.PGSSL || "").toLowerCase() === "true";
    pool = new Pool({
      connectionString: DATABASE_URL,
      ssl: useSSL ? { rejectUnauthorized: false } : undefined,
    });
  }
  return pool;
}

function parseHHMM(value, fallback) {
  const m = String(value || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallback;
  return hh * 60 + mm;
}

function toHHMM(min) {
  const h = String(Math.floor(min / 60)).padStart(2, "0");
  const m = String(min % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function normalizeWa(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) return digits;
  if (digits.length === 10 || digits.length === 11) return "55" + digits;
  return digits;
}

function cleanPhone(phone) {
  return normalizeWa(phone);
}

function genTicket() {
  return `BS-${crypto.randomBytes(4).toString("hex").toUpperCase().slice(0, 6)}`;
}

function nowInSaoPaulo() {
  return new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
}

function formatISODateLocal(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toBRDate(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(iso || "");
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function formatPhoneBR(raw) {
  const dig = String(raw || "").replace(/\D/g, "");
  if (dig.length === 11) return `(${dig.slice(0,2)}) ${dig.slice(2,7)}-${dig.slice(7)}`;
  if (dig.length === 10) return `(${dig.slice(0,2)}) ${dig.slice(2,6)}-${dig.slice(6)}`;
  if (dig.startsWith("55")) return formatPhoneBR(dig.slice(2));
  return raw ? String(raw) : "Não informado";
}

function buildOwnerMessageServer(b) {
  const phoneText = b.phone ? formatPhoneBR(b.phone) : "Não informado";
  return `✅ Novo agendamento confirmado - Barbearia Suprema
Ticket: ${b.ticket}
Cliente: ${b.name}
Telefone: ${phoneText}
Data: ${toBRDate(b.date)}
Horário: ${b.start} às ${b.end}
Serviço: ${b.service_label}
Valor: R$ ${b.price_reais}`;
}

function buildExistingBookingError(b) {
  if (!b) return "Esse cliente já possui um agendamento ativo. Consulte em Meus agendamentos.";
  const start = b.start_min === null ? "--:--" : toHHMM(Number(b.start_min));
  const service = b.service_label || "serviço";
  return `Você já tem uma reserva: ${service} em ${toBRDate(b.date)} às ${start}. Consulte em Meus horários. Para remarcar, fale com a barbearia.`;
}

// Hoje fica disponível, respeitando os horários que ainda não começaram em São Paulo.
function minAllowedBookingDateISO() {
  return bookingClock().today;
}

function parseISODate(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const result = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return formatISODateLocal(result) === iso ? result : null;
}

function addDaysISO(iso, days) {
  const d = parseISODate(iso);
  if (!d) return iso;
  d.setDate(d.getDate() + days);
  return formatISODateLocal(d);
}

function monthLastDay(year, month0) {
  return new Date(year, month0 + 1, 0);
}

async function safeQuery(sql, params = []) {
  try {
    return await getPool().query(sql, params);
  } catch (e) {
    console.log("[DB migration warning]", e.message);
    return null;
  }
}

async function initDb() {
  const p = getPool();

  await p.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id SERIAL PRIMARY KEY,
      ticket TEXT,
      ticket_code TEXT,
      name TEXT,
      phone TEXT,
      service_key TEXT,
      service_label TEXT,
      duration_min INT,
      price INT,
      price_cents INT,
      date TEXT,
      start_min INT,
      end_min INT,
      status TEXT DEFAULT 'active',
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS customers (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      phone_e164 TEXT NOT NULL UNIQUE,
      birth_date TEXT,
      marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS finance (
      id SERIAL PRIMARY KEY,
      kind TEXT NOT NULL,
      amount_cents INT NOT NULL,
      description TEXT NOT NULL,
      note TEXT,
      date TEXT NOT NULL,
      method TEXT,
      category TEXT,
      booking_id INT,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);

  // Colunas para bases antigas, sem apagar nada.
  const alters = [
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ticket TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ticket_code TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS name TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS phone TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS service_key TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS service_label TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS duration_min INT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS price INT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS price_cents INT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS date TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS start_min INT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS end_min INT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS status TEXT`,
    `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS created_at TIMESTAMP`,
    `ALTER TABLE finance ADD COLUMN IF NOT EXISTS note TEXT`,
    `ALTER TABLE finance ADD COLUMN IF NOT EXISTS method TEXT`,
    `ALTER TABLE finance ADD COLUMN IF NOT EXISTS category TEXT`,
    `ALTER TABLE finance ADD COLUMN IF NOT EXISTS booking_id INT`,
  ];
  for (const q of alters) await safeQuery(q);

  await safeQuery(`UPDATE bookings SET status='active' WHERE status IS NULL`);
  await safeQuery(`UPDATE bookings SET created_at=NOW() WHERE created_at IS NULL`);
  await safeQuery(`UPDATE bookings SET ticket=COALESCE(ticket, ticket_code, 'BS-LEGACY-' || id::text) WHERE ticket IS NULL`);
  await safeQuery(`UPDATE bookings SET ticket_code=COALESCE(ticket_code, ticket, 'BS-LEGACY-' || id::text) WHERE ticket_code IS NULL`);
  await safeQuery(`UPDATE bookings SET price_cents = price * 100 WHERE price_cents IS NULL AND price IS NOT NULL`);
  await safeQuery(`UPDATE bookings SET price = ROUND(price_cents / 100.0) WHERE price IS NULL AND price_cents IS NOT NULL`);
  await safeQuery(`UPDATE bookings SET price = 0 WHERE price IS NULL`);

  // Compatibilidade com schemas antigos que tinham start_time/end_time ou start_ts/end_ts.
  await safeQuery(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bookings' AND column_name='start_time') THEN
        UPDATE bookings
        SET start_min = (split_part(start_time::text, ':', 1)::int * 60 + split_part(start_time::text, ':', 2)::int)
        WHERE start_min IS NULL AND start_time IS NOT NULL AND start_time::text ~ '^\\d{1,2}:\\d{2}';
      END IF;

      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bookings' AND column_name='end_time') THEN
        UPDATE bookings
        SET end_min = (split_part(end_time::text, ':', 1)::int * 60 + split_part(end_time::text, ':', 2)::int)
        WHERE end_min IS NULL AND end_time IS NOT NULL AND end_time::text ~ '^\\d{1,2}:\\d{2}';
      END IF;

      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bookings' AND column_name='start_ts') THEN
        UPDATE bookings
        SET start_min = (EXTRACT(HOUR FROM start_ts)::int * 60 + EXTRACT(MINUTE FROM start_ts)::int)
        WHERE start_min IS NULL AND start_ts IS NOT NULL;
      END IF;

      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bookings' AND column_name='end_ts') THEN
        UPDATE bookings
        SET end_min = (EXTRACT(HOUR FROM end_ts)::int * 60 + EXTRACT(MINUTE FROM end_ts)::int)
        WHERE end_min IS NULL AND end_ts IS NOT NULL;
      END IF;

      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bookings' AND column_name='duration') THEN
        UPDATE bookings SET duration_min = duration WHERE duration_min IS NULL AND duration IS NOT NULL;
      END IF;
    END $$;
  `);

  // Migração compatível com nomes antigos de colunas; nunca limpa as tabelas.
  await p.query('CREATE TABLE IF NOT EXISTS suprema_migrations(name TEXT PRIMARY KEY,applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
  await safeQuery(`DO $$ BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('suprema:finance-migration'));
    IF NOT EXISTS(SELECT 1 FROM suprema_migrations WHERE name='finance_entries_v6') AND to_regclass('public.finance_entries') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM finance LIMIT 1) THEN
      EXECUTE $migration$
        INSERT INTO finance(kind,amount_cents,description,note,date,created_at)
        SELECT COALESCE(j->>'kind',j->>'type'),
          COALESCE((j->>'amount_cents')::int,ROUND((j->>'amount')::numeric*100)::int),
          COALESCE(j->>'label',j->>'description','Movimento'),j->>'note',j->>'date',
          COALESCE((j->>'created_at')::timestamp,NOW())
        FROM (SELECT to_jsonb(f) AS j FROM finance_entries f) old
      $migration$;
    END IF;
    INSERT INTO suprema_migrations(name) VALUES('finance_entries_v6') ON CONFLICT(name) DO NOTHING;
  END $$`);

  await safeQuery(`CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(date)`);
  await safeQuery(`CREATE INDEX IF NOT EXISTS idx_bookings_date_start ON bookings(date, start_min)`);
  await safeQuery(`CREATE INDEX IF NOT EXISTS idx_customers_birth ON customers(birth_date)`);
  await safeQuery(`CREATE INDEX IF NOT EXISTS idx_finance_date ON finance(date)`);
  await safeQuery(`CREATE INDEX IF NOT EXISTS idx_finance_booking ON finance(booking_id)`);
  await p.query("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS barber_id TEXT NOT NULL DEFAULT 'peterson-portes'");
  await p.query('CREATE INDEX IF NOT EXISTS idx_bookings_barber_date ON bookings(barber_id,date,start_min)');
  await p.query('ALTER TABLE bookings ADD COLUMN IF NOT EXISTS request_key TEXT');
  await p.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_booking_request_key ON bookings(request_key) WHERE request_key IS NOT NULL');
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  cookieHeader.split(";").forEach(part => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    try { out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim()); } catch {}
  });
  return out;
}

function sign(payload, secret) {
  return crypto.createHmac("sha256", secret || "default").update(payload).digest("base64url");
}

function makeToken(secret) {
  const payload = JSON.stringify({ t: Date.now(), r: crypto.randomBytes(4).toString("hex") });
  const payloadB64 = Buffer.from(payload, "utf8").toString("base64url");
  return `${payloadB64}.${sign(payloadB64, secret)}`;
}

function verifyToken(token, secret) {
  if (!token || !secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  const expected = sign(payloadB64, secret);
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    return payload.t && (Date.now() - payload.t) < 7 * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function adminAuth(req, res, next) {
  const cookies = parseCookies(req.headers.cookie || "");
  if (verifyToken(cookies.admin_session, ADMIN_PASSWORD)) return next();
  return res.status(401).json({ ok: false, error: "unauthorized" });
}

function financeAuth(req, res, next) {
  const cookies = parseCookies(req.headers.cookie || "");
  const headerToken = req.headers["x-finance-token"];
  if (verifyToken(cookies.finance_session, FINANCE_PASSWORD)) return next();
  if (verifyToken(headerToken, FINANCE_PASSWORD)) return next();
  return res.status(401).json({ ok: false, error: "unauthorized" });
}

function buildFinanceRange(query) {
  const range = String(query.range || "day");
  const today = formatISODateLocal(nowInSaoPaulo());

  if (range === "month") {
    const month = String(query.month || today.slice(0, 7));
    const m = month.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    return { range, from: `${m[1]}-${m[2]}-01`, to: formatISODateLocal(monthLastDay(y, mo)) };
  }

  const date = String(query.date || today);
  if (!parseISODate(date)) return null;

  if (range === "week") {
    const d = parseISODate(date);
    if (!d) return null;
    const day = d.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diffToMon);
    const from = formatISODateLocal(d);
    const end = new Date(d);
    end.setDate(d.getDate() + 6);
    return { range, from, to: formatISODateLocal(end) };
  }

  return { range: "day", from: date, to: date };
}

async function addFinanceFromBooking(client, bookingId) {
  const { rows } = await client.query(
    `SELECT id, ticket, name, service_label, date, start_min, price_cents
     FROM bookings WHERE id=$1`,
    [bookingId]
  );
  const b = rows[0];
  if (!b) return;
  const amount = Number(b.price_cents || 0);
  if (amount <= 0) return;

  await client.query(
    `INSERT INTO finance (kind, amount_cents, description, note, date, method, category, booking_id)
     SELECT 'in', $1, $2, $3, $4, '', 'Agendamento', $5
     WHERE NOT EXISTS (SELECT 1 FROM finance WHERE booking_id=$5 AND kind='in')`,
    [
      amount,
      `Serviço finalizado: ${b.service_label || 'Agendamento'}`,
      `Ticket ${b.ticket || ''} - Cliente ${b.name || ''} - ${toHHMM(Number(b.start_min || 0))}`,
      b.date,
      b.id,
    ]
  );
}

// ---- API pública ----
app.get("/api/health", async (req, res) => {
  try {
    const r = await getPool().query("SELECT 1 AS ok");
    res.json({ ok: true, version: "13.2.0", db: r.rows[0].ok, tz: TZ, open: toHHMM(OPEN_MIN), close: toHHMM(CLOSE_MIN), opening_hours: await openingHours.get() });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get("/api/services", async (req, res, next) => {
  try {
    const config = await whatsapp.config();
    const clock = bookingClock();
    const hours = await openingHours.get();
    res.json({ok:true, owner_whatsapp:config.owner_whatsapp,
      notification_mode:config.enabled ? 'automatic' : 'manual', notification_target:'customer', min_date:clock.today,
      today:clock.today, current_minute:clock.minute, open:toHHMM(OPEN_MIN),close:toHHMM(CLOSE_MIN),
      opening_hours:hours, slot_step_min:SLOT_STEP,
      services:await serviceCatalog.get(), barbers:await barbers.list()});
  } catch(e) { next(e); }
});

app.get("/api/customers/lookup", async (req, res) => {
  try {
    const phone = String(req.query.phone || "").trim();
    const digits = phone.replace(/\D/g, "");
    if (!/^(?:55)?\d{10,11}$/.test(digits)) return res.status(400).json({ ok: false, error: "Informe seu WhatsApp com DDD." });

    const phoneE164 = cleanPhone(phone);
    const { rows } = await getPool().query(
      `SELECT id, name, phone_e164, birth_date, marketing_opt_in, created_at
       FROM customers
       WHERE phone_e164=$1
       LIMIT 1`,
      [phoneE164]
    );

    if (!rows[0]) return res.json({ ok: true, found: false });

    res.json({
      ok: true,
      found: true,
      customer: {
        id: rows[0].id,
        name: rows[0].name || "",
        phone: rows[0].phone_e164 || phoneE164,
        phone_br: formatPhoneBR(rows[0].phone_e164 || phoneE164),
        birth_date: rows[0].birth_date || "",
        marketing_opt_in: Boolean(rows[0].marketing_opt_in),
      },
    });
  } catch (e) {
    console.error("customer lookup error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});


app.get("/api/customers/bookings", async (req, res) => {
  try {
    const phone = String(req.query.phone || "").trim();
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) return res.status(400).json({ ok: false, error: "Informe o WhatsApp cadastrado com DDD." });

    const phoneE164 = cleanPhone(phone);
    const variants = Array.from(new Set([
      digits,
      phoneE164,
      phoneE164.startsWith("55") ? phoneE164.slice(2) : "",
    ].filter(Boolean)));
    const today = formatISODateLocal(nowInSaoPaulo());

    const { rows } = await getPool().query(
      `SELECT id,
              COALESCE(ticket, ticket_code) AS ticket,
              name, phone, service_label, duration_min,
              COALESCE(price_cents, ROUND(COALESCE(price, 0) * 100)::int) AS price_cents,
              date, start_min, end_min, status, created_at, barber_id
       FROM bookings
       WHERE regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') = ANY($1)
         AND date >= $2
         AND status = 'active'
       ORDER BY date ASC, start_min ASC
       LIMIT 10`,
      [variants, today]
    );

    res.json({ ok: true, bookings: rows.map(r => ({
      id: r.id,
      ticket: r.ticket || "",
      name: r.name || "",
      phone: r.phone || "",
      barber_id: r.barber_id,
      barber_name: barberFor(r.barber_id).name,
      service_label: r.service_label || "Serviço",
      duration_min: Number(r.duration_min || 0),
      price_reais: (Number(r.price_cents || 0) / 100).toFixed(2),
      date: r.date,
      date_br: toBRDate(r.date),
      start: r.start_min === null ? "--:--" : toHHMM(Number(r.start_min)),
      end: r.end_min === null ? "--:--" : toHHMM(Number(r.end_min)),
      status: r.status || "active",
    })) });
  } catch (e) {
    console.error("customer bookings error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

app.get("/api/slots", async (req, res) => {
  try {
    const date = String(req.query.date || "");
    const serviceKey = String(req.query.service || "");
    const barber = barberFor(String(req.query.barber || ''));
    if (!barber) return res.status(400).json({ok:false,error:'Escolha o barbeiro para consultar os horários.'});
    const svc = SERVICES.find(s => s.key === serviceKey);

    if (!parseISODate(date)) return res.status(400).json({ ok: false, error: "Data inválida." });
    if (!svc) return res.status(400).json({ ok: false, error: "service inválido" });
    const hours = await barbers.schedule(barber.id).get();
    const day = hoursForDate(hours, date);
    const clock = bookingClock();
    if (date < clock.today || !day.enabled) return res.json({ ok: true, date, today:clock.today, min_date:clock.today, current_minute:clock.minute, barber_id:barber.id, day_hours:day, opening_hours:hours, slots: [] });

    const { rows } = await getPool().query(
      `SELECT start_min, end_min FROM bookings WHERE date=$1 AND barber_id=$2 AND status IN ('active','done') ORDER BY start_min`,
      [date, barber.id]
    );
    const busy = rows
      .filter(r => r.start_min !== null && r.end_min !== null)
      .map(r => ({ start: Number(r.start_min), end: Number(r.end_min) }));

    const currentClock = bookingClock();
    const slots = availableSlots(hours, date, svc.duration_min, SLOT_STEP, busy, currentClock);
    res.json({ ok: true, date, today:currentClock.today, min_date:currentClock.today, current_minute:currentClock.minute, barber_id:barber.id, day_hours:day, opening_hours:hours, slots });
  } catch (e) {
    console.error("slots error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

app.post("/api/bookings", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const phone = String(req.body.phone || "").trim();
  const date = String(req.body.date || "").trim();
  const serviceKey = String(req.body.service_key || "").trim();
  const startMin = Number(req.body.start_min);
  const marketingOptIn = Boolean(req.body.marketing_opt_in);
  const birthDate = String(req.body.birth_date || "").trim();
  let svc = SERVICES.find(s => s.key === serviceKey);
  const barber = barberFor(String(req.body.barber_id || ''));
  if (!barber) return res.status(400).json({ok:false,error:'Escolha o barbeiro. Se a página estava aberta, recarregue para atualizar.'});

  if (!name || name.length < 2 || name.length > 100) return res.status(400).json({ ok: false, error: "Nome inválido" });
  const phoneDigits = phone.replace(/\D/g, "");
  if (!/^(?:55)?\d{10,11}$/.test(phoneDigits)) return res.status(400).json({ ok: false, error: "Informe seu WhatsApp com DDD para confirmar a reserva." });
  if (marketingOptIn && !phone) return res.status(400).json({ ok: false, error: "Para receber promoções, informe o WhatsApp." });
  if (!parseISODate(date)) return res.status(400).json({ ok: false, error: "Data inválida" });
  if (date < minAllowedBookingDateISO()) return res.status(400).json({ ok: false, error: "Não é possível agendar para uma data passada." });
  if (!svc) return res.status(400).json({ ok: false, error: "Serviço inválido" });
  if (!Number.isInteger(startMin) || req.body.start_min === "" || req.body.start_min == null) return res.status(400).json({ ok: false, error: "Horário inválido" });
  if (birthDate && (!parseISODate(birthDate) || birthDate > formatISODateLocal(nowInSaoPaulo()))) return res.status(400).json({ ok: false, error: "Data de nascimento inválida" });

  const endMin = startMin + svc.duration_min;

  const ticket = genTicket();
  const requestKey = /^[a-zA-Z0-9-]{8,80}$/.test(String(req.body.request_key || '')) ? req.body.request_key : null;
  let client;
  try {
    client = await getPool().connect();
    await client.query("BEGIN");
    if (requestKey) {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['request:'+requestKey]);
      const previous = await client.query('SELECT * FROM bookings WHERE request_key=$1', [requestKey]);
      if (previous.rows[0]) {
        const r=previous.rows[0];
        const notice=await client.query("SELECT id,status,provider,event FROM whatsapp_notifications WHERE booking_id=$1 AND event='booking.customer_confirmation'",[r.id]);
        await client.query('COMMIT');
        return res.json({ok:true,booking:{...bookingWithBarber(r),start:toHHMM(r.start_min),end:toHHMM(r.end_min),price_reais:Number(r.price_cents)/100},notification:notice.rows[0]||{status:'manual'}});
      }
    }
    await serviceCatalog.lockForBooking(client);
    const currentServices = await serviceCatalog.get(client);
    svc = currentServices.find(service => service.key === serviceKey);
    const priceCents = svc.price_cents;
    if (!Number.isInteger(req.body.expected_price_cents) || req.body.expected_price_cents !== priceCents) {
      await client.query('ROLLBACK');
      return res.status(409).json({ok:false,code:'price_changed',services:currentServices,error:'Confira o valor atualizado do serviço antes de confirmar. Se a página estava aberta, recarregue para atualizar a tabela.'});
    }
    // Lê o expediente atual sob trava, inclusive quando o cliente deixou a página aberta.
    await barbers.schedule(barber.id).lockForBooking(client);
    const hoursError = bookingHoursError(await barbers.schedule(barber.id).get(client), date, startMin, svc.duration_min, SLOT_STEP);
    if (hoursError) {
      await client.query('ROLLBACK');
      return res.status(400).json({ ok: false, ...hoursError });
    }
    // Serializa reservas do mesmo cliente e do mesmo dia, inclusive entre réplicas.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['customer:'+(phone ? cleanPhone(phone) : name.toLowerCase())]);
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['day:'+date]);

    // Revalida após esperar a trava: um horário pode ter começado durante a confirmação.
    if (!isFutureStart(date, startMin)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ok:false, code:'time_passed', error:'Esse horário já passou. Escolha um dos próximos horários disponíveis.'});
    }

    // Não permite que o mesmo cliente tenha dois agendamentos ativos ao mesmo tempo.
    // Com WhatsApp, a validação usa o número normalizado para pegar cadastros antigos e novos.
    // Sem WhatsApp, bloqueia por nome exato apenas nos agendamentos rápidos sem telefone.
    let existingBooking = null;
    if (phone) {
      const phoneE164 = cleanPhone(phone);
      const variants = Array.from(new Set([
        phoneDigits,
        phoneE164,
        phoneE164.startsWith("55") ? phoneE164.slice(2) : "",
      ].filter(Boolean)));

      const existing = await client.query(
        `SELECT id, COALESCE(ticket, ticket_code) AS ticket, service_label, date, start_min, end_min
         FROM bookings
         WHERE status='active'
           AND date >= $1
           AND regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') = ANY($2)
         ORDER BY date ASC, start_min ASC
         LIMIT 1`,
        [formatISODateLocal(nowInSaoPaulo()), variants]
      );
      existingBooking = existing.rows[0] || null;
    } else {
      const existing = await client.query(
        `SELECT id, COALESCE(ticket, ticket_code) AS ticket, service_label, date, start_min, end_min
         FROM bookings
         WHERE status='active'
           AND date >= $1
           AND COALESCE(regexp_replace(phone, '[^0-9]', '', 'g'), '') = ''
           AND lower(trim(name)) = lower(trim($2))
         ORDER BY date ASC, start_min ASC
         LIMIT 1`,
        [formatISODateLocal(nowInSaoPaulo()), name]
      );
      existingBooking = existing.rows[0] || null;
    }

    if (existingBooking) {
      await client?.query("ROLLBACK");
      return res.status(409).json({
        ok: false,
        code: "customer_already_has_booking",
        error: buildExistingBookingError(existingBooking),
        existing_booking: {
          id: existingBooking.id,
          ticket: existingBooking.ticket || "",
          service_label: existingBooking.service_label || "Serviço",
          date: existingBooking.date,
          date_br: toBRDate(existingBooking.date),
          start: existingBooking.start_min === null ? "--:--" : toHHMM(Number(existingBooking.start_min)),
          end: existingBooking.end_min === null ? "--:--" : toHHMM(Number(existingBooking.end_min)),
        },
      });
    }

    const conflict = await client.query(
      `SELECT 1 FROM bookings
       WHERE date=$1 AND barber_id=$4 AND status IN ('active','done')
         AND ($2 < end_min AND $3 > start_min)
       LIMIT 1`,
      [date, startMin, endMin, barber.id]
    );

    if (conflict.rowCount > 0) {
      await client?.query("ROLLBACK");
      return res.status(409).json({ ok: false, error: "Horário acabou de ser ocupado. Escolha outro." });
    }

    if (phone) {
      const phoneE164 = cleanPhone(phone);
      await client.query(
        `INSERT INTO customers (name, phone_e164, birth_date, marketing_opt_in)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (phone_e164) DO UPDATE
         SET name=EXCLUDED.name,
             birth_date=COALESCE(EXCLUDED.birth_date, customers.birth_date),
             marketing_opt_in=(customers.marketing_opt_in OR EXCLUDED.marketing_opt_in)`,
        [name, phoneE164, birthDate || null, marketingOptIn]
      );
    }

    const ins = await client.query(
      `INSERT INTO bookings (ticket_code, ticket, name, phone, service_key, service_label, duration_min, price, price_cents, date, start_min, end_min, status, request_key, barber_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'active',$13,$14)
       RETURNING id, ticket, ticket_code, created_at`,
      [ticket, ticket, name, phone, svc.key, svc.label, svc.duration_min, Math.round(svc.price_reais), priceCents, date, startMin, endMin, requestKey, barber.id]
    );

    const bookingResponse = {
      id: ins.rows[0].id,
      ticket: ins.rows[0].ticket || ins.rows[0].ticket_code,
      created_at: ins.rows[0].created_at,
      name,
      phone,
      date,
      start: toHHMM(startMin),
      end: toHHMM(endMin),
      start_min: startMin,
      end_min: endMin,
      barber_id: barber.id,
      barber_name: barber.name,
      service_key: svc.key,
      service_label: svc.label,
      duration_min: svc.duration_min,
      price_reais: svc.price_reais,
      price_cents: priceCents,
      owner_whatsapp: OWNER_WHATSAPP,
    };

    const notification = await whatsapp.enqueue(client,bookingResponse);
    bookingResponse.owner_whatsapp = notification.owner_whatsapp;
    await client.query("COMMIT");
    res.json({ok:true,booking:bookingResponse,notification});
    setImmediate(()=>void whatsapp.processBatch());
  } catch (e) {
    try { await client?.query("ROLLBACK"); } catch {}
    console.error("create booking error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  } finally {
    client?.release();
  }
});

// ---- Login Admin ----
app.get("/admin/login", (req, res) => res.sendFile(path.join(__dirname, "public", "admin-login.html")));

app.post("/admin/login", (req, res) => {
  const pass = String(req.body.password || "");
  if (!ADMIN_PASSWORD) return res.status(500).send("FALTOU ADMIN_PASSWORD no Coolify.");
  if (pass !== ADMIN_PASSWORD) return res.redirect("/admin/login?error=1");
  const token = makeToken(ADMIN_PASSWORD);
  res.setHeader("Set-Cookie", `admin_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 60 * 60}`);
  res.redirect("/admin");
});

app.get("/admin/logout", (req, res) => {
  res.setHeader("Set-Cookie", "admin_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  res.redirect("/admin/login");
});

app.get("/admin", (req, res) => {
  const cookies = parseCookies(req.headers.cookie || "");
  if (!verifyToken(cookies.admin_session, ADMIN_PASSWORD)) return res.redirect("/admin/login");
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

// ---- Login Financeiro ----
app.get("/finance/login", (req, res) => res.sendFile(path.join(__dirname, "public", "finance-login.html")));

app.post("/finance/login", (req, res) => {
  const pass = String(req.body.password || "");
  if (!FINANCE_PASSWORD) return res.status(500).send("FALTOU FINANCE_PASSWORD ou ADMIN_PASSWORD no Coolify.");
  if (pass !== FINANCE_PASSWORD) return res.redirect("/finance/login?error=1");
  const token = makeToken(FINANCE_PASSWORD);
  res.setHeader("Set-Cookie", `finance_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 60 * 60}`);
  res.redirect("/finance");
});

app.get("/finance/logout", (req, res) => {
  res.setHeader("Set-Cookie", "finance_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  res.redirect("/finance/login");
});

app.get("/finance", (req, res) => {
  const cookies = parseCookies(req.headers.cookie || "");
  if (!verifyToken(cookies.finance_session, FINANCE_PASSWORD)) return res.redirect("/finance/login");
  res.sendFile(path.join(__dirname, "public", "finance.html"));
});

// API de login legado do financeiro, se alguma tela antiga chamar.
app.post("/api/finance/login", (req, res) => {
  const pass = String(req.body.password || "");
  if (!FINANCE_PASSWORD) return res.status(500).json({ ok: false, error: "FALTOU FINANCE_PASSWORD" });
  if (pass !== FINANCE_PASSWORD) return res.status(401).json({ ok: false, error: "Senha inválida" });
  res.json({ ok: true, token: makeToken(FINANCE_PASSWORD) });
});

// ---- Admin API ----
app.get('/api/admin/services', adminAuth, async (req,res,next) => {
  try { res.json({ok:true,services:await serviceCatalog.get()}); } catch(error) { next(error); }
});
app.put('/api/admin/services', adminAuth, async (req,res,next) => {
  let prices;
  try { prices=validatePrices(req.body); } catch(error) { return res.status(400).json({ok:false,error:error.message}); }
  try { res.json({ok:true,services:await serviceCatalog.save(prices)}); } catch(error) { next(error); }
});

app.get('/api/admin/opening-hours', adminAuth, async (req, res, next) => {
  const barber=barberFor(String(req.query.barber || OWNER_ID));
  if(!barber)return res.status(400).json({ok:false,error:'Barbeiro inválido.'});
  try { res.json({ ok: true, barber, opening_hours: await barbers.schedule(barber.id).get(), slot_step_min: SLOT_STEP }); }
  catch (error) { next(error); }
});

app.put('/api/admin/opening-hours', adminAuth, async (req, res, next) => {
  const barber=barberFor(String(req.body.barber_id || OWNER_ID));
  if(!barber)return res.status(400).json({ok:false,error:'Barbeiro inválido.'});
  let hours;
  try { hours = validateHours(req.body); }
  catch (error) { return res.status(400).json({ ok: false, error: error.message }); }
  try { res.json({ ok: true, opening_hours: await barbers.schedule(barber.id).save(hours) }); }
  catch (error) { next(error); }
});

app.get("/api/admin/bookings", adminAuth, async (req, res) => {
  const date = String(req.query.date || "");
  if (!parseISODate(date)) return res.status(400).json({ ok: false, error: "date inválida" });

  const barberId=String(req.query.barber || '');
  if(barberId&&!barberFor(barberId))return res.status(400).json({ok:false,error:'Barbeiro inválido.'});
  try {
    const { rows } = await getPool().query(
      `SELECT id,
              COALESCE(ticket, ticket_code) AS ticket,
              name, phone, service_label, duration_min,
              COALESCE(price_cents, ROUND(COALESCE(price, 0) * 100)::int) AS price_cents,
              date, start_min, end_min, status, created_at, barber_id
       FROM bookings
       WHERE date=$1 AND ($2::text IS NULL OR barber_id=$2)
       ORDER BY start_min`,
      [date, barberId || null]
    );
    res.json({ ok: true, bookings: rows.map(r => ({
      ...bookingWithBarber(r),
      start: r.start_min === null ? "--:--" : toHHMM(Number(r.start_min)),
      end: r.end_min === null ? "--:--" : toHHMM(Number(r.end_min)),
      price_reais: (Number(r.price_cents || 0) / 100).toFixed(2),
    })) });
  } catch (e) {
    console.error("admin bookings error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

app.patch("/api/admin/bookings/:id", adminAuth, async (req, res, next) => {
  const id=Number(req.params.id), status=String(req.body.status || '');
  if (!Number.isInteger(id) || id<=0 || !['active','cancelled','done'].includes(status)) return res.status(400).json({ok:false,error:'Dados inválidos.'});
  let client;
  try {
    client=await getPool().connect();
    await client.query('BEGIN');
    const found=await client.query('SELECT * FROM bookings WHERE id=$1',[id]);
    const b=found.rows[0];
    if (!b) { await client.query('ROLLBACK');return res.status(404).json({ok:false,error:'Agendamento não encontrado.'}); }
    // Use a mesma ordem de travas da criação para evitar colisões e deadlocks.
    await barbers.schedule(b.barber_id).lockForBooking(client);
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['customer:'+(b.phone ? cleanPhone(b.phone) : b.name.toLowerCase())]);
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['day:'+b.date]);
    const locked=await client.query('SELECT * FROM bookings WHERE id=$1 FOR UPDATE',[id]);
    const current=locked.rows[0];
    if (current.status===status) { await client.query('COMMIT'); return res.json({ok:true}); }
    if (current.status==='done') { await client.query('ROLLBACK');return res.status(409).json({ok:false,error:'Atendimento concluído. Ajuste o lançamento no financeiro, se necessário.'}); }
    if (status==='active') {
      const hoursError=bookingHoursError(await barbers.schedule(b.barber_id).get(client), b.date, Number(b.start_min), Number(b.end_min)-Number(b.start_min), SLOT_STEP);
      if (hoursError) { await client.query('ROLLBACK');return res.status(400).json({ok:false,...hoursError}); }
      const conflict=await client.query(`SELECT 1 FROM bookings WHERE date=$1 AND status IN ('active','done') AND barber_id=$5 AND id<>$2 AND $3<end_min AND $4>start_min LIMIT 1`,[b.date,id,b.start_min,b.end_min,b.barber_id]);
      if (conflict.rowCount) { await client.query('ROLLBACK');return res.status(409).json({ok:false,error:'Este horário já está ocupado. Não foi possível reativar.'}); }
    }
    await client.query('UPDATE bookings SET status=$1 WHERE id=$2',[status,id]);
    if(status==='cancelled') await client.query("UPDATE whatsapp_notifications SET status='cancelled',last_error=NULL WHERE booking_id=$1 AND status IN ('pending','failed','manual')",[id]);
    if (status==='done') await addFinanceFromBooking(client,id);
    await client.query('COMMIT');res.json({ok:true});
  } catch(e) { try {await client?.query('ROLLBACK');} catch {} next(e); }
  finally {client?.release();}
});

app.get('/api/admin/whatsapp',adminAuth,async(req,res,next)=>{
  try {res.json({ok:true,...await whatsapp.list()});} catch(e){next(e);}
});
app.get('/api/admin/whatsapp/connection',adminAuth,async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try{res.json({ok:true,connection:await whatsapp.connection()});}
  catch(e){res.status(502).json({ok:false,error:e.message});}
});
app.post('/api/admin/whatsapp/connect',adminAuth,async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try{res.json({ok:true,...await whatsapp.connect()});}
  catch(e){res.status(502).json({ok:false,error:e.message});}
});
app.put('/api/admin/whatsapp',adminAuth,async(req,res,next)=>{
  try {res.json({ok:true,config:await whatsapp.saveNumber(req.body.owner_whatsapp)});} catch(e){res.status(400).json({ok:false,error:e.message});}
});
app.post('/api/admin/whatsapp/:id/retry',adminAuth,async(req,res)=>{
  try {await whatsapp.retry(Number(req.params.id));res.json({ok:true});setImmediate(()=>void whatsapp.processBatch());}
  catch(e){res.status(400).json({ok:false,error:e.message});}
});

app.get("/api/admin/customers", adminAuth, async (req, res) => {
  try {
    const { rows } = await getPool().query(
      `SELECT id, name, phone_e164, birth_date, marketing_opt_in, created_at
       FROM customers
       WHERE marketing_opt_in = TRUE
       ORDER BY created_at DESC, id DESC`
    );
    res.json({ ok: true, customers: rows });
  } catch (e) {
    console.error("admin customers error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

// Financeiro usado no painel admin
app.get("/api/admin/finance", adminAuth, async (req, res) => {
  const start = String(req.query.start || "");
  const end = String(req.query.end || "");
  if (!parseISODate(start) || !parseISODate(end) || start > end) {
    return res.status(400).json({ ok: false, error: "start/end inválidos (YYYY-MM-DD)" });
  }

  try {
    const { rows } = await getPool().query(
      `SELECT id, kind, amount_cents, description, note, date, method, category, booking_id, created_at
       FROM finance
       WHERE date >= $1 AND date <= $2
       ORDER BY date DESC, id DESC`,
      [start, end]
    );
    res.json({ ok: true, items: rows.map(r => ({ ...r, amount_reais: (Number(r.amount_cents || 0) / 100).toFixed(2) })) });
  } catch (e) {
    console.error("finance list error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

app.get("/api/admin/finance/summary", adminAuth, async (req, res) => {
  const start = String(req.query.start || "");
  const end = String(req.query.end || "");
  if (!parseISODate(start) || !parseISODate(end) || start > end) return res.status(400).json({ ok: false, error: "start/end inválidos" });

  try {
    const { rows } = await getPool().query(
      `SELECT COALESCE(SUM(CASE WHEN kind='in' THEN amount_cents ELSE 0 END),0) AS total_in,
              COALESCE(SUM(CASE WHEN kind='out' THEN amount_cents ELSE 0 END),0) AS total_out
       FROM finance
       WHERE date >= $1 AND date <= $2`,
      [start, end]
    );
    const totalIn = Number(rows[0].total_in || 0);
    const totalOut = Number(rows[0].total_out || 0);
    res.json({ ok: true, total_in_reais: (totalIn / 100).toFixed(2), total_out_reais: (totalOut / 100).toFixed(2), net_reais: ((totalIn - totalOut) / 100).toFixed(2) });
  } catch (e) {
    console.error("finance summary error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});


app.delete("/api/admin/finance/:id", adminAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id) || id <= 0) {
    return res.status(400).json({ ok: false, error: "ID inválido" });
  }

  try {
    const result = await getPool().query(`DELETE FROM finance WHERE id=$1 RETURNING id`, [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ ok: false, error: "Lançamento não encontrado" });
    }
    res.json({ ok: true });
  } catch (e) {
    console.error("admin finance delete error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

app.post("/api/admin/finance", adminAuth, async (req, res) => {
  const kind = String(req.body.kind || "");
  const amount = Number(req.body.amount_reais);
  const description = String(req.body.description || "").trim() || "Movimento manual";
  const date = String(req.body.date || "").trim();

  if (!["in", "out"].includes(kind)) return res.status(400).json({ ok: false, error: "kind inválido" });
  if (!Number.isFinite(amount) || amount <= 0 || amount > 9999999) return res.status(400).json({ ok: false, error: "valor inválido" });
  if (!parseISODate(date)) return res.status(400).json({ ok: false, error: "date inválida" });

  try {
    await getPool().query(
      `INSERT INTO finance (kind, amount_cents, description, date) VALUES ($1,$2,$3,$4)`,
      [kind, Math.round(amount * 100), description, date]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error("finance add error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

// ---- API Financeiro separado ----
app.get("/api/finance/summary", financeAuth, async (req, res) => {
  const r = buildFinanceRange(req.query);
  if (!r) return res.status(400).json({ ok: false, error: "Período inválido" });

  try {
    const { rows } = await getPool().query(
      `SELECT COALESCE(SUM(CASE WHEN kind='in' THEN amount_cents ELSE 0 END),0) AS total_in,
              COALESCE(SUM(CASE WHEN kind='out' THEN amount_cents ELSE 0 END),0) AS total_out
       FROM finance
       WHERE date >= $1 AND date <= $2`,
      [r.from, r.to]
    );
    const totalIn = Number(rows[0].total_in || 0) / 100;
    const totalOut = Number(rows[0].total_out || 0) / 100;
    res.json({ ok: true, range: r.range, from: r.from, to: r.to, total_in: totalIn, total_out: totalOut, net: totalIn - totalOut });
  } catch (e) {
    console.error("finance summary api error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

app.get("/api/finance/tx", financeAuth, async (req, res) => {
  const r = buildFinanceRange(req.query);
  if (!r) return res.status(400).json({ ok: false, error: "Período inválido" });

  try {
    const { rows } = await getPool().query(
      `SELECT id, kind AS type, (amount_cents / 100.0) AS amount, method, category, description, note, date, created_at, booking_id
       FROM finance
       WHERE date >= $1 AND date <= $2
       ORDER BY date DESC, id DESC`,
      [r.from, r.to]
    );
    res.json({ ok: true, range: r.range, from: r.from, to: r.to, rows });
  } catch (e) {
    console.error("finance tx api error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

app.post("/api/finance/tx", financeAuth, async (req, res) => {
  const type = String(req.body.type || "");
  const amount = Number(req.body.amount);
  const method = String(req.body.method || "").trim();
  const category = String(req.body.category || "").trim();
  const description = String(req.body.description || "").trim() || "Movimento manual";
  const date = String(req.body.date || "").trim();

  if (!["in", "out"].includes(type)) return res.status(400).json({ ok: false, error: "Tipo inválido" });
  if (!Number.isFinite(amount) || amount <= 0 || amount > 9999999) return res.status(400).json({ ok: false, error: "Valor inválido" });
  if (!parseISODate(date)) return res.status(400).json({ ok: false, error: "Data inválida" });

  try {
    await getPool().query(
      `INSERT INTO finance (kind, amount_cents, method, category, description, date)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [type, Math.round(amount * 100), method, category, description, date]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error("finance tx add error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

app.delete("/api/finance/tx/:id", financeAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ ok: false, error: "ID inválido" });

  try {
    await getPool().query(`DELETE FROM finance WHERE id=$1`, [id]);
    res.json({ ok: true });
  } catch (e) {
    console.error("finance tx delete error:", e);
    res.status(500).json({ ok: false, error: "db_error" });
  }
});

// ---- Static ----
app.use('/api', (req,res)=>res.status(404).json({ok:false,error:'Recurso não encontrado.'}));
app.use(express.static(path.join(__dirname, "public"),{etag:true,setHeaders(res){res.setHeader('Cache-Control','no-cache');}}));
app.use((err,req,res,next)=>{console.error('[Servidor]',err.message);if (!res.headersSent) res.status(500).json({ok:false,error:'Não foi possível concluir. Tente novamente.'});});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

(async () => {
  try {
    process.env.TZ = TZ;
    await initDb();
    whatsapp=createWhatsApp(getPool());
    await whatsapp.init();
    barbers=createBarbers(getPool(), {open:toHHMM(OPEN_MIN), close:toHHMM(CLOSE_MIN)});
    await barbers.init();
    openingHours=barbers.schedule(OWNER_ID);
    serviceCatalog=createServiceCatalog(getPool());
    await serviceCatalog.init();
    whatsapp.start();
    app.listen(PORT, () => {
      console.log(`Server running on ${PORT}`);
      console.log(`OWNER_WHATSAPP=${OWNER_WHATSAPP}`);
      console.log("Integração WhatsApp: consulte o painel /admin#whatsapp");
      console.log(`Agenda: horários por dia da semana em /admin#horarios / passo ${SLOT_STEP}min`);
    });
  } catch (e) {
    console.error("FALHA AO INICIAR:", e.message);
    process.exit(1);
  }
})();
