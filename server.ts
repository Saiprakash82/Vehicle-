import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import {
  db,
  initDatabase,
  SERVICE_PRICING_PAISE,
  baseVehicleServiceCostPaise,
  estimateServiceCostPaise,
} from './server/db.ts';
import {
  hashPassword,
  verifyPassword,
  timingSafeCompareString,
  signToken,
  hasEnvAdminPasscode,
  getClaimedAdminUser,
  ensureEnvAdminUser,
  requireAuth,
  requireAdmin,
  type AuthedRequest,
} from './server/auth.ts';
import { runGarageAssistant } from './server/gemini.ts';

initDatabase();

const app = express();
const PORT = 3000;

const uploadBaseDir = path.resolve(process.cwd(), 'uploads', 'inspections');
if (!fs.existsSync(uploadBaseDir)) {
  fs.mkdirSync(uploadBaseDir, { recursive: true });
}

app.use(express.json({ limit: '2mb' }));

// Security headers (iframe-friendly, no X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max per inspection image
    files: 4,
  },
});

function detectImageExtension(buffer: Buffer, mimetype: string): '.jpg' | '.png' | '.webp' | null {
  if (buffer.length < 12) return null;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (isJpeg && (mimetype === 'image/jpeg' || mimetype === 'image/jpg')) return '.jpg';
  if (isPng && mimetype === 'image/png') return '.png';
  if (isWebp && mimetype === 'image/webp') return '.webp';
  return null;
}

function normalizeRegNumber(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  // Auto-format standard Indian RTO registration plates like KA06SF7865 -> KA-06-SF-7865
  const indianMatch = cleaned.match(/^([A-Z]{2})(\d{2})([A-Z]{1,3})(\d{4})$/);
  if (indianMatch) {
    return `${indianMatch[1]}-${indianMatch[2]}-${indianMatch[3]}-${indianMatch[4]}`;
  }
  return raw.trim().toUpperCase().replace(/\s+/g, '-').replace(/-+/g, '-');
}

function maskRegistrationNumber(reg: string): string {
  const clean = reg.trim();
  if (clean.length <= 4) return '••••';
  return `${clean.slice(0, 5)}••${clean.slice(-4)}`;
}

function generateTrackingToken(): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TRK-H95-${rand}`;
}

function generateInvoiceNumber(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 9999);
  return `INV-H95-${year}-${suffix}`;
}

function getRequestOrigin(req: express.Request): string {
  if (process.env.APP_URL && process.env.APP_URL.startsWith('http')) {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function createNotification(params: {
  recipient: string;
  userId?: number | null;
  channel?: 'IN_APP' | 'EMAIL';
  title: string;
  message: string;
}): void {
  db.prepare(
    'INSERT INTO notifications (recipient, user_id, channel, title, message, delivery_status, read_status) VALUES (?, ?, ?, ?, ?, ?, 0)'
  ).run(
    params.recipient,
    params.userId ?? null,
    params.channel ?? 'IN_APP',
    params.title,
    params.message,
    'DELIVERED'
  );
}

function validateAppointmentSlot(appointmentDateStr: string, registrationNumber: string, excludeBookingId?: number): { ok: boolean; error?: string; normalized?: string } {
  const trimmed = appointmentDateStr.trim();
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, error: 'Please select a valid appointment date and time.' };
  }

  // Extract local date components from ISO-like string YYYY-MM-DDTHH:mm
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!match) {
    return { ok: false, error: 'Appointment format must be YYYY-MM-DDTHH:mm.' };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  const localCheck = new Date(year, month - 1, day, hour, minute);
  const dayOfWeek = localCheck.getDay(); // 0 = Sun
  if (dayOfWeek === 0) {
    return { ok: false, error: 'Workshop is closed on Sundays. Business hours are Monday to Saturday, 08:00–19:00.' };
  }
  const totalMinutes = hour * 60 + minute;
  if (totalMinutes < 8 * 60 || totalMinutes > 18 * 60 + 30) {
    return { ok: false, error: 'Appointments must fall within workshop business hours (08:00 to 18:30, Mon–Sat).' };
  }

  const normalized = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}`;
  const slotMs = localCheck.getTime();

  // Check overlapping bookings within +/- 59 minutes
  const activeBookings = db
    .prepare(
      `SELECT id, registration_number, appointment_date
       FROM service_bookings
       WHERE status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS')`
    )
    .all() as Array<{ id: number; registration_number: string; appointment_date: string }>;

  let concurrentBayCount = 0;
  for (const existing of activeBookings) {
    if (excludeBookingId && existing.id === excludeBookingId) continue;
    const em = existing.appointment_date.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if (!em) continue;
    const existingMs = new Date(Number(em[1]), Number(em[2]) - 1, Number(em[3]), Number(em[4]), Number(em[5])).getTime();
    const diffMins = Math.abs(slotMs - existingMs) / 60000;
    if (diffMins < 60) {
      if (existing.registration_number === registrationNumber) {
        return {
          ok: false,
          error: `Vehicle ${registrationNumber} already has an overlapping booking around ${existing.appointment_date.replace('T', ' ')}.`,
        };
      }
      concurrentBayCount += 1;
    }
  }

  if (concurrentBayCount >= 3) {
    return {
      ok: false,
      error: 'All 3 service bays are booked for that hour. Please choose another time slot.',
    };
  }

  return { ok: true, normalized };
}

// ============================================================================
// AUTHENTICATION ROUTES
// ============================================================================

app.get('/api/auth/status', (_req, res) => {
  const envPasscodeActive = hasEnvAdminPasscode();
  const claimedAdmin = getClaimedAdminUser();
  const hasRealClaimedPassword = Boolean(
    claimedAdmin &&
      claimedAdmin.password_hash !== 'ENV_OVERRIDE_ONLY' &&
      claimedAdmin.password_hash !== 'DEMO_PREVIEW_ONLY'
  );
  const adminConfigured = envPasscodeActive || hasRealClaimedPassword;
  res.json({
    adminConfigured,
    requiresFirstRunClaim: !adminConfigured,
    envPasscodeActive,
    demoAdminAvailable: !adminConfigured,
  });
});

app.post('/api/auth/demo', (req, res) => {
  const role = String(req.body?.role || 'ADMIN').toUpperCase();
  if (role !== 'ADMIN' && role !== 'CLIENT') {
    res.status(400).json({ error: 'Demo role must be ADMIN or CLIENT.' });
    return;
  }

  if (role === 'ADMIN') {
    const envPasscodeActive = hasEnvAdminPasscode();
    const claimedAdmin = getClaimedAdminUser();
    const hasRealClaimedPassword = Boolean(
      claimedAdmin &&
        claimedAdmin.password_hash !== 'ENV_OVERRIDE_ONLY' &&
        claimedAdmin.password_hash !== 'DEMO_PREVIEW_ONLY'
    );
    if (envPasscodeActive || hasRealClaimedPassword) {
      res.status(403).json({
        error: 'Admin demo mode is disabled because an administrator password is configured. Please sign in.',
      });
      return;
    }

    let adminRow = claimedAdmin;
    if (!adminRow) {
      const info = db
        .prepare("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'ADMIN')")
        .run('HORNET95 Demo Admin', 'demo.admin@hornet95.in', '+91 98450 00095', 'DEMO_PREVIEW_ONLY');
      adminRow = {
        id: info.lastInsertRowid as number,
        name: 'HORNET95 Demo Admin',
        email: 'demo.admin@hornet95.in',
        phone: '+91 98450 00095',
        password_hash: 'DEMO_PREVIEW_ONLY',
        notify_email: 1,
        notify_in_app: 1,
      };
    }

    const token = signToken(adminRow.id, 'ADMIN');
    res.json({
      token,
      user: {
        id: adminRow.id,
        name: adminRow.name,
        email: adminRow.email,
        phone: adminRow.phone,
        role: 'ADMIN',
        notifyEmail: Boolean(adminRow.notify_email),
        notifyInApp: Boolean(adminRow.notify_in_app),
      },
    });
    return;
  }

  // CLIENT demo user linked to pre-seeded Aarav Deshmukh vehicles & history
  const demoEmail = 'aarav.demo@hornet95.in';
  let clientRow = db
    .prepare("SELECT id, name, email, phone, notify_email, notify_in_app FROM users WHERE email = ? AND role = 'CLIENT'")
    .get(demoEmail) as
    | { id: number; name: string; email: string; phone: string; notify_email: number; notify_in_app: number }
    | undefined;

  if (!clientRow) {
    const info = db
      .prepare("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'CLIENT')")
      .run('Aarav Deshmukh', demoEmail, '+91 98801 11234', 'DEMO_PREVIEW_ONLY');
    clientRow = {
      id: info.lastInsertRowid as number,
      name: 'Aarav Deshmukh',
      email: demoEmail,
      phone: '+91 98801 11234',
      notify_email: 1,
      notify_in_app: 1,
    };
  }

  // Ensure demo client owns seeded sample vehicles so Client Portal is rich immediately
  db.prepare(
    "UPDATE vehicles SET owner_user_id = ? WHERE owner_user_id IS NULL AND registration_number IN ('KA-01-MJ-8842', 'KA-05-KL-2905')"
  ).run(clientRow.id);
  db.prepare(
    "UPDATE notifications SET user_id = ? WHERE user_id IS NULL AND recipient = 'Aarav Deshmukh'"
  ).run(clientRow.id);

  const token = signToken(clientRow.id, 'CLIENT');
  res.json({
    token,
    user: {
      id: clientRow.id,
      name: clientRow.name,
      email: clientRow.email,
      phone: clientRow.phone,
      role: 'CLIENT',
      notifyEmail: Boolean(clientRow.notify_email),
      notifyInApp: Boolean(clientRow.notify_in_app),
    },
  });
});

