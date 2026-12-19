import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'tidypaws.db');
export const db = new DatabaseSync(DB_PATH);

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL DEFAULT '',
      mobile TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'customer',
      password_hash TEXT NOT NULL DEFAULT '',
      google_connected INTEGER NOT NULL DEFAULT 0,
      marketing_opt_in INTEGER NOT NULL DEFAULT 0,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff_credentials (
      role TEXT PRIMARY KEY,
      staff_id TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      claimed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      email TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      species TEXT NOT NULL,
      breed TEXT NOT NULL DEFAULT '',
      weight_kg TEXT NOT NULL DEFAULT '',
      age TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      vaccine_status TEXT NOT NULL DEFAULT 'Will bring on visit',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      pet_type TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      duration_mins INTEGER NOT NULL,
      price_inr INTEGER NOT NULL,
      inclusions_json TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS addons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price_inr INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS groomers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      specialty TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS slot_configs (
      date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 3,
      blocked INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (date, time_slot)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_code TEXT NOT NULL UNIQUE,
      customer_id INTEGER,
      pet_id INTEGER,
      service_id INTEGER NOT NULL,
      service_name TEXT NOT NULL,
      category TEXT NOT NULL,
      addon_names_json TEXT NOT NULL DEFAULT '[]',
      groomer_name TEXT NOT NULL DEFAULT 'First available stylist',
      date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      payment_method TEXT NOT NULL DEFAULT 'salon',
      payment_status TEXT NOT NULL DEFAULT 'Pay at Salon',
      total_inr INTEGER NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL,
      customer_mobile TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      pet_name TEXT NOT NULL,
      pet_species TEXT NOT NULL,
      pet_breed TEXT NOT NULL DEFAULT '',
      pet_weight TEXT NOT NULL DEFAULT '',
      pet_age TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS consent_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      booking_id INTEGER NOT NULL,
      reference_code TEXT NOT NULL,
      accepted_timestamp_ist TEXT NOT NULL,
      terms_version TEXT NOT NULL DEFAULT 'v1.0',
      ip_address TEXT NOT NULL DEFAULT 'unknown',
      device_info TEXT NOT NULL DEFAULT '',
      photo_consent INTEGER NOT NULL DEFAULT 0,
      marketing_opt_in INTEGER NOT NULL DEFAULT 0,
      checkbox_state INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel TEXT NOT NULL,
      recipient TEXT NOT NULL,
      template_name TEXT NOT NULL,
      message_preview TEXT NOT NULL,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS salon_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );
  `);

  // Safe schema evolution for existing DBs
  ensureColumn('users', 'google_connected', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('users', 'marketing_opt_in', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('otp_codes', 'attempts', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('bookings', 'payment_status', "TEXT NOT NULL DEFAULT 'Pay at Salon'");

  const serviceCount = db.prepare('SELECT COUNT(*) as c FROM services').get() as { c: number };
  if (serviceCount.c === 0) {
    const insertService = db.prepare(
      'INSERT INTO services (category, pet_type, name, description, duration_mins, price_inr, inclusions_json, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
    );

    const seedServices = [
      ['grooming', 'dog', 'Quick Bath & Blow Dry', 'Refreshing warm bath, gentle tear-free shampoo, fluff blow-dry, and ear wipe.', 45, 799, JSON.stringify(['Warm herbal bath', 'Fluff blow-dry', 'Ear & eye clean', 'Light brush out'])],
      ['grooming', 'dog', 'Spa Bath & Hygiene Trim', 'Deep conditioning spa wash with sanitary, paw-pad, and nail care.', 75, 1199, JSON.stringify(['Conditioning spa soak', 'Sanitary & paw-pad trim', 'Nail clip & file', 'Blueberry facial'])],
      ['grooming', 'dog', 'Full Grooming (Haircut + Bath)', 'Complete breed-standard or teddy styling, bubble bath, fluff dry, and bow.', 120, 1699, JSON.stringify(['Full custom haircut', 'Bubble bath & conditioning', 'Blow-dry styling', 'Nail, ear & sanitary trim'])],
      ['grooming', 'dog', 'Luxe Ozone & De-Shed Spa', 'Therapeutic ozone micro-bubble soak to calm sensitive skin and cut shedding.', 135, 2299, JSON.stringify(['Ozone micro-bubble therapy', 'De-shedding undercoat care', 'Full styling & scissor finish', 'Shea paw & nose balm'])],
      ['grooming', 'cat', 'Gentle Cat Bath & Fluff Dry', 'Stress-free feline warm bath in our quiet cat zone with soft towel & low-decibel dry.', 75, 1399, JSON.stringify(['Quiet feline suite', 'Tearless cat shampoo', 'Low-noise fluff dry', 'Nail tip trim'])],
      ['grooming', 'cat', 'Full Feline Spa & De-Matting', 'Lion cut or tidy trim, gentle knot release, and velvety coat conditioning.', 105, 1899, JSON.stringify(['Full coat brush & de-mat', 'Feline herbal bath', 'Sanitary & belly tidy', 'Ear clean & nail trim'])],
      ['grooming', 'other', 'Gentle Exotic & Small Pet Tidy', 'Calm nail trim, soft brush-out, and hygiene refresh tailored for rabbits, guinea pigs & small companions.', 45, 699, JSON.stringify(['Quiet calm handling', 'Gentle brush & coat tidy', 'Nail tip trim', 'Hygiene wipe'])],
      ['boarding', 'dog', 'Cozy Overnight Stay', 'Climate-controlled private suite with 3 garden walks, meal service & bedtime photo.', 1440, 1499, JSON.stringify(['Private AC suite', '3 supervised play walks', 'Custom meal feeding', 'Evening WhatsApp photo'])],
      ['boarding', 'dog', 'Luxury Spa & Staycation', 'Overnight suite with play-group socialization plus a refreshing Quick Bath before pickup.', 1440, 2199, JSON.stringify(['Private luxury suite', 'Supervised play sessions', 'Quick Bath before checkout', 'Daily video & photo updates'])],
      ['boarding', 'cat', 'Quiet Kitty Condo Stay', 'Multi-level sunny window condo separated from dogs, with gentle play & cuddle time.', 1440, 1199, JSON.stringify(['Dog-free feline lounge', 'Multi-level climbing perch', 'Fresh litter & meal care', 'Daily WhatsApp update'])],
    ];

    for (const s of seedServices) {
      insertService.run(...(s as [string, string, string, string, number, number, string]));
    }
  }

  const addonCount = db.prepare('SELECT COUNT(*) as c FROM addons').get() as { c: number };
  if (addonCount.c === 0) {
    const insertAddon = db.prepare('INSERT INTO addons (name, description, price_inr, active) VALUES (?, ?, ?, 1)');
    const seedAddons: [string, string, number][] = [
      ['Organic Paw & Nose Balm', 'Deeply moisturizing shea and calendula salve for dry pads.', 249],
      ['Gentle De-matting Care', 'Patient, tugging-free detangling treatment for knots.', 399],
      ['Hypoallergenic Oat Shampoo', 'Fragrance-free colloidal oatmeal wash for sensitive skin.', 299],
      ['Ear & Fresh Breath Care', 'Botanical ear cleanse and enzymatic teeth brushing.', 299],
      ['Silk Coat Conditioning Mask', 'Keratin-rich gloss mask for silky, tangle-resistant fur.', 449],
    ];
    for (const a of seedAddons) {
      insertAddon.run(...a);
    }
  }

  const groomerCount = db.prepare('SELECT COUNT(*) as c FROM groomers').get() as { c: number };
  if (groomerCount.c === 0) {
    const insertGroomer = db.prepare('INSERT INTO groomers (name, specialty, active) VALUES (?, ?, 1)');
    insertGroomer.run('Aarav Sharma', 'Doodles, Poodles & Scissor Styling');
    insertGroomer.run('Priya Nair', 'Cats, Puppies & Nervous Pets');
    insertGroomer.run('Kabir Verma', 'Double Coats, Huskies & De-shedding');
  }

  const slotCount = db.prepare('SELECT COUNT(*) as c FROM slot_configs').get() as { c: number };
  if (slotCount.c === 0) {
    const insertSlot = db.prepare('INSERT INTO slot_configs (date, time_slot, capacity, blocked) VALUES (?, ?, ?, 0)');
    const defaultTimes = ['09:30', '11:00', '12:30', '14:30', '16:00', '17:30', '19:00'];
    for (const t of defaultTimes) {
      insertSlot.run('default', t, 3);
    }
  }

  const settingsRow = db.prepare("SELECT value_json FROM salon_settings WHERE key = 'config'").get() as { value_json: string } | undefined;
  if (!settingsRow) {
    const defaultConfig = {
      openHour: '09:30',
      closeHour: '20:00',
      defaultSlotCapacity: 3,
      salonAddress: 'Tidy Paws Luxury Pet Grooming Salon, Mira Road East, Mira-Bhayandar, Maharashtra',
      salonMapUrl: 'https://maps.google.com/?q=Tidy+Paws+Pet+Salon+Mira+Road+East',
      salonWhatsapp: '917738480014',
      instagramUrl: 'https://www.instagram.com/tidypawspetgrooming?knvt=MWlzMmJ3N2VwN3Zhcw==',
      reels: [
        {
          id: 'reel-1',
          url: 'https://www.instagram.com/reel/DSXnnb-jMPM/?hvrq=ejd6ZHkwNTYxM2Rn',
          title: 'Bubble Bath Bliss & Fluff',
          petTag: 'Golden Retriever · Spa Bath',
          coverImage: '/src/assets/images/reel_golden_spa_1797428861754.jpg',
        },
        {
          id: 'reel-2',
          url: 'https://www.instagram.com/reel/DRE7vEsDKiq/?knvt=MXNjcGRndTZ5aXNvYg==',
          title: 'Teddy Bear Trim Glow-Up',
          petTag: 'Shih Tzu · Full Groom',
          coverImage: '/src/assets/images/reel_shih_tzu_1797428862042.jpg',
        },
        {
          id: 'reel-3',
          url: 'https://www.instagram.com/reel/DP34NTjAghQ/?cnvx=bTh1cDlyNmxwNWZm',
          title: 'Calm Persian Brush & Dry',
          petTag: 'Persian Cat · Feline Spa',
          coverImage: '/src/assets/images/reel_persian_cat_1797428865035.jpg',
        },
        {
          id: 'reel-4',
          url: 'https://www.instagram.com/reel/DMSN_HNS07c/?cnvx=MWZqZHEyeWI1NWFqdA==',
          title: 'Scruffy to Cloud-Fluffy',
          petTag: 'Cavapoo · Blow-Dry Magic',
          coverImage: '/src/assets/images/after_fluffy_dog_1797428862162.jpg',
        },
        {
          id: 'reel-5',
          url: 'https://www.instagram.com/reel/DKCRjTVCzYz/?fqnt=cjYwa2s0cTYyd2E2',
          title: 'Kitten First Spa Day',
          petTag: 'Orange Tabby · Gentle Bath',
          coverImage: '/src/assets/images/hero_cat_fluffy_1797428862885.jpg',
        },
        {
          id: 'reel-6',
          url: 'https://www.instagram.com/reel/DMIheaJCIpZ/?bqrl=MTZwMTV1NDliZGZpNA==',
          title: 'Warm Towel & Paw Balm',
          petTag: 'Golden Puppy · Luxe Care',
          coverImage: '/src/assets/images/reel_golden_spa_1797428861754.jpg',
        },
        {
          id: 'reel-7',
          url: 'https://www.instagram.com/reel/DKJ-kPNCyzl/?bqrl=MWJ5bzJ0MmR3ZDU4aw==',
          title: 'Happy Tail Wags After Trim',
          petTag: 'Shih Tzu · Styling',
          coverImage: '/src/assets/images/reel_shih_tzu_1797428862042.jpg',
        },
        {
          id: 'reel-8',
          url: 'https://www.instagram.com/reel/C2MpW6_M72v/?avpt=MW85Znhta2prMnk3aA==',
          title: 'Velvet Coat Finish',
          petTag: 'Persian · De-shedding',
          coverImage: '/src/assets/images/reel_persian_cat_1797428865035.jpg',
        },
      ],
    };
    db.prepare("INSERT INTO salon_settings (key, value_json) VALUES ('config', ?)").run(JSON.stringify(defaultConfig));
  }

  const integrationsRow = db.prepare("SELECT value_json FROM salon_settings WHERE key = 'integrations'").get() as
    | { value_json: string }
    | undefined;
  if (!integrationsRow) {
    const defaultIntegrations = {
      payment: {
        paytm: { enabled: false, merchantId: process.env.PAYTM_MERCHANT_ID || '', merchantKey: process.env.PAYTM_MERCHANT_KEY || '' },
        phonepe: { enabled: false, merchantId: process.env.PHONEPE_MERCHANT_ID || '', saltKey: process.env.PHONEPE_SALT_KEY || '' },
        razorpay: { enabled: false, keyId: process.env.RAZORPAY_KEY_ID || '', keySecret: process.env.RAZORPAY_KEY_SECRET || '' },
      },
      whatsapp: {
        mode: 'standby',
        senderNumber: '917738480014',
        partnerEndpoint: '',
        partnerApiKey: '',
        partnerTemplateName: 'tidy_paws_booking_confirmed',
        phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
        businessAccountId: '',
        accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
        graphApiVersion: 'v26.0',
        bookingTemplateName: 'tidy_paws_booking_confirmed',
        petReadyTemplateName: 'tidy_paws_pet_ready',
        broadcastTemplateName: 'tidy_paws_broadcast',
      },
      authEmail: {
        googleEnabled: false,
        googleClientId: process.env.GOOGLE_CLIENT_ID || '',
        googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
        emailProvider: 'standby',
        emailUser: process.env.SMTP_USER || '',
        emailApiKey: process.env.SMTP_PASS || '',
      },
      instagram: {
        graphEnabled: false,
        igUserId: '',
        igAccessToken: process.env.IG_ACCESS_TOKEN || '',
      },
    };
    db.prepare("INSERT INTO salon_settings (key, value_json) VALUES ('integrations', ?)").run(
      JSON.stringify(defaultIntegrations)
    );
  }
}
