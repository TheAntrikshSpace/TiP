import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, hashPassword, initDatabase, verifyPassword } from './src/db/database.ts';

initDatabase();

const app = express();
app.set('trust proxy', 1);

const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOADS_DIR));

app.use(express.json({ limit: '5mb' }));

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface SessionPayload {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  mobile: string;
  role: 'customer' | 'reception' | 'owner';
  staffId?: string;
  tv?: number;
  exp: number;
}

function signToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (Date.now() > data.exp) return null;
    if (data.role === 'customer' && data.id > 0) {
      const row = db.prepare('SELECT token_version FROM users WHERE id = ?').get(data.id) as
        | { token_version: number }
        | undefined;
      if (!row || Number(row.token_version) !== Number(data.tv || 1)) return null;
    }
    return data;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function setSessionCookie(res: express.Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `tp_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${60 * 60 * 24 * 7}`
  );
}

function clearSessionCookie(res: express.Response): void {
  res.setHeader(
    'Set-Cookie',
    'tp_session=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0'
  );
}

function extractUser(req: express.Request): SessionPayload | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    const verified = verifyToken(auth.slice(7));
    if (verified) return verified;
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.tp_session) {
    return verifyToken(cookies.tp_session);
  }
  return null;
}

function requireAuth(req: express.Request, res: express.Response): SessionPayload | null {
  const user = extractUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return null;
  }
  return user;
}

function requireReceptionOrOwner(req: express.Request, res: express.Response): SessionPayload | null {
  const user = requireAuth(req, res);
  if (!user) return null;
  if (user.role !== 'reception' && user.role !== 'owner') {
    res.status(403).json({ error: 'Reception or Owner authorization required' });
    return null;
  }
  return user;
}

function requireOwner(req: express.Request, res: express.Response): SessionPayload | null {
  const user = requireAuth(req, res);
  if (!user) return null;
  if (user.role !== 'owner') {
    res.status(403).json({ error: 'Owner authorization required' });
    return null;
  }
  return user;
}

function getIntegrationsRaw() {
  const row = db.prepare("SELECT value_json FROM salon_settings WHERE key = 'integrations'").get() as
    | { value_json: string }
    | undefined;
  return row ? JSON.parse(row.value_json) : {};
}

function getMaskedIntegrations() {
  const raw = getIntegrationsRaw();
  return {
    payment: {
      paytm: {
        enabled: Boolean(raw.payment?.paytm?.enabled),
        merchantId: String(raw.payment?.paytm?.merchantId || ''),
        merchantKeySet: Boolean(raw.payment?.paytm?.merchantKey),
      },
      phonepe: {
        enabled: Boolean(raw.payment?.phonepe?.enabled),
        merchantId: String(raw.payment?.phonepe?.merchantId || ''),
        saltKeySet: Boolean(raw.payment?.phonepe?.saltKey),
      },
      razorpay: {
        enabled: Boolean(raw.payment?.razorpay?.enabled),
        keyId: String(raw.payment?.razorpay?.keyId || ''),
        keySecretSet: Boolean(raw.payment?.razorpay?.keySecret),
      },
    },
    whatsapp: {
      mode: raw.whatsapp?.mode || 'standby',
      senderNumber: String(raw.whatsapp?.senderNumber || '917738480014'),
      partnerEndpoint: String(raw.whatsapp?.partnerEndpoint || ''),
      partnerApiKeySet: Boolean(raw.whatsapp?.partnerApiKey),
      partnerTemplateName: String(raw.whatsapp?.partnerTemplateName || 'tidy_paws_booking_confirmed'),
      phoneNumberId: String(raw.whatsapp?.phoneNumberId || ''),
      businessAccountId: String(raw.whatsapp?.businessAccountId || ''),
      accessTokenSet: Boolean(raw.whatsapp?.accessToken),
      graphApiVersion: String(raw.whatsapp?.graphApiVersion || 'v26.0'),
      bookingTemplateName: String(raw.whatsapp?.bookingTemplateName || 'tidy_paws_booking_confirmed'),
      petReadyTemplateName: String(raw.whatsapp?.petReadyTemplateName || 'tidy_paws_pet_ready'),
      broadcastTemplateName: String(raw.whatsapp?.broadcastTemplateName || 'tidy_paws_broadcast'),
    },
    authEmail: {
      googleEnabled: Boolean(raw.authEmail?.googleEnabled),
      googleClientId: String(raw.authEmail?.googleClientId || ''),
      googleClientSecretSet: Boolean(raw.authEmail?.googleClientSecret),
      emailProvider: raw.authEmail?.emailProvider || 'standby',
      emailUser: String(raw.authEmail?.emailUser || ''),
      emailApiKeySet: Boolean(raw.authEmail?.emailApiKey),
    },
    instagram: {
      graphEnabled: Boolean(raw.instagram?.graphEnabled),
      igUserId: String(raw.instagram?.igUserId || ''),
      igAccessTokenSet: Boolean(raw.instagram?.igAccessToken),
    },
  };
}

function normalizePhone91(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function getIstTimestamp(): string {
  return new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'medium',
  });
}

function getClientIp(req: express.Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function getStaffStatus() {
  const envOwner = Boolean(process.env.OWNER_ID && process.env.OWNER_PASSWORD);
  const envReception = Boolean(process.env.RECEPTION_ID && process.env.RECEPTION_PASSWORD);
  const dbOwner = Boolean(db.prepare("SELECT role FROM staff_credentials WHERE role = 'owner'").get());
  const dbReception = Boolean(db.prepare("SELECT role FROM staff_credentials WHERE role = 'reception'").get());
  return {
    ownerConfigured: envOwner || dbOwner,
    receptionConfigured: envReception || dbReception,
    envOwner,
    envReception,
  };
}

function mapServiceRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    category: String(row.category),
    petType: String(row.pet_type),
    name: String(row.name),
    description: String(row.description),
    durationMins: Number(row.duration_mins),
    priceInr: Number(row.price_inr),
    inclusions: JSON.parse(String(row.inclusions_json || '[]')) as string[],
    active: Boolean(row.active),
  };
}

function mapBookingRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    referenceCode: String(row.reference_code),
    customerId: row.customer_id === null ? null : Number(row.customer_id),
    petId: row.pet_id === null ? null : Number(row.pet_id),
    serviceId: Number(row.service_id),
    serviceName: String(row.service_name),
    category: String(row.category),
    addonNames: JSON.parse(String(row.addon_names_json || '[]')) as string[],
    groomerName: String(row.groomer_name),
    date: String(row.date),
    timeSlot: String(row.time_slot),
    status: String(row.status),
    paymentMethod: String(row.payment_method),
    paymentStatus: String(row.payment_status || 'Pay at Salon'),
    totalInr: Number(row.total_inr),
    notes: String(row.notes || ''),
    customerName: String(row.customer_name),
    customerMobile: String(row.customer_mobile),
    customerEmail: String(row.customer_email),
    petName: String(row.pet_name),
    petSpecies: String(row.pet_species),
    petBreed: String(row.pet_breed || ''),
    petWeight: String(row.pet_weight || ''),
    petAge: String(row.pet_age || ''),
    createdAt: String(row.created_at),
  };
}

function mapPetRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    ownerId: Number(row.owner_id),
    name: String(row.name),
    species: String(row.species),
    breed: String(row.breed || ''),
    weightKg: String(row.weight_kg || ''),
    age: String(row.age || ''),
    notes: String(row.notes || ''),
    vaccineStatus: String(row.vaccine_status || 'Will bring on visit'),
    createdAt: String(row.created_at),
  };
}