app.post('/api/auth/admin/claim', (req, res) => {
  if (hasEnvAdminPasscode()) {
    res.status(409).json({ error: 'Admin passcode is managed via server environment configuration. Use Admin Sign In.' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '+91 98450 00095';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (name.length < 2 || !email.includes('@') || password.length < 8) {
    res.status(400).json({ error: 'Provide your name, a valid email, and a password of at least 8 characters.' });
    return;
  }

  const claimTx = db.transaction(() => {
    const existingAdmin = getClaimedAdminUser();
    if (
      existingAdmin &&
      existingAdmin.password_hash !== 'ENV_OVERRIDE_ONLY' &&
      existingAdmin.password_hash !== 'DEMO_PREVIEW_ONLY'
    ) {
      return null;
    }

    const passwordHash = hashPassword(password);
    if (existingAdmin && existingAdmin.password_hash === 'DEMO_PREVIEW_ONLY') {
      const conflictEmail = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, existingAdmin.id);
      if (conflictEmail) throw new Error('EMAIL_IN_USE');
      db.prepare('UPDATE users SET name = ?, email = ?, phone = ?, password_hash = ? WHERE id = ?').run(
        name,
        email,
        phone || '+91 98450 00095',
        passwordHash,
        existingAdmin.id
      );
      return {
        id: existingAdmin.id,
        name,
        email,
        phone: phone || '+91 98450 00095',
        role: 'ADMIN' as const,
        notifyEmail: true,
        notifyInApp: true,
      };
    }

    const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existingEmail) {
      throw new Error('EMAIL_IN_USE');
    }
    const info = db
      .prepare("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'ADMIN')")
      .run(name, email, phone || '+91 98450 00095', passwordHash);
    return {
      id: info.lastInsertRowid as number,
      name,
      email,
      phone: phone || '+91 98450 00095',
      role: 'ADMIN' as const,
      notifyEmail: true,
      notifyInApp: true,
    };
  });

  try {
    const admin = claimTx();
    if (!admin) {
      res.status(409).json({ error: 'Workshop administrator account has already been claimed. Please sign in.' });
      return;
    }
    const token = signToken(admin.id, 'ADMIN');
    res.status(201).json({ token, user: admin });
  } catch (err) {
    if (err instanceof Error && err.message === 'EMAIL_IN_USE') {
      res.status(409).json({ error: 'That email address is already registered.' });
      return;
    }
    res.status(500).json({ error: 'Unable to complete administrator setup.' });
  }
});

app.post('/api/auth/admin/login', (req, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

  if (!password) {
    res.status(400).json({ error: 'Password is required.' });
    return;
  }

  if (hasEnvAdminPasscode()) {
    const envPass = process.env.ADMIN_PASSCODE!.trim();
    if (!timingSafeCompareString(password, envPass)) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }
    const adminRow = ensureEnvAdminUser();
    const token = signToken(adminRow.id, 'ADMIN');
    res.json({
      token,
      user: {
        id: adminRow.id,
        name: adminRow.name,
        email: adminRow.email,
        phone: adminRow.phone,
        role: 'ADMIN',
        notifyEmail: Boolean(adminRow.notify_email),
        notifyInApp: Boolean(adminRow.notify_in_app),
      },
    });
    return;
  }

  const adminRow = getClaimedAdminUser();
  if (!adminRow || adminRow.password_hash === 'ENV_OVERRIDE_ONLY' || adminRow.password_hash === 'DEMO_PREVIEW_ONLY') {
    res.status(400).json({ error: 'Administrator password has not been claimed yet. Use Demo Admin or complete first-run setup.' });
    return;
  }
  if (email && adminRow.email.toLowerCase() !== email) {
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }
  if (!verifyPassword(password, adminRow.password_hash)) {
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }

  const token = signToken(adminRow.id, 'ADMIN');
  res.json({
    token,
    user: {
      id: adminRow.id,
      name: adminRow.name,
      email: adminRow.email,
      phone: adminRow.phone,
      role: 'ADMIN',
      notifyEmail: Boolean(adminRow.notify_email),
      notifyInApp: Boolean(adminRow.notify_in_app),
    },
  });
});

app.post('/api/auth/client/register', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const rawVehicleNumber = typeof req.body?.vehicleNumber === 'string' ? req.body.vehicleNumber.trim() : '';
  const vehicleType = String(req.body?.vehicleType || 'CAR').toUpperCase() === 'BIKE' ? 'BIKE' : 'CAR';
  const vehicleBrand = typeof req.body?.vehicleBrand === 'string' ? req.body.vehicleBrand.trim() : '';
  const vehicleModel = typeof req.body?.vehicleModel === 'string' ? req.body.vehicleModel.trim() : '';
  const vehicleYear = Number(req.body?.vehicleYear) || new Date().getFullYear();

  if (name.length < 2 || !email.includes('@') || phone.length < 7 || password.length < 6) {
    res.status(400).json({ error: 'Provide full name, valid email, phone number, and a password of at least 6 characters.' });
    return;
  }

  const normalizedPlate = rawVehicleNumber ? normalizeRegNumber(rawVehicleNumber) : '';
  if (normalizedPlate && !/^[A-Z]{2}-\d{2}-[A-Z]{1,3}-\d{4}$/.test(normalizedPlate)) {
    res.status(400).json({ error: 'Vehicle number must match standard registration format, e.g. KA-06-SF-7865.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  if (normalizedPlate) {
    const existingPlate = db
      .prepare('SELECT registration_number FROM vehicles WHERE registration_number = ?')
      .get(normalizedPlate);
    if (existingPlate) {
      res.status(409).json({ error: `Vehicle number ${normalizedPlate} is already registered.` });
      return;
    }
  }

  const registerTx = db.transaction(() => {
    const passwordHash = hashPassword(password);
    const info = db
      .prepare("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'CLIENT')")
      .run(name, email, phone, passwordHash);
    const userId = info.lastInsertRowid as number;

    // Automatically link any pre-existing vehicles matching this phone number
    db.prepare('UPDATE vehicles SET owner_user_id = ? WHERE owner_user_id IS NULL AND owner_phone = ?').run(userId, phone);

    // Register the initial vehicle provided during sign up (e.g. KA-06-SF-7865)
    if (normalizedPlate) {
      db.prepare(
        'INSERT INTO vehicles (registration_number, vehicle_type, brand, model, year, owner_name, owner_phone, owner_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        normalizedPlate,
        vehicleType,
        vehicleBrand || (vehicleType === 'BIKE' ? 'Honda' : 'Maruti Suzuki'),
        vehicleModel || (vehicleType === 'BIKE' ? 'Hornet 2.0' : 'Standard'),
        vehicleYear,
        name,
        phone,
        userId
      );
    }

    createNotification({
      recipient: name,
      userId,
      channel: 'IN_APP',
      title: 'Welcome to HORNET95 Client Portal',
      message: normalizedPlate
        ? `Your vehicle ${normalizedPlate} is registered and ready for online service booking and live QR tracking.`
        : 'Register your car or motorcycle to schedule service slots, track repairs via QR, and review inspection reports.',
    });

    return userId;
  });

  const userId = registerTx();
  const token = signToken(userId, 'CLIENT');
  res.status(201).json({
    token,
    user: {
      id: userId,
      name,
      email,
      phone,
      role: 'CLIENT',
      notifyEmail: true,
      notifyInApp: true,
    },
  });
});

app.post('/api/auth/client/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const row = db
    .prepare("SELECT id, name, email, phone, password_hash, role, notify_email, notify_in_app FROM users WHERE email = ? AND role = 'CLIENT'")
    .get(email) as
    | {
        id: number;
        name: string;
        email: string;
        phone: string;
        password_hash: string;
        role: 'CLIENT';
        notify_email: number;
        notify_in_app: number;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signToken(row.id, 'CLIENT');
  res.json({
    token,
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: 'CLIENT',
      notifyEmail: Boolean(row.notify_email),
      notifyInApp: Boolean(row.notify_in_app),
    },
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/preferences', requireAuth, (req: AuthedRequest, res) => {
  const notifyEmail = req.body?.notifyEmail ? 1 : 0;
  const notifyInApp = req.body?.notifyInApp ? 1 : 0;
  db.prepare('UPDATE users SET notify_email = ?, notify_in_app = ? WHERE id = ?').run(notifyEmail, notifyInApp, req.user!.id);
  res.json({
    user: {
      ...req.user!,
      notifyEmail: Boolean(notifyEmail),
      notifyInApp: Boolean(notifyInApp),
    },
  });
});

// ============================================================================
// PUBLIC CUSTOMER-SAFE ROUTES (Landing, Pricing, QR Tracking)
// ============================================================================

app.get('/api/public/overview', (_req, res) => {
  const reviews = db
    .prepare(
      `SELECT f.id, f.customer_name, f.rating, f.comments, f.created_at,
              v.vehicle_type, v.brand, v.model
       FROM feedback f
       JOIN vehicles v ON v.registration_number = f.registration_number
       ORDER BY f.created_at DESC
       LIMIT 6`
    )
    .all();

  const stats = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM service_bookings WHERE status = 'COMPLETED') as completedServices,
        (SELECT COUNT(*) FROM mechanics WHERE available = 1) as activeSpecialists,
        (SELECT ROUND(AVG(rating), 1) FROM feedback) as avgRating,
        (SELECT COUNT(*) FROM feedback) as reviewCount`
    )
    .get() as { completedServices: number; activeSpecialists: number; avgRating: number | null; reviewCount: number };

  const sampleTokens = db
    .prepare(
      `SELECT sb.tracking_token as token, v.brand, v.model, v.vehicle_type as vehicleType, sb.status
       FROM service_bookings sb
       JOIN vehicles v ON v.registration_number = sb.registration_number
       WHERE sb.status IN ('IN_PROGRESS', 'CONFIRMED', 'PENDING')
       ORDER BY sb.id ASC
       LIMIT 3`
    )
    .all();

  res.json({
    pricing: Object.entries(SERVICE_PRICING_PAISE).map(([key, val]) => ({
      code: key,
      label: val.label,
      carPricePaise: val.car,
      bikePricePaise: val.bike,
      durationMins: val.durationMins,
    })),
    businessHours: 'Monday – Saturday, 08:00 – 19:00',
    stats: {
      completedServices: stats.completedServices,
      activeSpecialists: stats.activeSpecialists,
      avgRating: stats.avgRating ?? 4.9,
      reviewCount: stats.reviewCount,
    },
    sampleTokens,
    reviews,
  });
});

app.get('/api/public/track/:token', (req, res) => {
  const token = String(req.params.token || '').trim().toUpperCase();
  if (!token || token.length < 6 || token.length > 40) {
    res.status(400).json({ error: 'Invalid tracking code format.' });
    return;
  }

  const booking = db
    .prepare(
      `SELECT sb.id, sb.tracking_token, sb.registration_number, sb.service_type, sb.appointment_date,
              sb.status, sb.created_at,
              v.vehicle_type, v.brand, v.model, v.year,
              m.specialization as mechanic_specialization
       FROM service_bookings sb
       JOIN vehicles v ON v.registration_number = sb.registration_number
       LEFT JOIN mechanics m ON m.id = sb.assigned_mechanic_id
       WHERE UPPER(sb.tracking_token) = ?`
    )
    .get(token) as
    | {
        id: number;
        tracking_token: string;
        registration_number: string;
        service_type: string;
        appointment_date: string;
        status: string;
        created_at: string;
        vehicle_type: string;
        brand: string;
        model: string;
        year: number;
        mechanic_specialization: string | null;
      }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: `No active service record found for tracking code "${token}".` });
    return;
  }

  const latestInspection = db
    .prepare(
      `SELECT condition_status, inspection_notes, checklist_json, photos_json, inspection_date
       FROM inspections
       WHERE booking_id = ? OR registration_number = ?
       ORDER BY inspection_date DESC
       LIMIT 1`
    )
    .get(booking.id, booking.registration_number) as
    | {
        condition_status: string;
        inspection_notes: string;
        checklist_json: string;
        photos_json: string;
        inspection_date: string;
      }
    | undefined;

  // Strictly customer-safe response: NO owner phone, NO email, NO internal pricing
  res.json({
    trackingToken: booking.tracking_token,
    maskedRegistration: maskRegistrationNumber(booking.registration_number),
    vehicleType: booking.vehicle_type,
    vehicleDisplay: `${booking.year} ${booking.brand} ${booking.model}`,
    serviceType: booking.service_type,
    serviceLabel: SERVICE_PRICING_PAISE[booking.service_type]?.label || booking.service_type,
    appointmentDate: booking.appointment_date,
    status: booking.status,
    specialistBay: booking.mechanic_specialization || 'Awaiting Bay Assignment',
    inspection: latestInspection
      ? {
          conditionStatus: latestInspection.condition_status,
          summaryNotes: latestInspection.inspection_notes,
          checklist: JSON.parse(latestInspection.checklist_json || '{}'),
          photos: JSON.parse(latestInspection.photos_json || '[]'),
          inspectionDate: latestInspection.inspection_date,
        }
      : null,
  });
});

app.get('/api/public/qr/:token', async (req, res) => {
  const token = String(req.params.token || '').trim().toUpperCase();
  const exists = db
    .prepare('SELECT tracking_token FROM service_bookings WHERE UPPER(tracking_token) = ?')
    .get(token) as { tracking_token: string } | undefined;
  if (!exists) {
    res.status(404).json({ error: 'Tracking token not found.' });
    return;
  }

  const origin = getRequestOrigin(req);
  const trackingUrl = `${origin}/?track=${encodeURIComponent(exists.tracking_token)}`;

  try {
    const qrDataUrl = await QRCode.toDataURL(trackingUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#11161C', light: '#FFFFFF' },
    });
    res.json({
      trackingToken: exists.tracking_token,
      trackingUrl,
      qrDataUrl,
    });
  } catch {
    res.status(500).json({ error: 'Failed to generate QR code.' });
  }
});

// ============================================================================
// VEHICLES (Car & Bike Polymorphic Registry)
// ============================================================================

app.get('/api/vehicles', requireAuth, (req: AuthedRequest, res) => {
  const rows =
    req.user!.role === 'ADMIN'
      ? db.prepare('SELECT * FROM vehicles ORDER BY created_at DESC').all()
      : db.prepare('SELECT * FROM vehicles WHERE owner_user_id = ? ORDER BY created_at DESC').all(req.user!.id);

  const mapped = (rows as Array<Record<string, unknown>>).map((v) => ({
    registrationNumber: v.registration_number,
    vehicleType: v.vehicle_type,
    brand: v.brand,
    model: v.model,
    year: v.year,
    ownerName: v.owner_name,
    ownerPhone: v.owner_phone,
    ownerUserId: v.owner_user_id,
    baseServiceCostPaise: baseVehicleServiceCostPaise(String(v.vehicle_type)),
    createdAt: v.created_at,
  }));

  res.json({ vehicles: mapped });
});

app.post('/api/vehicles', requireAuth, (req: AuthedRequest, res) => {
  const registrationNumber = normalizeRegNumber(String(req.body?.registrationNumber || ''));
  const vehicleType = String(req.body?.vehicleType || 'CAR').toUpperCase();
  const brand = String(req.body?.brand || '').trim();
  const model = String(req.body?.model || '').trim();
  const year = Number(req.body?.year) || new Date().getFullYear();
  const ownerName =
    req.user!.role === 'CLIENT'
      ? req.user!.name
      : String(req.body?.ownerName || '').trim();
  const ownerPhone =
    req.user!.role === 'CLIENT'
      ? req.user!.phone
      : String(req.body?.ownerPhone || '').trim();

  if (!/^[A-Z]{2}-\d{2}-[A-Z]{1,3}-\d{4}$/.test(registrationNumber)) {
    res.status(400).json({ error: 'Vehicle number must follow registration format like KA-06-SF-7865.' });
    return;
  }

  if (!['CAR', 'BIKE'].includes(vehicleType) || !brand || !model || !ownerName || !ownerPhone) {
    res.status(400).json({ error: 'Complete registration number, vehicle type (CAR/BIKE), brand, model, and owner details.' });
    return;
  }

  const existing = db.prepare('SELECT registration_number FROM vehicles WHERE registration_number = ?').get(registrationNumber);
  if (existing) {
    res.status(409).json({ error: `Vehicle ${registrationNumber} is already registered.` });
    return;
  }

  const ownerUserId = req.user!.role === 'CLIENT' ? req.user!.id : null;
  db.prepare(
    'INSERT INTO vehicles (registration_number, vehicle_type, brand, model, year, owner_name, owner_phone, owner_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(registrationNumber, vehicleType, brand, model, year, ownerName, ownerPhone, ownerUserId);

  res.status(201).json({
    vehicle: {
      registrationNumber,
      vehicleType,
      brand,
      model,
      year,
      ownerName,
      ownerPhone,
      ownerUserId,
      baseServiceCostPaise: baseVehicleServiceCostPaise(vehicleType),
    },
  });
});

app.put('/api/vehicles/:reg', requireAuth, (req: AuthedRequest, res) => {
  const reg = normalizeRegNumber(req.params.reg);
  const existing = db.prepare('SELECT * FROM vehicles WHERE registration_number = ?').get(reg) as
    | { owner_user_id: number | null; vehicle_type: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  if (req.user!.role !== 'ADMIN' && existing.owner_user_id !== req.user!.id) {
    res.status(403).json({ error: 'You do not have permission to edit this vehicle.' });
    return;
  }

  const vehicleType = String(req.body?.vehicleType || existing.vehicle_type).toUpperCase();
  const brand = String(req.body?.brand || '').trim();
  const model = String(req.body?.model || '').trim();
  const year = Number(req.body?.year) || 2023;
  const ownerName = String(req.body?.ownerName || '').trim();
  const ownerPhone = String(req.body?.ownerPhone || '').trim();

  if (!['CAR', 'BIKE'].includes(vehicleType) || !brand || !model || !ownerName || !ownerPhone) {
    res.status(400).json({ error: 'Invalid vehicle update fields.' });
    return;
  }

  db.prepare(
    'UPDATE vehicles SET vehicle_type = ?, brand = ?, model = ?, year = ?, owner_name = ?, owner_phone = ? WHERE registration_number = ?'
  ).run(vehicleType, brand, model, year, ownerName, ownerPhone, reg);

  res.json({ ok: true });
});

app.delete('/api/vehicles/:reg', requireAdmin, (req, res) => {
  const reg = normalizeRegNumber(req.params.reg);
  const info = db.prepare('DELETE FROM vehicles WHERE registration_number = ?').run(reg);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  res.json({ ok: true });
});

// ============================================================================
// MECHANIC MANAGEMENT
// ============================================================================

app.get('/api/mechanics', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT m.*,
        (SELECT COUNT(*) FROM service_bookings sb WHERE sb.assigned_mechanic_id = m.id AND sb.status IN ('CONFIRMED', 'IN_PROGRESS')) as activeJobs,
        (SELECT COUNT(*) FROM service_bookings sb WHERE sb.assigned_mechanic_id = m.id AND sb.status = 'COMPLETED') as completedJobs
       FROM mechanics m
       ORDER BY m.id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    mechanics: rows.map((m) => ({
      id: m.id,
      name: m.name,
      phone: m.phone,
      specialization: m.specialization,
      available: Boolean(m.available),
      activeJobs: Number(m.activeJobs || 0),
      completedJobs: Number(m.completedJobs || 0),
    })),
  });
});

app.post('/api/mechanics', requireAdmin, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const specialization = String(req.body?.specialization || '').trim();
  const available = req.body?.available === false ? 0 : 1;

  if (name.length < 2 || phone.length < 7 || specialization.length < 2) {
    res.status(400).json({ error: 'Provide mechanic name, phone, and specialization.' });
    return;
  }

  const info = db
    .prepare('INSERT INTO mechanics (name, phone, specialization, available) VALUES (?, ?, ?, ?)')
    .run(name, phone, specialization, available);

  res.status(201).json({
    mechanic: {
      id: info.lastInsertRowid,
      name,
      phone,
      specialization,
      available: Boolean(available),
      activeJobs: 0,
      completedJobs: 0,
    },
  });
});

app.patch('/api/mechanics/:id/availability', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const available = req.body?.available ? 1 : 0;
  const info = db.prepare('UPDATE mechanics SET available = ? WHERE id = ?').run(available, id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Mechanic not found.' });
    return;
  }
  res.json({ ok: true, available: Boolean(available) });
});

app.delete('/api/mechanics/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM mechanics WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Mechanic not found.' });
    return;
  }
  res.json({ ok: true });
});

// ============================================================================
// ONLINE SERVICE BOOKINGS (Validation, Business Hours, Conflict Checks, QR)
// ============================================================================

app.get('/api/bookings', requireAuth, (req: AuthedRequest, res) => {
  const baseQuery = `
    SELECT sb.*, v.vehicle_type, v.brand, v.model, v.owner_name, v.owner_phone, v.owner_user_id,
           m.name as mechanic_name, m.specialization as mechanic_specialization
    FROM service_bookings sb
    JOIN vehicles v ON v.registration_number = sb.registration_number
    LEFT JOIN mechanics m ON m.id = sb.assigned_mechanic_id
  `;

  const rows =
    req.user!.role === 'ADMIN'
      ? db.prepare(`${baseQuery} ORDER BY sb.appointment_date DESC`).all()
      : db.prepare(`${baseQuery} WHERE v.owner_user_id = ? OR sb.created_by_user_id = ? ORDER BY sb.appointment_date DESC`).all(req.user!.id, req.user!.id);

  const mapped = (rows as Array<Record<string, unknown>>).map((b) => ({
    id: b.id,
    registrationNumber: b.registration_number,
    vehicleType: b.vehicle_type,
    vehicleDisplay: `${b.brand} ${b.model}`,
    ownerName: b.owner_name,
    ownerPhone: b.owner_phone,
    serviceType: b.service_type,
    serviceLabel: SERVICE_PRICING_PAISE[String(b.service_type)]?.label || String(b.service_type),
    appointmentDate: b.appointment_date,
    status: b.status,
    assignedMechanicId: b.assigned_mechanic_id,
    mechanicName: b.mechanic_name || null,
    mechanicSpecialization: b.mechanic_specialization || null,
    estimatedCostPaise: b.estimated_cost_paise,
    notes: b.notes,
    trackingToken: b.tracking_token,
    createdAt: b.created_at,
  }));

  res.json({ bookings: mapped });
});

app.post('/api/bookings', requireAuth, (req: AuthedRequest, res) => {
  const registrationNumber = normalizeRegNumber(String(req.body?.registrationNumber || ''));
  const serviceType = String(req.body?.serviceType || 'GENERAL_SERVICE').toUpperCase();
  const appointmentDate = String(req.body?.appointmentDate || '');
  const notes = String(req.body?.notes || '').trim().slice(0, 600);
  const assignedMechanicId = req.user!.role === 'ADMIN' && req.body?.assignedMechanicId ? Number(req.body.assignedMechanicId) : null;

  const vehicle = db
    .prepare('SELECT * FROM vehicles WHERE registration_number = ?')
    .get(registrationNumber) as
    | { registration_number: string; vehicle_type: string; brand: string; model: string; owner_name: string; owner_user_id: number | null }
    | undefined;

  if (!vehicle) {
    res.status(404).json({ error: `Vehicle ${registrationNumber} is not registered. Please add the vehicle first.` });
    return;
  }

  if (req.user!.role === 'CLIENT' && vehicle.owner_user_id !== req.user!.id) {
    res.status(403).json({ error: 'You can only book service appointments for your own registered vehicles.' });
    return;
  }

  if (!SERVICE_PRICING_PAISE[serviceType]) {
    res.status(400).json({ error: 'Invalid service type selected.' });
    return;
  }

  const slotCheck = validateAppointmentSlot(appointmentDate, registrationNumber);
  if (!slotCheck.ok) {
    res.status(400).json({ error: slotCheck.error });
    return;
  }

  const estimatedCostPaise = estimateServiceCostPaise(vehicle.vehicle_type, serviceType);
  const trackingToken = generateTrackingToken();
  const initialStatus = req.user!.role === 'ADMIN' && assignedMechanicId ? 'CONFIRMED' : 'PENDING';

  const info = db
    .prepare(
      `INSERT INTO service_bookings (
        registration_number, service_type, appointment_date, status, assigned_mechanic_id, estimated_cost_paise, notes, tracking_token, created_by_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      registrationNumber,
      serviceType,
      slotCheck.normalized,
      initialStatus,
      assignedMechanicId,
      estimatedCostPaise,
      notes,
      trackingToken,
      req.user!.id
    );

  createNotification({
    recipient: vehicle.owner_name,
    userId: vehicle.owner_user_id,
    channel: 'IN_APP',
    title: `Booking Received — ${registrationNumber}`,
    message: `${SERVICE_PRICING_PAISE[serviceType].label} scheduled for ${slotCheck.normalized!.replace('T', ' ')}. Tracking code: ${trackingToken}.`,
  });

  res.status(201).json({
    id: info.lastInsertRowid,
    trackingToken,
    estimatedCostPaise,
    status: initialStatus,
  });
});

app.patch('/api/bookings/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare(
      `SELECT sb.*, v.owner_name, v.owner_user_id
       FROM service_bookings sb
       JOIN vehicles v ON v.registration_number = sb.registration_number
       WHERE sb.id = ?`
    )
    .get(id) as
    | {
        id: number;
        registration_number: string;
        status: string;
        assigned_mechanic_id: number | null;
        tracking_token: string;
        owner_name: string;
        owner_user_id: number | null;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  // Clients may only cancel their own PENDING/CONFIRMED booking
  if (req.user!.role === 'CLIENT') {
    if (existing.owner_user_id !== req.user!.id) {
      res.status(403).json({ error: 'Not authorized to modify this booking.' });
      return;
    }
    if (req.body?.status !== 'CANCELLED' || !['PENDING', 'CONFIRMED'].includes(existing.status)) {
      res.status(403).json({ error: 'Clients can only cancel upcoming bookings.' });
      return;
    }
    db.prepare("UPDATE service_bookings SET status = 'CANCELLED' WHERE id = ?").run(id);
    res.json({ ok: true });
    return;
  }

  const nextStatus = req.body?.status ? String(req.body.status).toUpperCase() : existing.status;
  if (!['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid booking status.' });
    return;
  }

  const nextMechanicId =
    req.body?.assignedMechanicId !== undefined
      ? req.body.assignedMechanicId === null || req.body.assignedMechanicId === ''
        ? null
        : Number(req.body.assignedMechanicId)
      : existing.assigned_mechanic_id;

  db.prepare('UPDATE service_bookings SET status = ?, assigned_mechanic_id = ? WHERE id = ?').run(
    nextStatus,
    nextMechanicId,
    id
  );

  if (nextStatus !== existing.status) {
    createNotification({
      recipient: existing.owner_name,
      userId: existing.owner_user_id,
      channel: 'EMAIL',
      title: `Service Status Update: ${nextStatus.replace('_', ' ')}`,
      message: `Your vehicle ${existing.registration_number} booking is now ${nextStatus.replace('_', ' ')}. Live tracker: ${existing.tracking_token}.`,
    });
  }

  res.json({ ok: true });
});