async function dispatchWhatsappMessage(recipientRaw: string, templateName: string, textBody: string) {
  const integrations = getIntegrationsRaw();
  const waCfg = integrations.whatsapp || {};
  const mode = waCfg.mode || 'standby';
  const recipient = normalizePhone91(recipientRaw);

  if (mode === 'meta_cloud' && waCfg.phoneNumberId && waCfg.accessToken) {
    try {
      const version = waCfg.graphApiVersion || 'v26.0';
      const url = `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(waCfg.phoneNumberId)}/messages`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waCfg.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'text',
          text: { body: textBody },
        }),
      });
      const statusLabel = resp.ok ? 'sent_live' : `api_error_${resp.status}`;
      db.prepare(
        'INSERT INTO notification_logs (channel, recipient, template_name, message_preview, mode, status) VALUES (?, ?, ?, ?, ?, ?)'
      ).run('whatsapp', recipient, templateName, textBody.slice(0, 240), mode, statusLabel);
      return { delivered: resp.ok, mode, status: statusLabel };
    } catch {
      db.prepare(
        'INSERT INTO notification_logs (channel, recipient, template_name, message_preview, mode, status) VALUES (?, ?, ?, ?, ?, ?)'
      ).run('whatsapp', recipient, templateName, textBody.slice(0, 240), mode, 'network_fallback');
      return { delivered: false, mode, status: 'network_fallback' };
    }
  }

  if (mode === 'partner' && waCfg.partnerEndpoint && waCfg.partnerApiKey) {
    try {
      const parsed = new URL(waCfg.partnerEndpoint);
      if (parsed.protocol === 'https:') {
        const resp = await fetch(parsed.toString(), {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waCfg.partnerApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sender: waCfg.senderNumber || '917738480014',
            to: recipient,
            template: templateName,
            message: textBody,
          }),
        });
        const statusLabel = resp.ok ? 'sent_partner' : `partner_error_${resp.status}`;
        db.prepare(
          'INSERT INTO notification_logs (channel, recipient, template_name, message_preview, mode, status) VALUES (?, ?, ?, ?, ?, ?)'
        ).run('whatsapp', recipient, templateName, textBody.slice(0, 240), mode, statusLabel);
        return { delivered: resp.ok, mode, status: statusLabel };
      }
    } catch {
      // fall through to log
    }
  }

  // Standby Mode graceful handling
  db.prepare(
    'INSERT INTO notification_logs (channel, recipient, template_name, message_preview, mode, status) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('whatsapp', recipient, templateName, textBody.slice(0, 240), 'standby', 'standby_queued');
  return { delivered: false, mode: 'standby', status: 'standby_queued' };
}

// --- PUBLIC CATALOG & AVAILABILITY ---

app.get('/api/catalog', (_req, res) => {
  const services = db.prepare('SELECT * FROM services WHERE active = 1 ORDER BY category, price_inr').all() as Record<string, unknown>[];
  const addons = db.prepare('SELECT * FROM addons WHERE active = 1 ORDER BY price_inr').all() as Record<string, unknown>[];
  const groomers = db.prepare('SELECT * FROM groomers WHERE active = 1 ORDER BY id').all() as Record<string, unknown>[];
  const settingsRow = db.prepare("SELECT value_json FROM salon_settings WHERE key = 'config'").get() as { value_json: string } | undefined;
  const integrations = getIntegrationsRaw();

  const onlinePaymentActive = Boolean(
    integrations.payment?.paytm?.enabled ||
      integrations.payment?.phonepe?.enabled ||
      integrations.payment?.razorpay?.enabled
  );

  const baseSettings = settingsRow ? JSON.parse(settingsRow.value_json) : {};

  res.json({
    services: services.map(mapServiceRow),
    addons: addons.map((a) => ({
      id: Number(a.id),
      name: String(a.name),
      description: String(a.description),
      priceInr: Number(a.price_inr),
      active: Boolean(a.active),
    })),
    groomers: groomers.map((g) => ({
      id: Number(g.id),
      name: String(g.name),
      specialty: String(g.specialty),
      active: Boolean(g.active),
    })),
    settings: {
      ...baseSettings,
      onlinePaymentActive,
      whatsappMode: integrations.whatsapp?.mode || 'standby',
      googleLoginActive: Boolean(integrations.authEmail?.googleEnabled),
    },
  });
});

app.get('/api/availability', (req, res) => {
  const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Valid YYYY-MM-DD date required' });
    return;
  }

  const defaultSlots = db
    .prepare("SELECT time_slot, capacity, blocked FROM slot_configs WHERE date = 'default' ORDER BY time_slot")
    .all() as { time_slot: string; capacity: number; blocked: number }[];
  const dateOverrides = db
    .prepare('SELECT time_slot, capacity, blocked FROM slot_configs WHERE date = ?')
    .all(date) as { time_slot: string; capacity: number; blocked: number }[];

  const overrideMap = new Map<string, { capacity: number; blocked: number }>();
  for (const row of dateOverrides) {
    overrideMap.set(row.time_slot, { capacity: Number(row.capacity), blocked: Number(row.blocked) });
  }

  const bookingCounts = db
    .prepare("SELECT time_slot, COUNT(*) as c FROM bookings WHERE date = ? AND status != 'cancelled' GROUP BY time_slot")
    .all(date) as { time_slot: string; c: number }[];

  const bookedMap = new Map<string, number>();
  for (const b of bookingCounts) {
    bookedMap.set(b.time_slot, Number(b.c));
  }

  const slots = defaultSlots.map((slot) => {
    const ov = overrideMap.get(slot.time_slot);
    const capacity = ov ? ov.capacity : Number(slot.capacity);
    const blocked = ov ? Boolean(ov.blocked) : Boolean(slot.blocked);
    const bookedCount = bookedMap.get(slot.time_slot) || 0;
    const remaining = blocked ? 0 : Math.max(0, capacity - bookedCount);
    return {
      timeSlot: slot.time_slot,
      capacity,
      bookedCount,
      remaining,
      blocked,
    };
  });

  res.json({ date, slots });
});

// --- AUTHENTICATION ---

app.get('/api/auth/staff-status', (_req, res) => {
  res.json(getStaffStatus());
});