// ============================================================================
// SPARE PARTS INVENTORY (Transactional Deduction & Low-Stock Alerts)
// ============================================================================

app.get('/api/parts', requireAdmin, (_req, res) => {
  const parts = db.prepare('SELECT * FROM spare_parts ORDER BY part_name ASC').all() as Array<Record<string, unknown>>;
  const usages = db
    .prepare(
      `SELECT pu.*, sp.part_name, sp.part_number, sb.registration_number
       FROM part_usages pu
       JOIN spare_parts sp ON sp.id = pu.part_id
       LEFT JOIN service_bookings sb ON sb.id = pu.booking_id
       ORDER BY pu.created_at DESC
       LIMIT 30`
    )
    .all();

  res.json({
    parts: parts.map((p) => ({
      id: p.id,
      partName: p.part_name,
      partNumber: p.part_number,
      category: p.category,
      quantity: Number(p.quantity),
      pricePaise: Number(p.price_paise),
      minimumStock: Number(p.minimum_stock),
      isLowStock: Number(p.quantity) <= Number(p.minimum_stock),
      updatedAt: p.updated_at,
    })),
    usages,
  });
});

app.post('/api/parts', requireAdmin, (req, res) => {
  const partName = String(req.body?.partName || '').trim();
  const partNumber = String(req.body?.partNumber || '').trim().toUpperCase();
  const category = String(req.body?.category || 'General').trim();
  const quantity = Math.floor(Number(req.body?.quantity));
  const priceRupees = Number(req.body?.priceRupees);
  const minimumStock = Math.floor(Number(req.body?.minimumStock ?? 5));

  if (!partName || !partNumber || Number.isNaN(quantity) || quantity < 0 || Number.isNaN(priceRupees) || priceRupees < 0 || minimumStock < 0) {
    res.status(400).json({ error: 'Provide valid part name, part number, non-negative quantity, price, and minimum stock.' });
    return;
  }

  const pricePaise = Math.round(priceRupees * 100);
  try {
    const info = db
      .prepare(
        'INSERT INTO spare_parts (part_name, part_number, category, quantity, price_paise, minimum_stock) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(partName, partNumber, category, quantity, pricePaise, minimumStock);
    res.status(201).json({ id: info.lastInsertRowid });
  } catch {
    res.status(409).json({ error: `Part number ${partNumber} already exists in inventory.` });
  }
});

app.post('/api/parts/:id/restock', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const amount = Math.floor(Number(req.body?.quantity));
  if (Number.isNaN(amount) || amount <= 0) {
    res.status(400).json({ error: 'Restock quantity must be a positive integer.' });
    return;
  }

  const info = db
    .prepare("UPDATE spare_parts SET quantity = quantity + ?, updated_at = datetime('now') WHERE id = ?")
    .run(amount, id);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Spare part not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/parts/:id/deduct', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const quantityUsed = Math.floor(Number(req.body?.quantity));
  const bookingId = req.body?.bookingId ? Number(req.body.bookingId) : null;
  const note = String(req.body?.note || '').trim().slice(0, 300);

  if (Number.isNaN(quantityUsed) || quantityUsed <= 0) {
    res.status(400).json({ error: 'Deduction quantity must be a positive integer.' });
    return;
  }

  const deductTx = db.transaction(() => {
    const part = db.prepare('SELECT * FROM spare_parts WHERE id = ?').get(id) as
      | { id: number; part_name: string; part_number: string; quantity: number; price_paise: number; minimum_stock: number }
      | undefined;
    if (!part) {
      throw new Error('NOT_FOUND');
    }
    if (part.quantity < quantityUsed) {
      throw new Error(`INSUFFICIENT_STOCK:${part.quantity}`);
    }

    const updatedQty = part.quantity - quantityUsed;
    db.prepare("UPDATE spare_parts SET quantity = ?, updated_at = datetime('now') WHERE id = ?").run(updatedQty, id);

    db.prepare(
      'INSERT INTO part_usages (part_id, booking_id, quantity_used, unit_price_paise, note) VALUES (?, ?, ?, ?, ?)'
    ).run(id, bookingId, quantityUsed, part.price_paise, note || 'Workshop service consumption');

    if (updatedQty <= part.minimum_stock) {
      createNotification({
        recipient: 'Workshop Admin',
        channel: 'IN_APP',
        title: `Low Stock Alert: ${part.part_name}`,
        message: `${part.part_name} (${part.part_number}) is now at ${updatedQty} units (minimum threshold: ${part.minimum_stock}).`,
      });
    }

    return { remainingQuantity: updatedQty, isLowStock: updatedQty <= part.minimum_stock };
  });

  try {
    const result = deductTx();
    res.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      res.status(404).json({ error: 'Spare part not found.' });
      return;
    }
    if (err instanceof Error && err.message.startsWith('INSUFFICIENT_STOCK:')) {
      const available = err.message.split(':')[1];
      res.status(400).json({ error: `Cannot deduct ${quantityUsed} units. Only ${available} available in stock.` });
      return;
    }
    res.status(500).json({ error: 'Transactional stock deduction failed.' });
  }
});

app.delete('/api/parts/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  try {
    const info = db.prepare('DELETE FROM spare_parts WHERE id = ?').run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Spare part not found.' });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: 'Cannot delete a part linked to existing service usage history.' });
  }
});

// ============================================================================
// DIGITAL VEHICLE INSPECTIONS (DVI + Secure Photo Uploads)
// ============================================================================

app.get('/api/inspections', requireAuth, (req: AuthedRequest, res) => {
  const baseQuery = `
    SELECT i.*, v.vehicle_type, v.brand, v.model, v.owner_name, v.owner_user_id
    FROM inspections i
    JOIN vehicles v ON v.registration_number = i.registration_number
  `;

  const rows =
    req.user!.role === 'ADMIN'
      ? db.prepare(`${baseQuery} ORDER BY i.inspection_date DESC`).all()
      : db.prepare(`${baseQuery} WHERE v.owner_user_id = ? ORDER BY i.inspection_date DESC`).all(req.user!.id);

  res.json({
    inspections: (rows as Array<Record<string, unknown>>).map((row) => ({
      id: row.id,
      registrationNumber: row.registration_number,
      bookingId: row.booking_id,
      vehicleType: row.vehicle_type,
      vehicleDisplay: `${row.brand} ${row.model}`,
      ownerName: row.owner_name,
      inspectionNotes: row.inspection_notes,
      conditionStatus: row.condition_status,
      checklist: JSON.parse(String(row.checklist_json || '{}')),
      photos: JSON.parse(String(row.photos_json || '[]')),
      inspectorName: row.inspector_name,
      inspectionDate: row.inspection_date,
    })),
  });
});