app.post('/api/auth/staff-setup', (req, res) => {
  const { role, staffId, password } = req.body as { role?: string; staffId?: string; password?: string };
  if (role !== 'owner' && role !== 'reception') {
    res.status(400).json({ error: 'Role must be owner or reception' });
    return;
  }
  const cleanId = String(staffId || '').trim();
  const cleanPass = String(password || '');
  if (cleanId.length < 3 || cleanPass.length < 6) {
    res.status(400).json({ error: 'Staff ID (min 3 chars) and Password (min 6 chars) are required' });
    return;
  }

  const status = getStaffStatus();
  if ((role === 'owner' && status.ownerConfigured) || (role === 'reception' && status.receptionConfigured)) {
    res.status(409).json({ error: `${role} credentials are already configured` });
    return;
  }

  try {
    const hash = hashPassword(cleanPass);
    db.prepare('INSERT INTO staff_credentials (role, staff_id, password_hash) VALUES (?, ?, ?)').run(role, cleanId, hash);
    const payload = {
      id: role === 'owner' ? -1 : -2,
      email: `${cleanId}@tidypaws.local`,
      firstName: role === 'owner' ? 'Salon' : 'Front',
      lastName: role === 'owner' ? 'Owner' : 'Reception',
      mobile: '917738480014',
      role,
      staffId: cleanId,
    } as const;
    const token = signToken(payload);
    setSessionCookie(res, token);
    res.json({ token, user: payload });
  } catch {
    res.status(409).json({ error: 'Staff ID already in use. Choose a unique ID.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body as { identifier?: string; password?: string };
  const cleanId = String(identifier || '').trim();
  const cleanPass = String(password || '');
  if (!cleanId || !cleanPass) {
    res.status(400).json({ error: 'Please enter both ID/email and password' });
    return;
  }

  // 1. Check Owner
  if (process.env.OWNER_ID && process.env.OWNER_PASSWORD) {
    if (cleanId === process.env.OWNER_ID && cleanPass === process.env.OWNER_PASSWORD) {
      const user = {
        id: -1,
        email: `${cleanId}@tidypaws.local`,
        firstName: 'Salon',
        lastName: 'Owner',
        mobile: '917738480014',
        role: 'owner' as const,
        staffId: cleanId,
      };
      const token = signToken(user);
      setSessionCookie(res, token);
      res.json({ token, user });
      return;
    }
  } else {
    const dbOwner = db.prepare("SELECT staff_id, password_hash FROM staff_credentials WHERE role = 'owner'").get() as
      | { staff_id: string; password_hash: string }
      | undefined;
    if (dbOwner && cleanId.toLowerCase() === dbOwner.staff_id.toLowerCase() && verifyPassword(cleanPass, dbOwner.password_hash)) {
      const user = {
        id: -1,
        email: `${dbOwner.staff_id}@tidypaws.local`,
        firstName: 'Salon',
        lastName: 'Owner',
        mobile: '917738480014',
        role: 'owner' as const,
        staffId: dbOwner.staff_id,
      };
      const token = signToken(user);
      setSessionCookie(res, token);
      res.json({ token, user });
      return;
    }
  }

  // 2. Check Reception
  if (process.env.RECEPTION_ID && process.env.RECEPTION_PASSWORD) {
    if (cleanId === process.env.RECEPTION_ID && cleanPass === process.env.RECEPTION_PASSWORD) {
      const user = {
        id: -2,
        email: `${cleanId}@tidypaws.local`,
        firstName: 'Front',
        lastName: 'Reception',
        mobile: '917738480014',
        role: 'reception' as const,
        staffId: cleanId,
      };
      const token = signToken(user);
      setSessionCookie(res, token);
      res.json({ token, user });
      return;
    }
  } else {
    const dbRec = db.prepare("SELECT staff_id, password_hash FROM staff_credentials WHERE role = 'reception'").get() as
      | { staff_id: string; password_hash: string }
      | undefined;
    if (dbRec && cleanId.toLowerCase() === dbRec.staff_id.toLowerCase() && verifyPassword(cleanPass, dbRec.password_hash)) {
      const user = {
        id: -2,
        email: `${dbRec.staff_id}@tidypaws.local`,
        firstName: 'Front',
        lastName: 'Reception',
        mobile: '917738480014',
        role: 'reception' as const,
        staffId: dbRec.staff_id,
      };
      const token = signToken(user);
      setSessionCookie(res, token);
      res.json({ token, user });
      return;
    }
  }

  // 3. Customer email + password
  const emailNorm = cleanId.toLowerCase();
  const customer = db.prepare('SELECT * FROM users WHERE email = ?').get(emailNorm) as Record<string, unknown> | undefined;
  if (!customer || !customer.password_hash || !verifyPassword(cleanPass, String(customer.password_hash))) {
    res.status(401).json({ error: 'Invalid credentials. Check your ID/email and password.' });
    return;
  }

  const user = {
    id: Number(customer.id),
    email: String(customer.email),
    firstName: String(customer.first_name),
    lastName: String(customer.last_name),
    mobile: String(customer.mobile),
    role: 'customer' as const,
    hasPassword: Boolean(customer.password_hash),
    googleConnected: Boolean(customer.google_connected),
    marketingOptIn: Boolean(customer.marketing_opt_in),
    tv: Number(customer.token_version || 1),
  };
  const token = signToken(user);
  setSessionCookie(res, token);
  res.json({ token, user });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ loggedOut: true });
});

app.post('/api/auth/check-email', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address' });
    return;
  }
  const existing = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email) as
    | { id: number; password_hash: string }
    | undefined;
  res.json({
    exists: Boolean(existing),
    hasPassword: Boolean(existing?.password_hash),
  });
});

app.post('/api/auth/send-otp', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address' });
    return;
  }
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = crypto.createHash('sha256').update(`${email}:${code}`).digest('hex');
  const expiresAt = Date.now() + 10 * 60 * 1000;
  db.prepare('INSERT OR REPLACE INTO otp_codes (email, code_hash, attempts, expires_at) VALUES (?, ?, 0, ?)').run(
    email,
    codeHash,
    expiresAt
  );

  const integrations = getIntegrationsRaw();
  const emailProvider = integrations.authEmail?.emailProvider || 'standby';

  if (emailProvider === 'standby') {
    console.log(`[Tidy Paws Email OTP Standby] 6-digit code for ${email}: ${code}`);
  }

  res.json({
    sent: true,
    emailProvider,
    previewCode: emailProvider === 'standby' ? code : undefined,
  });
});