app.post('/api/inspections', requireAdmin, (req: AuthedRequest, res) => {
  const registrationNumber = normalizeRegNumber(String(req.body?.registrationNumber || ''));
  const bookingId = req.body?.bookingId ? Number(req.body.bookingId) : null;
  const inspectionNotes = String(req.body?.inspectionNotes || '').trim().slice(0, 2000);
  const conditionStatus = String(req.body?.conditionStatus || 'GOOD').toUpperCase();
  const inspectorName = String(req.body?.inspectorName || req.user!.name).trim();
  const checklist = req.body?.checklist && typeof req.body.checklist === 'object' ? req.body.checklist : {};

  if (!registrationNumber || !inspectionNotes || !['EXCELLENT', 'GOOD', 'ATTENTION_NEEDED', 'CRITICAL'].includes(conditionStatus)) {
    res.status(400).json({ error: 'Provide vehicle registration, valid condition status, and inspection notes.' });
    return;
  }

  const vehicle = db.prepare('SELECT owner_name, owner_user_id FROM vehicles WHERE registration_number = ?').get(registrationNumber) as
    | { owner_name: string; owner_user_id: number | null }
    | undefined;
  if (!vehicle) {
    res.status(404).json({ error: `Vehicle ${registrationNumber} not found.` });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO inspections (
        registration_number, booking_id, inspection_notes, condition_status, checklist_json, photos_json, inspector_name
      ) VALUES (?, ?, ?, ?, ?, '[]', ?)`
    )
    .run(registrationNumber, bookingId, inspectionNotes, conditionStatus, JSON.stringify(checklist), inspectorName);

  createNotification({
    recipient: vehicle.owner_name,
    userId: vehicle.owner_user_id,
    channel: 'IN_APP',
    title: `Digital Inspection Ready — ${registrationNumber}`,
    message: `Condition recorded as ${conditionStatus.replace('_', ' ')}. Open your inspection report for full multi-point findings.`,
  });

  res.status(201).json({ id: info.lastInsertRowid });
});

app.post('/api/inspections/:id/photos', requireAdmin, upload.array('photos', 4), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, photos_json FROM inspections WHERE id = ?').get(id) as
    | { id: number; photos_json: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Inspection record not found.' });
    return;
  }

  const files = (req.files as Express.Multer.File[]) || [];
  if (files.length === 0) {
    res.status(400).json({ error: 'Please select at least one JPEG, PNG, or WebP image (max 5MB each).' });
    return;
  }

  const currentPhotos: string[] = JSON.parse(existing.photos_json || '[]');
  const savedUrls: string[] = [];

  for (const file of files) {
    const ext = detectImageExtension(file.buffer, file.mimetype);
    if (!ext) {
      res.status(400).json({ error: `Unsupported or invalid image file "${file.originalname}". Only JPEG, PNG, and WebP are accepted.` });
      return;
    }
    const safeName = `dvi-${id}-${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(uploadBaseDir, safeName);
    if (!targetPath.startsWith(uploadBaseDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(targetPath, file.buffer);
    savedUrls.push(`/api/uploads/inspections/${safeName}`);
  }

  const updatedPhotos = [...currentPhotos, ...savedUrls];
  db.prepare('UPDATE inspections SET photos_json = ? WHERE id = ?').run(JSON.stringify(updatedPhotos), id);
  res.status(201).json({ photos: updatedPhotos });
});

app.get('/api/uploads/inspections/:filename', (req, res) => {
  const rawName = path.basename(String(req.params.filename || ''));
  if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolvedPath = path.resolve(uploadBaseDir, rawName);
  if (!resolvedPath.startsWith(uploadBaseDir + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Inspection photo not found.' });
    return;
  }
  res.sendFile(resolvedPath);
});

// ============================================================================
// SERVICE RECORDS & ITEMIZED GST INVOICES
// ============================================================================

app.get('/api/service-records', requireAuth, (req: AuthedRequest, res) => {
  const baseQuery = `
    SELECT sr.*, v.vehicle_type, v.brand, v.model, v.owner_name, v.owner_user_id,
           m.name as mechanic_name,
           (SELECT id FROM invoices inv WHERE inv.service_record_id = sr.id LIMIT 1) as invoice_id
    FROM service_records sr
    JOIN vehicles v ON v.registration_number = sr.registration_number
    LEFT JOIN mechanics m ON m.id = sr.mechanic_id
  `;
  const rows =
    req.user!.role === 'ADMIN'
      ? db.prepare(`${baseQuery} ORDER BY sr.completed_at DESC`).all()
      : db.prepare(`${baseQuery} WHERE v.owner_user_id = ? ORDER BY sr.completed_at DESC`).all(req.user!.id);

  res.json({
    records: (rows as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      bookingId: r.booking_id,
      registrationNumber: r.registration_number,
      vehicleType: r.vehicle_type,
      vehicleDisplay: `${r.brand} ${r.model}`,
      ownerName: r.owner_name,
      mechanicId: r.mechanic_id,
      mechanicName: r.mechanic_name || 'Unassigned',
      workPerformed: r.work_performed,
      laborPaise: Number(r.labor_paise),
      partsPaise: Number(r.parts_paise),
      status: r.status,
      invoiceId: r.invoice_id || null,
      completedAt: r.completed_at,
    })),
  });
});

app.post('/api/service-records', requireAdmin, (req, res) => {
  const registrationNumber = normalizeRegNumber(String(req.body?.registrationNumber || ''));
  const bookingId = req.body?.bookingId ? Number(req.body.bookingId) : null;
  const mechanicId = req.body?.mechanicId ? Number(req.body.mechanicId) : null;
  const workPerformed = String(req.body?.workPerformed || '').trim();
  const laborRupees = Number(req.body?.laborRupees ?? 0);
  const manualPartsRupees = req.body?.partsRupees !== undefined ? Number(req.body.partsRupees) : null;

  if (!registrationNumber || !workPerformed || Number.isNaN(laborRupees) || laborRupees < 0) {
    res.status(400).json({ error: 'Provide vehicle registration, work performed summary, and valid labor amount.' });
    return;
  }

  const vehicle = db.prepare('SELECT registration_number FROM vehicles WHERE registration_number = ?').get(registrationNumber);
  if (!vehicle) {
    res.status(404).json({ error: `Vehicle ${registrationNumber} not found.` });
    return;
  }

  // Sum linked part usages if bookingId is supplied and manual override not set
  let partsPaise = manualPartsRupees !== null && !Number.isNaN(manualPartsRupees) ? Math.round(manualPartsRupees * 100) : 0;
  if (bookingId && manualPartsRupees === null) {
    const linked = db
      .prepare('SELECT COALESCE(SUM(quantity_used * unit_price_paise), 0) as total FROM part_usages WHERE booking_id = ?')
      .get(bookingId) as { total: number };
    partsPaise = Number(linked.total || 0);
  }

  const laborPaise = Math.round(laborRupees * 100);
  const info = db
    .prepare(
      `INSERT INTO service_records (booking_id, registration_number, mechanic_id, work_performed, labor_paise, parts_paise, status)
       VALUES (?, ?, ?, ?, ?, ?, 'COMPLETED')`
    )
    .run(bookingId, registrationNumber, mechanicId, workPerformed, laborPaise, partsPaise);

  if (bookingId) {
    db.prepare("UPDATE service_bookings SET status = 'COMPLETED' WHERE id = ?").run(bookingId);
  }

  res.status(201).json({ id: info.lastInsertRowid, laborPaise, partsPaise });
});

app.get('/api/invoices', requireAuth, (req: AuthedRequest, res) => {
  const baseQuery = `
    SELECT inv.*, v.vehicle_type, v.brand, v.model, v.owner_user_id, sr.work_performed
    FROM invoices inv
    JOIN vehicles v ON v.registration_number = inv.registration_number
    LEFT JOIN service_records sr ON sr.id = inv.service_record_id
  `;
  const rows =
    req.user!.role === 'ADMIN'
      ? db.prepare(`${baseQuery} ORDER BY inv.created_at DESC`).all()
      : db.prepare(`${baseQuery} WHERE v.owner_user_id = ? ORDER BY inv.created_at DESC`).all(req.user!.id);

  res.json({
    invoices: (rows as Array<Record<string, unknown>>).map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      serviceRecordId: inv.service_record_id,
      registrationNumber: inv.registration_number,
      vehicleType: inv.vehicle_type,
      vehicleDisplay: `${inv.brand} ${inv.model}`,
      customerName: inv.customer_name,
      workPerformed: inv.work_performed || 'Scheduled Workshop Maintenance',
      laborPaise: Number(inv.labor_paise),
      partsPaise: Number(inv.parts_paise),
      taxPaise: Number(inv.tax_paise),
      totalPaise: Number(inv.total_paise),
      paymentStatus: inv.payment_status,
      paymentMethod: inv.payment_method,
      paidAt: inv.paid_at,
      createdAt: inv.created_at,
    })),
  });
});

app.post('/api/invoices', requireAdmin, (req, res) => {
  const serviceRecordId = Number(req.body?.serviceRecordId);
  if (!serviceRecordId) {
    res.status(400).json({ error: 'Select a valid service record to generate an invoice.' });
    return;
  }

  const record = db
    .prepare(
      `SELECT sr.*, v.owner_name, v.owner_user_id
       FROM service_records sr
       JOIN vehicles v ON v.registration_number = sr.registration_number
       WHERE sr.id = ?`
    )
    .get(serviceRecordId) as
    | {
        id: number;
        registration_number: string;
        labor_paise: number;
        parts_paise: number;
        owner_name: string;
        owner_user_id: number | null;
      }
    | undefined;

  if (!record) {
    res.status(404).json({ error: 'Service record not found.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM invoices WHERE service_record_id = ?').get(serviceRecordId);
  if (existing) {
    res.status(409).json({ error: 'An invoice already exists for this service record.' });
    return;
  }

  const subtotalPaise = record.labor_paise + record.parts_paise;
  // Exact integer math for 18% GST rounded to nearest paise
  const taxPaise = Math.round((subtotalPaise * 18) / 100);
  const totalPaise = subtotalPaise + taxPaise;
  const invoiceNumber = generateInvoiceNumber();

  const info = db
    .prepare(
      `INSERT INTO invoices (
        invoice_number, service_record_id, registration_number, customer_name, labor_paise, parts_paise, tax_paise, total_paise, payment_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'UNPAID')`
    )
    .run(
      invoiceNumber,
      serviceRecordId,
      record.registration_number,
      record.owner_name,
      record.labor_paise,
      record.parts_paise,
      taxPaise,
      totalPaise
    );

  createNotification({
    recipient: record.owner_name,
    userId: record.owner_user_id,
    channel: 'EMAIL',
    title: `Invoice ${invoiceNumber} Issued`,
    message: `Your itemized service invoice for ${record.registration_number} is ready (Total: ₹${(totalPaise / 100).toFixed(2)} incl. 18% GST).`,
  });

  res.status(201).json({ id: info.lastInsertRowid, invoiceNumber, totalPaise });
});

app.post('/api/invoices/:id/pay', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const paymentMethod = String(req.body?.paymentMethod || 'UPI').toUpperCase();
  if (!['UPI', 'CARD', 'CASH', 'BANK_TRANSFER'].includes(paymentMethod)) {
    res.status(400).json({ error: 'Invalid payment method.' });
    return;
  }

  const info = db
    .prepare("UPDATE invoices SET payment_status = 'PAID', payment_method = ?, paid_at = datetime('now') WHERE id = ? AND payment_status = 'UNPAID'")
    .run(paymentMethod, id);

  if (info.changes === 0) {
    res.status(400).json({ error: 'Invoice not found or already paid.' });
    return;
  }

  res.json({ ok: true });
});

// ============================================================================
// MAINTENANCE REMINDERS
// ============================================================================

app.get('/api/reminders', requireAuth, (req: AuthedRequest, res) => {
  const baseQuery = `
    SELECT r.*, v.vehicle_type, v.brand, v.model, v.owner_name, v.owner_user_id
    FROM maintenance_reminders r
    JOIN vehicles v ON v.registration_number = r.registration_number
  `;
  const rows =
    req.user!.role === 'ADMIN'
      ? db.prepare(`${baseQuery} ORDER BY r.due_date ASC`).all()
      : db.prepare(`${baseQuery} WHERE v.owner_user_id = ? ORDER BY r.due_date ASC`).all(req.user!.id);

  res.json({
    reminders: (rows as Array<Record<string, unknown>>).map((r) => ({
      id: r.id,
      registrationNumber: r.registration_number,
      vehicleType: r.vehicle_type,
      vehicleDisplay: `${r.brand} ${r.model}`,
      ownerName: r.owner_name,
      serviceType: r.service_type,
      serviceLabel: SERVICE_PRICING_PAISE[String(r.service_type)]?.label || String(r.service_type),
      dueDate: r.due_date,
      dueMileage: Number(r.due_mileage || 0),
      status: r.status,
      notes: r.notes,
    })),
  });
});

app.post('/api/reminders', requireAdmin, (req, res) => {
  const registrationNumber = normalizeRegNumber(String(req.body?.registrationNumber || ''));
  const serviceType = String(req.body?.serviceType || 'GENERAL_SERVICE').toUpperCase();
  const dueDate = String(req.body?.dueDate || '').trim();
  const dueMileage = Math.max(0, Math.floor(Number(req.body?.dueMileage || 0)));
  const notes = String(req.body?.notes || '').trim().slice(0, 400);

  if (!registrationNumber || !dueDate) {
    res.status(400).json({ error: 'Provide vehicle registration and due date.' });
    return;
  }
  const vehicle = db.prepare('SELECT registration_number FROM vehicles WHERE registration_number = ?').get(registrationNumber);
  if (!vehicle) {
    res.status(404).json({ error: `Vehicle ${registrationNumber} not found.` });
    return;
  }

  const info = db
    .prepare('INSERT INTO maintenance_reminders (registration_number, service_type, due_date, due_mileage, notes) VALUES (?, ?, ?, ?, ?)')
    .run(registrationNumber, serviceType, dueDate, dueMileage, notes);
  res.status(201).json({ id: info.lastInsertRowid });
});

app.patch('/api/reminders/:id/send', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const row = db
    .prepare(
      `SELECT r.*, v.owner_name, v.owner_user_id
       FROM maintenance_reminders r
       JOIN vehicles v ON v.registration_number = r.registration_number
       WHERE r.id = ?`
    )
    .get(id) as
    | { id: number; registration_number: string; service_type: string; due_date: string; owner_name: string; owner_user_id: number | null }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Reminder not found.' });
    return;
  }

  db.prepare("UPDATE maintenance_reminders SET status = 'SENT' WHERE id = ?").run(id);
  createNotification({
    recipient: row.owner_name,
    userId: row.owner_user_id,
    channel: 'EMAIL',
    title: `Maintenance Due Reminder — ${row.registration_number}`,
    message: `${SERVICE_PRICING_PAISE[row.service_type]?.label || row.service_type} is recommended on or before ${row.due_date}. Book your bay slot online.`,
  });

  res.json({ ok: true });
});

app.patch('/api/reminders/:id/complete', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare("UPDATE maintenance_reminders SET status = 'COMPLETED' WHERE id = ?").run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Reminder not found.' });
    return;
  }
  res.json({ ok: true });
});

// ============================================================================
// CUSTOMER FEEDBACK & NOTIFICATIONS
// ============================================================================

app.get('/api/feedback', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT f.*, v.vehicle_type, v.brand, v.model
       FROM feedback f
       JOIN vehicles v ON v.registration_number = f.registration_number
       ORDER BY f.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    feedback: rows.map((f) => ({
      id: f.id,
      customerName: f.customer_name,
      registrationNumber: f.registration_number,
      vehicleType: f.vehicle_type,
      vehicleDisplay: `${f.brand} ${f.model}`,
      bookingId: f.booking_id,
      rating: Number(f.rating),
      comments: f.comments,
      createdAt: f.created_at,
    })),
  });
});

app.post('/api/feedback', requireAuth, (req: AuthedRequest, res) => {
  const bookingId = Number(req.body?.bookingId);
  const rating = Math.floor(Number(req.body?.rating));
  const comments = String(req.body?.comments || '').trim().slice(0, 1000);

  if (!bookingId || Number.isNaN(rating) || rating < 1 || rating > 5 || comments.length < 6) {
    res.status(400).json({ error: 'Select a completed service, rate between 1 and 5, and write at least 6 characters.' });
    return;
  }

  const booking = db
    .prepare(
      `SELECT sb.id, sb.registration_number, sb.status, v.owner_name, v.owner_user_id
       FROM service_bookings sb
       JOIN vehicles v ON v.registration_number = sb.registration_number
       WHERE sb.id = ?`
    )
    .get(bookingId) as
    | { id: number; registration_number: string; status: string; owner_name: string; owner_user_id: number | null }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Service booking not found.' });
    return;
  }
  if (booking.status !== 'COMPLETED') {
    res.status(400).json({ error: 'Reviews can only be submitted after the service has been completed.' });
    return;
  }
  if (req.user!.role === 'CLIENT' && booking.owner_user_id !== req.user!.id) {
    res.status(403).json({ error: 'You can only review services received for your own vehicle.' });
    return;
  }

  const duplicate = db.prepare('SELECT id FROM feedback WHERE booking_id = ?').get(bookingId);
  if (duplicate) {
    res.status(409).json({ error: 'Feedback has already been submitted for this completed service.' });
    return;
  }

  const info = db
    .prepare(
      'INSERT INTO feedback (customer_name, registration_number, booking_id, user_id, rating, comments) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(booking.owner_name, booking.registration_number, booking.id, req.user!.id, rating, comments);

  res.status(201).json({ id: info.lastInsertRowid });
});

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const rows =
    req.user!.role === 'ADMIN'
      ? db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 50').all()
      : db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(req.user!.id);

  res.json({
    notifications: (rows as Array<Record<string, unknown>>).map((n) => ({
      id: n.id,
      recipient: n.recipient,
      channel: n.channel,
      title: n.title,
      message: n.message,
      deliveryStatus: n.delivery_status,
      readStatus: Boolean(n.read_status),
      createdAt: n.created_at,
    })),
  });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const query =
    req.user!.role === 'ADMIN'
      ? db.prepare('UPDATE notifications SET read_status = 1 WHERE id = ?').run(id)
      : db.prepare('UPDATE notifications SET read_status = 1 WHERE id = ? AND user_id = ?').run(id, req.user!.id);
  if (query.changes === 0) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  if (req.user!.role === 'ADMIN') {
    db.prepare('UPDATE notifications SET read_status = 1').run();
  } else {
    db.prepare('UPDATE notifications SET read_status = 1 WHERE user_id = ?').run(req.user!.id);
  }
  res.json({ ok: true });
});