app.post('/api/auth/verify-otp', (req, res) => {
  const { email, code, firstName, lastName, mobile, password, marketingOptIn, termsAccepted } = req.body as {
    email?: string;
    code?: string;
    firstName?: string;
    lastName?: string;
    mobile?: string;
    password?: string;
    marketingOptIn?: boolean;
    termsAccepted?: boolean;
  };
  const emailNorm = String(email || '').trim().toLowerCase();
  const cleanCode = String(code || '').trim();
  if (!emailNorm || !/^\d{6}$/.test(cleanCode)) {
    res.status(400).json({ error: 'Valid email and 6-digit code are required' });
    return;
  }

  const otpRow = db.prepare('SELECT code_hash, attempts, expires_at FROM otp_codes WHERE email = ?').get(emailNorm) as
    | { code_hash: string; attempts: number; expires_at: number }
    | undefined;
  if (!otpRow || Date.now() > otpRow.expires_at) {
    res.status(400).json({ error: 'Verification code expired. Please request a new one.' });
    return;
  }
  if (Number(otpRow.attempts) >= 5) {
    res.status(429).json({ error: 'Maximum verification attempts exceeded. Request a new code.' });
    return;
  }

  const expectedHash = crypto.createHash('sha256').update(`${emailNorm}:${cleanCode}`).digest('hex');
  if (otpRow.code_hash !== expectedHash) {
    db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE email = ?').run(emailNorm);
    res.status(401).json({ error: 'Incorrect 6-digit verification code' });
    return;
  }

  let existing = db.prepare('SELECT * FROM users WHERE email = ?').get(emailNorm) as Record<string, unknown> | undefined;
  if (!existing) {
    const fName = String(firstName || '').trim();
    const lName = String(lastName || '').trim();
    const phone = String(mobile || '').trim();
    if (!fName || phone.length < 7) {
      res.status(400).json({ error: 'First name and mobile number are required for new registration', needsProfile: true });
      return;
    }
    if (!termsAccepted) {
      res.status(400).json({ error: 'Please accept the Tidy Paws Terms & Liability Waiver to register.' });
      return;
    }
    const passHash = password && String(password).length >= 8 ? hashPassword(String(password)) : '';
    const info = db
      .prepare(
        "INSERT INTO users (email, first_name, last_name, mobile, role, password_hash, marketing_opt_in) VALUES (?, ?, ?, ?, 'customer', ?, ?)"
      )
      .run(emailNorm, fName, lName, phone, passHash, marketingOptIn ? 1 : 0);
    existing = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid)) as Record<string, unknown>;
  }

  db.prepare('DELETE FROM otp_codes WHERE email = ?').run(emailNorm);

  const user = {
    id: Number(existing.id),
    email: String(existing.email),
    firstName: String(existing.first_name),
    lastName: String(existing.last_name),
    mobile: String(existing.mobile),
    role: 'customer' as const,
    hasPassword: Boolean(existing.password_hash),
    googleConnected: Boolean(existing.google_connected),
    marketingOptIn: Boolean(existing.marketing_opt_in),
    tv: Number(existing.token_version || 1),
  };
  const token = signToken(user);
  setSessionCookie(res, token);
  res.json({ token, user });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { email, code, newPassword } = req.body as { email?: string; code?: string; newPassword?: string };
  const emailNorm = String(email || '').trim().toLowerCase();
  const cleanCode = String(code || '').trim();
  const cleanPass = String(newPassword || '');
  if (!emailNorm || !/^\d{6}$/.test(cleanCode) || cleanPass.length < 8) {
    res.status(400).json({ error: 'Valid email, 6-digit code, and new password (min 8 chars) are required' });
    return;
  }

  const otpRow = db.prepare('SELECT code_hash, attempts, expires_at FROM otp_codes WHERE email = ?').get(emailNorm) as
    | { code_hash: string; attempts: number; expires_at: number }
    | undefined;
  if (!otpRow || Date.now() > otpRow.expires_at || Number(otpRow.attempts) >= 5) {
    res.status(400).json({ error: 'Verification code expired or locked. Request a new code.' });
    return;
  }
  const expectedHash = crypto.createHash('sha256').update(`${emailNorm}:${cleanCode}`).digest('hex');
  if (otpRow.code_hash !== expectedHash) {
    db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE email = ?').run(emailNorm);
    res.status(401).json({ error: 'Incorrect 6-digit verification code' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(emailNorm) as { id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Account not found for that email.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(
    hashPassword(cleanPass),
    existing.id
  );
  db.prepare('DELETE FROM otp_codes WHERE email = ?').run(emailNorm);
  res.json({ reset: true });
});

app.post('/api/auth/google', (req, res) => {
  const { email, firstName, lastName, mobile, marketingOptIn } = req.body as {
    email?: string;
    firstName?: string;
    lastName?: string;
    mobile?: string;
    marketingOptIn?: boolean;
  };
  const emailNorm = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
    res.status(400).json({ error: 'Valid Google email is required' });
    return;
  }

  let existing = db.prepare('SELECT * FROM users WHERE email = ?').get(emailNorm) as Record<string, unknown> | undefined;
  if (!existing) {
    const fName = String(firstName || emailNorm.split('@')[0]).trim();
    const lName = String(lastName || '').trim();
    const phone = String(mobile || '').trim();
    const info = db
      .prepare(
        "INSERT INTO users (email, first_name, last_name, mobile, role, password_hash, google_connected, marketing_opt_in) VALUES (?, ?, ?, ?, 'customer', '', 1, ?)"
      )
      .run(emailNorm, fName, lName, phone, marketingOptIn ? 1 : 0);
    existing = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid)) as Record<string, unknown>;
  } else {
    db.prepare('UPDATE users SET google_connected = 1 WHERE id = ?').run(Number(existing.id));
    existing = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(existing.id)) as Record<string, unknown>;
  }

  const user = {
    id: Number(existing.id),
    email: String(existing.email),
    firstName: String(existing.first_name),
    lastName: String(existing.last_name),
    mobile: String(existing.mobile),
    role: 'customer' as const,
    hasPassword: Boolean(existing.password_hash),
    googleConnected: true,
    marketingOptIn: Boolean(existing.marketing_opt_in),
    tv: Number(existing.token_version || 1),
  };
  const token = signToken(user);
  setSessionCookie(res, token);
  res.json({ token, user });
});

app.get('/api/auth/me', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  if (user.role === 'customer') {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown> | undefined;
    if (row) {
      res.json({
        user: {
          id: Number(row.id),
          email: String(row.email),
          firstName: String(row.first_name),
          lastName: String(row.last_name),
          mobile: String(row.mobile),
          role: 'customer',
          hasPassword: Boolean(row.password_hash),
          googleConnected: Boolean(row.google_connected),
          marketingOptIn: Boolean(row.marketing_opt_in),
        },
      });
      return;
    }
  }
  res.json({ user });
});

// --- CUSTOMER PROFILE, SECURITY, PETS & BOOKINGS ---

app.put('/api/customer/profile', (req, res) => {
  const user = requireAuth(req, res);
  if (!user || user.role !== 'customer') {
    if (user) res.status(403).json({ error: 'Customer account required' });
    return;
  }
  const { firstName, lastName, mobile, marketingOptIn } = req.body as {
    firstName?: string;
    lastName?: string;
    mobile?: string;
    marketingOptIn?: boolean;
  };
  const fName = String(firstName || '').trim();
  const lName = String(lastName || '').trim();
  const phone = String(mobile || '').trim();
  if (!fName) {
    res.status(400).json({ error: 'First name is required' });
    return;
  }
  db.prepare('UPDATE users SET first_name = ?, last_name = ?, mobile = ?, marketing_opt_in = ? WHERE id = ?').run(
    fName,
    lName,
    phone,
    marketingOptIn ? 1 : 0,
    user.id
  );
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown>;
  const updated = {
    id: Number(row.id),
    email: String(row.email),
    firstName: fName,
    lastName: lName,
    mobile: phone,
    role: 'customer' as const,
    hasPassword: Boolean(row.password_hash),
    googleConnected: Boolean(row.google_connected),
    marketingOptIn: Boolean(row.marketing_opt_in),
    tv: Number(row.token_version || 1),
  };
  const token = signToken(updated);
  setSessionCookie(res, token);
  res.json({ token, user: updated });
});

app.post('/api/customer/change-password', (req, res) => {
  const user = requireAuth(req, res);
  if (!user || user.role !== 'customer') {
    if (user) res.status(403).json({ error: 'Customer account required' });
    return;
  }
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
  if (!newPassword || String(newPassword).length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters' });
    return;
  }
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as
    | { password_hash: string }
    | undefined;
  if (!row || !row.password_hash || !verifyPassword(String(currentPassword || ''), row.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(newPassword)), user.id);
  res.json({ updated: true });
});

app.post('/api/customer/set-password', (req, res) => {
  const user = requireAuth(req, res);
  if (!user || user.role !== 'customer') {
    if (user) res.status(403).json({ error: 'Customer account required' });
    return;
  }
  const { code, newPassword } = req.body as { code?: string; newPassword?: string };
  const cleanCode = String(code || '').trim();
  const cleanPass = String(newPassword || '');
  if (!/^\d{6}$/.test(cleanCode) || cleanPass.length < 8) {
    res.status(400).json({ error: '6-digit Email OTP and password (min 8 chars) are required' });
    return;
  }
  const otpRow = db.prepare('SELECT code_hash, attempts, expires_at FROM otp_codes WHERE email = ?').get(user.email) as
    | { code_hash: string; attempts: number; expires_at: number }
    | undefined;
  if (!otpRow || Date.now() > otpRow.expires_at || Number(otpRow.attempts) >= 5) {
    res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
    return;
  }
  const expectedHash = crypto.createHash('sha256').update(`${user.email}:${cleanCode}`).digest('hex');
  if (otpRow.code_hash !== expectedHash) {
    db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE email = ?').run(user.email);
    res.status(401).json({ error: 'Incorrect 6-digit verification code' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(cleanPass), user.id);
  db.prepare('DELETE FROM otp_codes WHERE email = ?').run(user.email);
  res.json({ passwordSet: true });
});

app.post('/api/customer/logout-all', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  if (user.role === 'customer' && user.id > 0) {
    db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(user.id);
  }
  clearSessionCookie(res);
  res.json({ loggedOutAll: true });
});

app.get('/api/customer/pets', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const rows = db.prepare('SELECT * FROM pets WHERE owner_id = ? ORDER BY id DESC').all(user.id) as Record<string, unknown>[];
  res.json({ pets: rows.map(mapPetRow) });
});