// ============================================================================
// ANALYTICS (Admin Secured Aggregates)
// ============================================================================

app.get('/api/analytics', requireAdmin, (_req, res) => {
  const kpis = db
    .prepare(
      `SELECT
        COALESCE((SELECT SUM(total_paise) FROM invoices WHERE payment_status = 'PAID'), 0) as paidRevenuePaise,
        COALESCE((SELECT SUM(total_paise) FROM invoices WHERE payment_status = 'UNPAID'), 0) as unpaidBalancePaise,
        (SELECT COUNT(*) FROM service_bookings WHERE status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS')) as activeBookings,
        (SELECT COUNT(*) FROM service_bookings WHERE status = 'PENDING') as pendingBookings,
        (SELECT COUNT(*) FROM service_bookings WHERE status = 'COMPLETED') as completedJobs,
        (SELECT COUNT(*) FROM vehicles) as totalVehicles,
        (SELECT COUNT(*) FROM vehicles WHERE vehicle_type = 'CAR') as carCount,
        (SELECT COUNT(*) FROM vehicles WHERE vehicle_type = 'BIKE') as bikeCount,
        (SELECT COUNT(*) FROM spare_parts WHERE quantity <= minimum_stock) as lowStockCount,
        (SELECT ROUND(AVG(rating), 2) FROM feedback) as avgRating`
    )
    .get() as Record<string, number | null>;

  const monthlyRevenue = db
    .prepare(
      `SELECT strftime('%Y-%m', created_at) as month,
              SUM(CASE WHEN payment_status = 'PAID' THEN total_paise ELSE 0 END) as paidPaise,
              SUM(total_paise) as billedPaise,
              COUNT(*) as invoiceCount
       FROM invoices
       GROUP BY strftime('%Y-%m', created_at)
       ORDER BY month ASC
       LIMIT 6`
    )
    .all() as Array<{ month: string; paidPaise: number; billedPaise: number; invoiceCount: number }>;

  const serviceBreakdown = db
    .prepare(
      `SELECT service_type as serviceType, COUNT(*) as count
       FROM service_bookings
       GROUP BY service_type
       ORDER BY count DESC`
    )
    .all() as Array<{ serviceType: string; count: number }>;

  const mechanicWorkload = db
    .prepare(
      `SELECT m.id, m.name, m.specialization, m.available,
        (SELECT COUNT(*) FROM service_bookings sb WHERE sb.assigned_mechanic_id = m.id AND sb.status IN ('CONFIRMED', 'IN_PROGRESS')) as activeJobs,
        (SELECT COUNT(*) FROM service_bookings sb WHERE sb.assigned_mechanic_id = m.id AND sb.status = 'COMPLETED') as completedJobs
       FROM mechanics m
       ORDER BY activeJobs DESC, completedJobs DESC`
    )
    .all();

  const lowStockParts = db
    .prepare('SELECT id, part_name as partName, part_number as partNumber, quantity, minimum_stock as minimumStock FROM spare_parts WHERE quantity <= minimum_stock ORDER BY quantity ASC')
    .all();

  res.json({
    kpis: {
      paidRevenuePaise: Number(kpis.paidRevenuePaise || 0),
      unpaidBalancePaise: Number(kpis.unpaidBalancePaise || 0),
      activeBookings: Number(kpis.activeBookings || 0),
      pendingBookings: Number(kpis.pendingBookings || 0),
      completedJobs: Number(kpis.completedJobs || 0),
      totalVehicles: Number(kpis.totalVehicles || 0),
      carCount: Number(kpis.carCount || 0),
      bikeCount: Number(kpis.bikeCount || 0),
      lowStockCount: Number(kpis.lowStockCount || 0),
      avgRating: Number(kpis.avgRating || 0),
    },
    monthlyRevenue: monthlyRevenue.map((row) => ({
      month: row.month,
      revenueRupees: Math.round(row.paidPaise / 100),
      billedRupees: Math.round(row.billedPaise / 100),
      invoiceCount: row.invoiceCount,
    })),
    serviceBreakdown: serviceBreakdown.map((item) => ({
      serviceType: item.serviceType,
      label: SERVICE_PRICING_PAISE[item.serviceType]?.label || item.serviceType,
      count: item.count,
    })),
    mechanicWorkload,
    lowStockParts,
  });
});

// ============================================================================
// SERVER-SIDE GEMINI AI GARAGE ASSISTANT
// ============================================================================

app.post('/api/ai/assistant', requireAuth, async (req: AuthedRequest, res) => {
  const prompt = String(req.body?.prompt || '').trim();
  const history = Array.isArray(req.body?.history)
    ? req.body.history
        .filter((h: unknown): h is { role: 'user' | 'model'; text: string } => {
          if (!h || typeof h !== 'object') return false;
          const obj = h as Record<string, unknown>;
          return (obj.role === 'user' || obj.role === 'model') && typeof obj.text === 'string';
        })
        .slice(-8)
    : [];

  if (!prompt || prompt.length > 2000) {
    res.status(400).json({ error: 'Please enter a diagnostic question or workshop prompt (max 2,000 characters).' });
    return;
  }

  let workshopSummary = '';
  if (req.user!.role === 'ADMIN') {
    const activeCount = (db.prepare("SELECT COUNT(*) as c FROM service_bookings WHERE status IN ('PENDING','CONFIRMED','IN_PROGRESS')").get() as { c: number }).c;
    const lowStock = db
      .prepare('SELECT part_name, quantity, minimum_stock FROM spare_parts WHERE quantity <= minimum_stock')
      .all() as Array<{ part_name: string; quantity: number; minimum_stock: number }>;
    const mechSummary = db
      .prepare('SELECT name, specialization, available FROM mechanics')
      .all() as Array<{ name: string; specialization: string; available: number }>;

    workshopSummary = [
      `Active/Pending bookings: ${activeCount}`,
      `Low-stock parts: ${lowStock.map((p) => `${p.part_name} (${p.quantity}/${p.minimum_stock})`).join(', ') || 'None'}`,
      `Mechanics: ${mechSummary.map((m) => `${m.name} [${m.specialization}, ${m.available ? 'Available' : 'Off Duty'}]`).join('; ')}`,
    ].join('\n');
  } else {
    const userVehicles = db
      .prepare('SELECT vehicle_type, brand, model, year FROM vehicles WHERE owner_user_id = ?')
      .all(req.user!.id) as Array<{ vehicle_type: string; brand: string; model: string; year: number }>;
    workshopSummary =
      userVehicles.length > 0
        ? `Registered client vehicles: ${userVehicles.map((v) => `${v.year} ${v.brand} ${v.model} (${v.vehicle_type})`).join(', ')}`
        : 'Client has no registered vehicles yet.';
  }

  try {
    const reply = await runGarageAssistant(prompt, history, {
      role: req.user!.role,
      userName: req.user!.name,
      workshopSummary,
    });
    res.json({ reply });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach Gemini AI service.';
    res.status(502).json({ error: message });
  }
});

// ============================================================================
// MULTER / GLOBAL ERROR HANDLER FOR API ROUTES
// ============================================================================

app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'Uploaded image exceeds the 5MB per-file size limit.' });
      return;
    }
    res.status(400).json({ error: `Upload error: ${err.message}` });
    return;
  }
  const message = err instanceof Error ? err.message : 'Unexpected server error.';
  res.status(500).json({ error: message });
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC HOSTING
// ============================================================================

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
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
    console.log(`HORNET95 Garage Management System running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