app.post('/api/customer/pets', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const { name, species, breed, weightKg, age, notes, vaccineStatus } = req.body as Record<string, string>;
  const cleanName = String(name || '').trim();
  const cleanSpecies = species === 'cat' || species === 'other' ? species : 'dog';
  if (!cleanName) {
    res.status(400).json({ error: 'Pet name is required' });
    return;
  }
  const info = db
    .prepare(
      'INSERT INTO pets (owner_id, name, species, breed, weight_kg, age, notes, vaccine_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      user.id,
      cleanName,
      cleanSpecies,
      String(breed || '').trim(),
      String(weightKg || '').trim(),
      String(age || '').trim(),
      String(notes || '').trim(),
      String(vaccineStatus || 'Will bring on visit').trim()
    );
  const created = db.prepare('SELECT * FROM pets WHERE id = ?').get(Number(info.lastInsertRowid)) as Record<string, unknown>;
  res.status(201).json({ pet: mapPetRow(created) });
});

app.delete('/api/customer/pets/:id', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const petId = Number(req.params.id);
  db.prepare('DELETE FROM pets WHERE id = ? AND owner_id = ?').run(petId, user.id);
  res.json({ deleted: true });
});

app.get('/api/customer/bookings', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const rows = db
    .prepare('SELECT * FROM bookings WHERE customer_id = ? ORDER BY date DESC, time_slot DESC')
    .all(user.id) as Record<string, unknown>[];
  res.json({ bookings: rows.map(mapBookingRow) });
});

app.patch('/api/customer/bookings/:id/cancel', (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const bookingId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM bookings WHERE id = ? AND customer_id = ?').get(bookingId, user.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Booking not found' });
    return;
  }
  db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND customer_id = ?").run(bookingId, user.id);
  const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
  res.json({ booking: mapBookingRow(updated) });
});

// --- CREATE BOOKING (ATOMIC SLOT CHECK + STANDBY PAYMENT GUARD + CONSENT AUDIT TRAIL) ---

app.post('/api/bookings', async (req, res) => {
  const authUser = extractUser(req);
  const body = req.body as {
    serviceId?: number;
    addonIds?: number[];
    groomerName?: string;
    date?: string;
    timeSlot?: string;
    paymentMethod?: 'salon' | 'upi' | 'card';
    notes?: string;
    customerName?: string;
    customerMobile?: string;
    customerEmail?: string;
    petId?: number | null;
    petName?: string;
    petSpecies?: 'dog' | 'cat' | 'other';
    petBreed?: string;
    petWeight?: string;
    petAge?: string;
    termsAccepted?: boolean;
    photoConsent?: boolean;
    marketingOptIn?: boolean;
  };

  if (!body.termsAccepted) {
    res.status(400).json({ error: 'You must agree to the Tidy Paws Terms & Conditions and Liability Waiver.' });
    return;
  }

  const paymentMethod = body.paymentMethod === 'upi' || body.paymentMethod === 'card' ? body.paymentMethod : 'salon';
  const integrations = getIntegrationsRaw();
  const onlineActive = Boolean(
    integrations.payment?.paytm?.enabled ||
      integrations.payment?.phonepe?.enabled ||
      integrations.payment?.razorpay?.enabled
  );

  if ((paymentMethod === 'upi' || paymentMethod === 'card') && !onlineActive) {
    res.status(409).json({
      code: 'PAYMENT_STANDBY',
      error: "Online payment is currently unavailable (maintenance). Please select 'Pay at Salon' to confirm your slot right now!",
    });
    return;
  }

  const serviceId = Number(body.serviceId);
  const date = String(body.date || '').trim();
  const timeSlot = String(body.timeSlot || '').trim();
  if (!serviceId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !timeSlot) {
    res.status(400).json({ error: 'Service, date, and time slot are required' });
    return;
  }

  const service = db.prepare('SELECT * FROM services WHERE id = ? AND active = 1').get(serviceId) as Record<string, unknown> | undefined;
  if (!service) {
    res.status(404).json({ error: 'Selected service package not found' });
    return;
  }

  const addonIds = Array.isArray(body.addonIds) ? body.addonIds.map(Number).filter((n) => !Number.isNaN(n)) : [];
  let addonsTotal = 0;
  const addonNames: string[] = [];
  if (addonIds.length > 0) {
    const placeholders = addonIds.map(() => '?').join(',');
    const addonRows = db.prepare(`SELECT name, price_inr FROM addons WHERE id IN (${placeholders}) AND active = 1`).all(...addonIds) as {
      name: string;
      price_inr: number;
    }[];
    for (const a of addonRows) {
      addonNames.push(a.name);
      addonsTotal += Number(a.price_inr);
    }
  }

  const totalInr = Number(service.price_inr) + addonsTotal;
  const custName = String(body.customerName || (authUser ? `${authUser.firstName} ${authUser.lastName}`.trim() : '')).trim();
  const custMobile = String(body.customerMobile || authUser?.mobile || '').trim();
  const custEmail = String(body.customerEmail || authUser?.email || '').trim();
  const petName = String(body.petName || '').trim();
  if (!custName || !custMobile || !custEmail || !petName) {
    res.status(400).json({ error: 'Owner contact details and pet name are required' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');

    const slotOverride = db.prepare('SELECT capacity, blocked FROM slot_configs WHERE date = ? AND time_slot = ?').get(date, timeSlot) as
      | { capacity: number; blocked: number }
      | undefined;
    const slotDefault = db.prepare("SELECT capacity, blocked FROM slot_configs WHERE date = 'default' AND time_slot = ?").get(timeSlot) as
      | { capacity: number; blocked: number }
      | undefined;

    const slotCfg = slotOverride || slotDefault;
    if (!slotCfg || slotCfg.blocked) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'Selected time slot is unavailable or blocked' });
      return;
    }

    const activeRow = db
      .prepare("SELECT COUNT(*) as c FROM bookings WHERE date = ? AND time_slot = ? AND status != 'cancelled'")
      .get(date, timeSlot) as { c: number };
    if (Number(activeRow.c) >= Number(slotCfg.capacity)) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'This time slot just filled up! Please pick another slot.' });
      return;
    }

    let resolvedPetId = body.petId || null;
    if (authUser && authUser.role === 'customer' && !resolvedPetId) {
      const petInsert = db
        .prepare('INSERT INTO pets (owner_id, name, species, breed, weight_kg, age, notes) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(
          authUser.id,
          petName,
          body.petSpecies === 'cat' || body.petSpecies === 'other' ? body.petSpecies : 'dog',
          String(body.petBreed || '').trim(),
          String(body.petWeight || '').trim(),
          String(body.petAge || '').trim(),
          String(body.notes || '').trim()
        );
      resolvedPetId = Number(petInsert.lastInsertRowid);
    }

    if (authUser && authUser.role === 'customer' && body.marketingOptIn !== undefined) {
      db.prepare('UPDATE users SET marketing_opt_in = ? WHERE id = ?').run(body.marketingOptIn ? 1 : 0, authUser.id);
    }

    const refCode = `TP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const paymentStatus = paymentMethod === 'salon' ? 'Pay at Salon' : 'Paid Online';

    const insertResult = db
      .prepare(
        `INSERT INTO bookings (
          reference_code, customer_id, pet_id, service_id, service_name, category,
          addon_names_json, groomer_name, date, time_slot, status, payment_method,
          payment_status, total_inr, notes, customer_name, customer_mobile, customer_email,
          pet_name, pet_species, pet_breed, pet_weight, pet_age
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        refCode,
        authUser && authUser.role === 'customer' ? authUser.id : null,
        resolvedPetId,
        serviceId,
        String(service.name),
        String(service.category),
        JSON.stringify(addonNames),
        String(body.groomerName || 'First available stylist').trim(),
        date,
        timeSlot,
        paymentMethod,
        paymentStatus,
        totalInr,
        String(body.notes || '').trim(),
        custName,
        custMobile,
        custEmail,
        petName,
        body.petSpecies === 'cat' || body.petSpecies === 'other' ? body.petSpecies : 'dog',
        String(body.petBreed || '').trim(),
        String(body.petWeight || '').trim(),
        String(body.petAge || '').trim()
      );

    const bookingId = Number(insertResult.lastInsertRowid);

    // Record permanent read-only Terms & Liability Waiver Digital Proof
    db.prepare(
      `INSERT INTO consent_logs (
        customer_id, customer_name, customer_email, booking_id, reference_code,
        accepted_timestamp_ist, terms_version, ip_address, device_info,
        photo_consent, marketing_opt_in, checkbox_state
      ) VALUES (?, ?, ?, ?, ?, ?, 'v1.0', ?, ?, ?, ?, 1)`
    ).run(
      authUser && authUser.role === 'customer' ? authUser.id : null,
      custName,
      custEmail,
      bookingId,
      refCode,
      getIstTimestamp(),
      getClientIp(req),
      String(req.headers['user-agent'] || '').slice(0, 200),
      body.photoConsent ? 1 : 0,
      body.marketingOptIn ? 1 : 0
    );

    db.exec('COMMIT');

    const created = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
    const booking = mapBookingRow(created);
    res.status(201).json({ booking });
  } catch {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    res.status(500).json({ error: 'Could not complete booking. Please try again.' });
  }
});

// --- WHATSAPP AUTOMATION ROUTES ---

app.post('/api/notifications/whatsapp', async (req, res) => {
  const { bookingId } = req.body as { bookingId?: number };
  const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(bookingId)) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Booking not found' });
    return;
  }
  const b = mapBookingRow(row);
  const integrations = getIntegrationsRaw();
  const salonWhatsapp = integrations.whatsapp?.senderNumber || '917738480014';

  const customerMsg =
    `TIDY PAWS PET SALON & SPA 🐾\nBooking Confirmed | Order #${b.referenceCode}\n\n` +
    `Hi ${b.customerName},\nThank you for choosing Tidy Paws! We can't wait to pamper ${b.petName} and give them a fresh, fluffy spa day. ✨\n` +
    `• Service: ${b.serviceName}\n• Date & Slot: ${b.date} at ${b.timeSlot}\n• Amount: ₹${b.totalInr}\n` +
    `📍 Tidy Paws Pet Salon & Spa, Mira Road East, Mira-Bhayandar, Maharashtra\nReply RESCHEDULE or SUPPORT (+91 7738480014).`;

  const receptionAlert =
    `New Booking Alert 🐾 #${b.referenceCode}\n` +
    `Customer: ${b.customerName} (${b.customerMobile})\n` +
    `Pet: ${b.petName} (${b.petBreed || b.petSpecies})\n` +
    `Service: ${b.serviceName} · ${b.date} at ${b.timeSlot} (${b.paymentStatus})`;

  const customerDispatch = await dispatchWhatsappMessage(
    b.customerMobile,
    integrations.whatsapp?.bookingTemplateName || 'tidy_paws_booking_confirmed',
    customerMsg
  );
  const receptionDispatch = await dispatchWhatsappMessage(salonWhatsapp, 'reception_new_booking', receptionAlert);

  res.json({ customerDispatch, receptionDispatch });
});

app.post('/api/notifications/pet-ready', async (req, res) => {
  const user = requireReceptionOrOwner(req, res);
  if (!user) return;
  const { bookingId, message } = req.body as { bookingId?: number; message?: string };
  const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(bookingId)) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Booking not found' });
    return;
  }
  const b = mapBookingRow(row);
  const integrations = getIntegrationsRaw();
  const finalMsg =
    String(message || '').trim() ||
    `Yay! ${b.petName} is fresh, fluffy, and waiting for you at Tidy Paws! 🐾✨ Please come pick them up at Mira Road East whenever you're ready.`;

  const result = await dispatchWhatsappMessage(
    b.customerMobile,
    integrations.whatsapp?.petReadyTemplateName || 'tidy_paws_pet_ready',
    finalMsg
  );

  const phone = normalizePhone91(b.customerMobile);
  res.json({
    ...result,
    fallbackUrl: `https://wa.me/${phone}?text=${encodeURIComponent(finalMsg)}`,
  });
});

app.post('/api/notifications/broadcast', async (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  const { customerIds, messageTemplate, marketingOnly } = req.body as {
    customerIds?: number[];
    messageTemplate?: string;
    marketingOnly?: boolean;
  };
  if (!messageTemplate || !Array.isArray(customerIds) || customerIds.length === 0) {
    res.status(400).json({ error: 'Select at least one customer and enter a message' });
    return;
  }

  const integrations = getIntegrationsRaw();
  const cleanIds = customerIds.map(Number).filter((n) => !Number.isNaN(n) && n > 0);
  if (cleanIds.length === 0) {
    res.status(400).json({ error: 'Valid customer IDs required' });
    return;
  }
  const placeholders = cleanIds.map(() => '?').join(',');
  const users = db
    .prepare(`SELECT * FROM users WHERE id IN (${placeholders}) AND role = 'customer'`)
    .all(...cleanIds) as Record<string, unknown>[];

  const results: { customerName: string; mobile: string; personalizedMessage: string; status: string; waUrl: string }[] = [];

  for (const u of users) {
    if (marketingOnly && !u.marketing_opt_in) continue;
    const mobile = String(u.mobile || '').trim();
    if (!mobile) continue;
    const firstPet = db.prepare('SELECT name FROM pets WHERE owner_id = ? ORDER BY id DESC LIMIT 1').get(Number(u.id)) as
      | { name: string }
      | undefined;
    const custName = `${String(u.first_name)} ${String(u.last_name || '')}`.trim();
    const petName = firstPet?.name || 'your pet';
    const personalized = messageTemplate
      .replace(/\{\{CustomerName\}\}/gi, custName)
      .replace(/\{\{PetName\}\}/gi, petName);

    const dispatch = await dispatchWhatsappMessage(
      mobile,
      integrations.whatsapp?.broadcastTemplateName || 'tidy_paws_broadcast',
      personalized
    );

    results.push({
      customerName: custName,
      mobile,
      personalizedMessage: personalized,
      status: dispatch.status,
      waUrl: `https://wa.me/${normalizePhone91(mobile)}?text=${encodeURIComponent(personalized)}`,
    });
  }

  res.json({ sentCount: results.length, mode: integrations.whatsapp?.mode || 'standby', results });
});

// --- RECEPTION PANEL ROUTES (RECEPTION + OWNER) ---

app.get('/api/reception/bookings', (req, res) => {
  const user = requireReceptionOrOwner(req, res);
  if (!user) return;
  const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  const rows = date
    ? (db.prepare('SELECT * FROM bookings WHERE date = ? ORDER BY time_slot ASC, id DESC').all(date) as Record<string, unknown>[])
    : (db.prepare('SELECT * FROM bookings ORDER BY date DESC, time_slot ASC, id DESC').all() as Record<string, unknown>[]);

  const bookings = rows.map(mapBookingRow).map((b) => (user.role === 'reception' ? { ...b, totalInr: 0 } : b));
  res.json({ bookings });
});

app.patch('/api/reception/bookings/:id/status', (req, res) => {
  const user = requireReceptionOrOwner(req, res);
  if (!user) return;
  const bookingId = Number(req.params.id);
  const status = req.body?.status;
  const allowed = ['confirmed', 'checked_in', 'in_grooming', 'ready_for_pickup', 'completed', 'cancelled'];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  const existing = db.prepare('SELECT id FROM bookings WHERE id = ?').get(bookingId);
  if (!existing) {
    res.status(404).json({ error: 'Booking not found' });
    return;
  }
  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, bookingId);
  const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as Record<string, unknown>;
  const mapped = mapBookingRow(updated);
  res.json({ booking: user.role === 'reception' ? { ...mapped, totalInr: 0 } : mapped });
});

app.put('/api/reception/slots', (req, res) => {
  const user = requireReceptionOrOwner(req, res);
  if (!user) return;
  const { date, timeSlot, capacity, blocked } = req.body as {
    date?: string;
    timeSlot?: string;
    capacity?: number;
    blocked?: boolean;
  };
  const targetDate = date === 'default' ? 'default' : String(date || '').trim();
  if (targetDate !== 'default' && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    res.status(400).json({ error: 'Date must be YYYY-MM-DD or default' });
    return;
  }
  const cleanSlot = String(timeSlot || '').trim();
  const cap = Math.max(0, Math.min(20, Number(capacity ?? 3)));
  const isBlocked = blocked ? 1 : 0;
  if (!cleanSlot) {
    res.status(400).json({ error: 'Time slot is required' });
    return;
  }

  db.prepare('INSERT OR REPLACE INTO slot_configs (date, time_slot, capacity, blocked) VALUES (?, ?, ?, ?)').run(
    targetDate,
    cleanSlot,
    cap,
    isBlocked
  );
  res.json({ updated: true, date: targetDate, timeSlot: cleanSlot, capacity: cap, blocked: Boolean(isBlocked) });
});

// --- OWNER ADMIN ROUTES (OWNER ONLY) ---

app.get('/api/admin/customers', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  const rows = db.prepare("SELECT id, first_name, last_name, email, mobile, marketing_opt_in FROM users WHERE role = 'customer' ORDER BY id DESC").all() as Record<string, unknown>[];
  const customers = rows.map((u) => {
    const pets = db.prepare('SELECT name, breed FROM pets WHERE owner_id = ?').all(Number(u.id)) as { name: string; breed: string }[];
    return {
      id: Number(u.id),
      firstName: String(u.first_name),
      lastName: String(u.last_name || ''),
      email: String(u.email),
      mobile: String(u.mobile || ''),
      marketingOptIn: Boolean(u.marketing_opt_in),
      petNames: pets.map((p) => p.name).join(', ') || '—',
      petBreeds: pets.map((p) => p.breed).filter(Boolean).join(', ') || '—',
    };
  });
  res.json({ customers });
});

app.get('/api/admin/consent-logs', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  const rows = db.prepare('SELECT * FROM consent_logs ORDER BY id DESC LIMIT 200').all() as Record<string, unknown>[];
  res.json({
    logs: rows.map((r) => ({
      id: Number(r.id),
      customerId: r.customer_id === null ? null : Number(r.customer_id),
      customerName: String(r.customer_name),
      customerEmail: String(r.customer_email),
      bookingId: Number(r.booking_id),
      referenceCode: String(r.reference_code),
      acceptedTimestampIst: String(r.accepted_timestamp_ist),
      termsVersion: String(r.terms_version),
      ipAddress: String(r.ip_address),
      deviceInfo: String(r.device_info),
      photoConsent: Boolean(r.photo_consent),
      marketingOptIn: Boolean(r.marketing_opt_in),
      checkboxState: Boolean(r.checkbox_state),
    })),
  });
});

app.get('/api/admin/integrations', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  res.json({ integrations: getMaskedIntegrations() });
});

app.put('/api/admin/integrations', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  const current = getIntegrationsRaw();
  const body = req.body as Record<string, any>;

  const next = {
    payment: {
      paytm: {
        enabled: Boolean(body.payment?.paytm?.enabled ?? current.payment?.paytm?.enabled),
        merchantId: String(body.payment?.paytm?.merchantId ?? current.payment?.paytm?.merchantId ?? ''),
        merchantKey: body.payment?.paytm?.merchantKey
          ? String(body.payment.paytm.merchantKey)
          : String(current.payment?.paytm?.merchantKey || ''),
      },
      phonepe: {
        enabled: Boolean(body.payment?.phonepe?.enabled ?? current.payment?.phonepe?.enabled),
        merchantId: String(body.payment?.phonepe?.merchantId ?? current.payment?.phonepe?.merchantId ?? ''),
        saltKey: body.payment?.phonepe?.saltKey
          ? String(body.payment.phonepe.saltKey)
          : String(current.payment?.phonepe?.saltKey || ''),
      },
      razorpay: {
        enabled: Boolean(body.payment?.razorpay?.enabled ?? current.payment?.razorpay?.enabled),
        keyId: String(body.payment?.razorpay?.keyId ?? current.payment?.razorpay?.keyId ?? ''),
        keySecret: body.payment?.razorpay?.keySecret
          ? String(body.payment.razorpay.keySecret)
          : String(current.payment?.razorpay?.keySecret || ''),
      },
    },
    whatsapp: {
      mode: body.whatsapp?.mode || current.whatsapp?.mode || 'standby',
      senderNumber: String(body.whatsapp?.senderNumber ?? current.whatsapp?.senderNumber ?? '917738480014'),
      partnerEndpoint: String(body.whatsapp?.partnerEndpoint ?? current.whatsapp?.partnerEndpoint ?? ''),
      partnerApiKey: body.whatsapp?.partnerApiKey
        ? String(body.whatsapp.partnerApiKey)
        : String(current.whatsapp?.partnerApiKey || ''),
      partnerTemplateName: String(
        body.whatsapp?.partnerTemplateName ?? current.whatsapp?.partnerTemplateName ?? 'tidy_paws_booking_confirmed'
      ),
      phoneNumberId: String(body.whatsapp?.phoneNumberId ?? current.whatsapp?.phoneNumberId ?? ''),
      businessAccountId: String(body.whatsapp?.businessAccountId ?? current.whatsapp?.businessAccountId ?? ''),
      accessToken: body.whatsapp?.accessToken
        ? String(body.whatsapp.accessToken)
        : String(current.whatsapp?.accessToken || ''),
      graphApiVersion: String(body.whatsapp?.graphApiVersion ?? current.whatsapp?.graphApiVersion ?? 'v26.0'),
      bookingTemplateName: String(
        body.whatsapp?.bookingTemplateName ?? current.whatsapp?.bookingTemplateName ?? 'tidy_paws_booking_confirmed'
      ),
      petReadyTemplateName: String(
        body.whatsapp?.petReadyTemplateName ?? current.whatsapp?.petReadyTemplateName ?? 'tidy_paws_pet_ready'
      ),
      broadcastTemplateName: String(
        body.whatsapp?.broadcastTemplateName ?? current.whatsapp?.broadcastTemplateName ?? 'tidy_paws_broadcast'
      ),
    },
    authEmail: {
      googleEnabled: Boolean(body.authEmail?.googleEnabled ?? current.authEmail?.googleEnabled),
      googleClientId: String(body.authEmail?.googleClientId ?? current.authEmail?.googleClientId ?? ''),
      googleClientSecret: body.authEmail?.googleClientSecret
        ? String(body.authEmail.googleClientSecret)
        : String(current.authEmail?.googleClientSecret || ''),
      emailProvider: body.authEmail?.emailProvider || current.authEmail?.emailProvider || 'standby',
      emailUser: String(body.authEmail?.emailUser ?? current.authEmail?.emailUser ?? ''),
      emailApiKey: body.authEmail?.emailApiKey
        ? String(body.authEmail.emailApiKey)
        : String(current.authEmail?.emailApiKey || ''),
    },
    instagram: {
      graphEnabled: Boolean(body.instagram?.graphEnabled ?? current.instagram?.graphEnabled),
      igUserId: String(body.instagram?.igUserId ?? current.instagram?.igUserId ?? ''),
      igAccessToken: body.instagram?.igAccessToken
        ? String(body.instagram.igAccessToken)
        : String(current.instagram?.igAccessToken || ''),
    },
  };

  db.prepare("INSERT OR REPLACE INTO salon_settings (key, value_json) VALUES ('integrations', ?)").run(JSON.stringify(next));
  res.json({ integrations: getMaskedIntegrations() });
});

app.post('/api/admin/services', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  const { category, petType, name, description, durationMins, priceInr, inclusions } = req.body as {
    category?: string;
    petType?: string;
    name?: string;
    description?: string;
    durationMins?: number;
    priceInr?: number;
    inclusions?: string[];
  };
  if (!name || !priceInr) {
    res.status(400).json({ error: 'Service name and price are required' });
    return;
  }
  const cat = category === 'boarding' ? 'boarding' : 'grooming';
  const pType = petType === 'cat' || petType === 'other' || petType === 'all' ? petType : 'dog';
  const info = db
    .prepare(
      'INSERT INTO services (category, pet_type, name, description, duration_mins, price_inr, inclusions_json, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
    )
    .run(
      cat,
      pType,
      String(name).trim(),
      String(description || '').trim(),
      Math.max(15, Number(durationMins || 60)),
      Math.max(0, Number(priceInr)),
      JSON.stringify(Array.isArray(inclusions) ? inclusions.filter(Boolean) : [])
    );
  const created = db.prepare('SELECT * FROM services WHERE id = ?').get(Number(info.lastInsertRowid)) as Record<string, unknown>;
  res.status(201).json({ service: mapServiceRow(created) });
});

app.put('/api/admin/services/:id', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  const id = Number(req.params.id);
  const { category, petType, name, description, durationMins, priceInr, inclusions, active } = req.body as {
    category?: string;
    petType?: string;
    name?: string;
    description?: string;
    durationMins?: number;
    priceInr?: number;
    inclusions?: string[];
    active?: boolean;
  };
  const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Service not found' });
    return;
  }
  db.prepare(
    'UPDATE services SET category = ?, pet_type = ?, name = ?, description = ?, duration_mins = ?, price_inr = ?, inclusions_json = ?, active = ? WHERE id = ?'
  ).run(
    category === 'boarding' ? 'boarding' : 'grooming',
    petType === 'cat' || petType === 'other' || petType === 'all' ? petType : 'dog',
    String(name ?? existing.name).trim(),
    String(description ?? existing.description).trim(),
    Math.max(15, Number(durationMins ?? existing.duration_mins)),
    Math.max(0, Number(priceInr ?? existing.price_inr)),
    JSON.stringify(Array.isArray(inclusions) ? inclusions : JSON.parse(String(existing.inclusions_json))),
    active === undefined ? Number(existing.active) : active ? 1 : 0,
    id
  );
  const updated = db.prepare('SELECT * FROM services WHERE id = ?').get(id) as Record<string, unknown>;
  res.json({ service: mapServiceRow(updated) });
});

app.delete('/api/admin/services/:id', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  db.prepare('DELETE FROM services WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

app.post('/api/admin/addons', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  const { name, description, priceInr } = req.body as { name?: string; description?: string; priceInr?: number };
  if (!name || priceInr === undefined) {
    res.status(400).json({ error: 'Add-on name and price are required' });
    return;
  }
  const info = db
    .prepare('INSERT INTO addons (name, description, price_inr, active) VALUES (?, ?, ?, 1)')
    .run(String(name).trim(), String(description || '').trim(), Math.max(0, Number(priceInr)));
  const row = db.prepare('SELECT * FROM addons WHERE id = ?').get(Number(info.lastInsertRowid)) as Record<string, unknown>;
  res.status(201).json({
    addon: { id: Number(row.id), name: String(row.name), description: String(row.description), priceInr: Number(row.price_inr), active: true },
  });
});

app.put('/api/admin/addons/:id', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  const id = Number(req.params.id);
  const { name, description, priceInr } = req.body as { name?: string; description?: string; priceInr?: number };
  db.prepare('UPDATE addons SET name = ?, description = ?, price_inr = ? WHERE id = ?').run(
    String(name || '').trim(),
    String(description || '').trim(),
    Math.max(0, Number(priceInr || 0)),
    id
  );
  res.json({ updated: true });
});

app.delete('/api/admin/addons/:id', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  db.prepare('DELETE FROM addons WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

app.post(
  '/api/admin/upload-media',
  express.raw({ type: ['video/*', 'image/*', 'application/octet-stream'], limit: '50mb' }),
  (req, res) => {
    const user = requireOwner(req, res);
    if (!user) return;
    const rawBuf = req.body;
    if (!Buffer.isBuffer(rawBuf) || rawBuf.length === 0) {
      res.status(400).json({ error: 'Empty upload payload' });
      return;
    }
    const kind = String(req.query.kind || '').toLowerCase() === 'video' ? 'video' : 'image';
    const rawName = String(req.query.filename || '');
    const extMatch = rawName.toLowerCase().match(/\.(mp4|webm|mov|jpg|jpeg|png|webp)$/);
    const ext = extMatch ? `.${extMatch[1]}` : kind === 'video' ? '.mp4' : '.jpg';
    const safeName = `${kind}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    const dest = path.join(UPLOADS_DIR, safeName);
    fs.writeFileSync(dest, rawBuf);
    res.status(201).json({ url: `/uploads/${safeName}` });
  }
);

app.put('/api/admin/settings', (req, res) => {
  const user = requireOwner(req, res);
  if (!user) return;
  const currentRow = db.prepare("SELECT value_json FROM salon_settings WHERE key = 'config'").get() as { value_json: string } | undefined;
  const current = currentRow ? JSON.parse(currentRow.value_json) : {};
  const next = { ...current, ...req.body };
  db.prepare("INSERT OR REPLACE INTO salon_settings (key, value_json) VALUES ('config', ?)").run(JSON.stringify(next));
  res.json({ settings: next });
});

// --- SERVER STARTUP ---

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tidy Paws server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
