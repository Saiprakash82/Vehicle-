import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'hornet95.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export const SERVICE_PRICING_PAISE: Record<string, { car: number; bike: number; label: string; durationMins: number }> = {
  GENERAL_SERVICE: { car: 250000, bike: 100000, label: 'General Periodic Service', durationMins: 120 },
  ENGINE_DIAGNOSTICS: { car: 120000, bike: 65000, label: 'Engine & ECU Diagnostics', durationMins: 90 },
  BRAKE_SUSPENSION: { car: 185000, bike: 85000, label: 'Brake & Suspension Overhaul', durationMins: 120 },
  OIL_FILTER_CHANGE: { car: 140000, bike: 60000, label: 'Synthetic Oil & Filter Change', durationMins: 60 },
  ELECTRICAL_BATTERY: { car: 110000, bike: 55000, label: 'Electrical & Battery Service', durationMins: 60 },
  FULL_DETAILING: { car: 220000, bike: 95000, label: 'Deep Clean & Protective Detailing', durationMins: 150 },
};

export function baseVehicleServiceCostPaise(type: string): number {
  return type.toUpperCase() === 'BIKE' ? 100000 : 250000;
}

export function estimateServiceCostPaise(vehicleType: string, serviceType: string): number {
  const rule = SERVICE_PRICING_PAISE[serviceType];
  if (!rule) {
    return baseVehicleServiceCostPaise(vehicleType);
  }
  return vehicleType.toUpperCase() === 'BIKE' ? rule.bike : rule.car;
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('ADMIN', 'CLIENT')),
      notify_email INTEGER NOT NULL DEFAULT 1,
      notify_in_app INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      registration_number TEXT PRIMARY KEY,
      vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('CAR', 'BIKE')),
      brand TEXT NOT NULL,
      model TEXT NOT NULL,
      year INTEGER NOT NULL DEFAULT 2022,
      owner_name TEXT NOT NULL,
      owner_phone TEXT NOT NULL,
      owner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mechanics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      specialization TEXT NOT NULL,
      available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_number TEXT NOT NULL REFERENCES vehicles(registration_number) ON DELETE CASCADE,
      service_type TEXT NOT NULL,
      appointment_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
      assigned_mechanic_id INTEGER REFERENCES mechanics(id) ON DELETE SET NULL,
      estimated_cost_paise INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      tracking_token TEXT NOT NULL UNIQUE,
      created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS spare_parts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      part_name TEXT NOT NULL,
      part_number TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL DEFAULT 'General',
      quantity INTEGER NOT NULL CHECK (quantity >= 0),
      price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
      minimum_stock INTEGER NOT NULL DEFAULT 5 CHECK (minimum_stock >= 0),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS part_usages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      part_id INTEGER NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
      booking_id INTEGER REFERENCES service_bookings(id) ON DELETE SET NULL,
      quantity_used INTEGER NOT NULL CHECK (quantity_used > 0),
      unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise >= 0),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS inspections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_number TEXT NOT NULL REFERENCES vehicles(registration_number) ON DELETE CASCADE,
      booking_id INTEGER REFERENCES service_bookings(id) ON DELETE SET NULL,
      inspection_notes TEXT NOT NULL,
      condition_status TEXT NOT NULL CHECK (condition_status IN ('EXCELLENT', 'GOOD', 'ATTENTION_NEEDED', 'CRITICAL')),
      checklist_json TEXT NOT NULL DEFAULT '{}',
      photos_json TEXT NOT NULL DEFAULT '[]',
      inspector_name TEXT NOT NULL DEFAULT 'Workshop Inspector',
      inspection_date TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER REFERENCES service_bookings(id) ON DELETE SET NULL,
      registration_number TEXT NOT NULL REFERENCES vehicles(registration_number) ON DELETE CASCADE,
      mechanic_id INTEGER REFERENCES mechanics(id) ON DELETE SET NULL,
      work_performed TEXT NOT NULL,
      labor_paise INTEGER NOT NULL CHECK (labor_paise >= 0),
      parts_paise INTEGER NOT NULL DEFAULT 0 CHECK (parts_paise >= 0),
      status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('OPEN', 'COMPLETED')),
      completed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      service_record_id INTEGER REFERENCES service_records(id) ON DELETE SET NULL,
      registration_number TEXT NOT NULL REFERENCES vehicles(registration_number) ON DELETE CASCADE,
      customer_name TEXT NOT NULL,
      labor_paise INTEGER NOT NULL CHECK (labor_paise >= 0),
      parts_paise INTEGER NOT NULL CHECK (parts_paise >= 0),
      tax_paise INTEGER NOT NULL CHECK (tax_paise >= 0),
      total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
      payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID', 'PAID')),
      payment_method TEXT NOT NULL DEFAULT '',
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS maintenance_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_number TEXT NOT NULL REFERENCES vehicles(registration_number) ON DELETE CASCADE,
      service_type TEXT NOT NULL,
      due_date TEXT NOT NULL,
      due_mileage INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'UPCOMING' CHECK (status IN ('UPCOMING', 'SENT', 'COMPLETED')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      registration_number TEXT NOT NULL REFERENCES vehicles(registration_number) ON DELETE CASCADE,
      booking_id INTEGER REFERENCES service_bookings(id) ON DELETE SET NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comments TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      channel TEXT NOT NULL DEFAULT 'IN_APP' CHECK (channel IN ('IN_APP', 'EMAIL')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'DELIVERED',
      read_status INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialData();
}

function seedInitialData(): void {
  const existingVehicles = db.prepare('SELECT COUNT(*) as count FROM vehicles').get() as { count: number };
  if (existingVehicles.count > 0) {
    return;
  }

  const seed = db.transaction(() => {
    const insertMechanic = db.prepare(
      'INSERT INTO mechanics (name, phone, specialization, available) VALUES (?, ?, ?, ?)'
    );
    const m1 = insertMechanic.run('Rajesh Verma', '+91 98450 22104', 'Engine & ECU Diagnostics', 1).lastInsertRowid as number;
    const m2 = insertMechanic.run('Karthik Nair', '+91 98450 33189', 'Superbike & Two-Wheeler Systems', 1).lastInsertRowid as number;
    const m3 = insertMechanic.run('Deepak Kulkarni', '+91 98450 44912', 'Suspension, Brakes & Alignment', 1).lastInsertRowid as number;
    const m4 = insertMechanic.run('Suresh Menon', '+91 98450 55821', 'Automotive Electrical & AC', 0).lastInsertRowid as number;

    const insertVehicle = db.prepare(
      'INSERT INTO vehicles (registration_number, vehicle_type, brand, model, year, owner_name, owner_phone) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insertVehicle.run('KA-01-MJ-8842', 'CAR', 'Honda', 'City ZX i-VTEC', 2023, 'Aarav Deshmukh', '+91 98801 11234');
    insertVehicle.run('KA-03-NH-4190', 'BIKE', 'Royal Enfield', 'Interceptor 650', 2024, 'Rohan Chatterjee', '+91 98802 55410');
    insertVehicle.run('MH-12-TR-7721', 'CAR', 'Hyundai', 'Creta SX Turbo', 2022, 'Meera Subramanian', '+91 98803 77812');
    insertVehicle.run('KA-05-KL-2905', 'BIKE', 'Yamaha', 'MT-15 V2', 2023, 'Vikram Joshi', '+91 98804 66219');
    insertVehicle.run('TN-09-CR-6104', 'CAR', 'Maruti Suzuki', 'Swift ZXi+', 2021, 'Priya Krishnan', '+91 98805 90311');
    insertVehicle.run('KA-51-EM-3308', 'BIKE', 'KTM', '390 Duke', 2024, 'Siddharth Rao', '+91 98806 34120');

    const insertPart = db.prepare(
      'INSERT INTO spare_parts (part_name, part_number, category, quantity, price_paise, minimum_stock) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const p1 = insertPart.run('Synthetic 5W-30 Engine Oil (4L)', 'H95-OIL-5W30', 'Fluids', 18, 285000, 6).lastInsertRowid as number;
    const p2 = insertPart.run('Bosch Ceramic Front Brake Pads', 'H95-BRK-402', 'Braking', 3, 215000, 5).lastInsertRowid as number;
    const p3 = insertPart.run('NGK Iridium Spark Plug Set', 'H95-IGN-911', 'Ignition', 14, 125000, 5).lastInsertRowid as number;
    const p4 = insertPart.run('Mann Oil Filter Cartridge', 'H95-FLT-108', 'Filters', 4, 48000, 6).lastInsertRowid as number;
    const p5 = insertPart.run('Motul 10W-50 Moto Synthetic (1L)', 'H95-MTO-1050', 'Fluids', 22, 92000, 8).lastInsertRowid as number;
    const p6 = insertPart.run('DID X-Ring Drive Chain Kit', 'H95-CHN-520', 'Drivetrain', 2, 340000, 4).lastInsertRowid as number;
    insertPart.run('Exide 12V AGM Battery 45Ah', 'H95-BAT-45A', 'Electrical', 7, 540000, 3);
    insertPart.run('HEPA Cabin Air Filter', 'H95-FLT-220', 'Filters', 11, 69000, 5);

    const insertBooking = db.prepare(
      `INSERT INTO service_bookings (
        registration_number, service_type, appointment_date, status, assigned_mechanic_id, estimated_cost_paise, notes, tracking_token, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const b1 = insertBooking.run(
      'KA-01-MJ-8842',
      'GENERAL_SERVICE',
      '2026-12-02T10:00',
      'IN_PROGRESS',
      m1,
      250000,
      '40,000 km scheduled periodic service, brake pad thickness check, throttle body cleaning.',
      'TRK-H95-1001',
      '2026-11-30 09:15:00'
    ).lastInsertRowid as number;

    const b2 = insertBooking.run(
      'KA-03-NH-4190',
      'BRAKE_SUSPENSION',
      '2026-12-02T11:30',
      'CONFIRMED',
      m2,
      85000,
      'Fork oil seal replacement, chain slack calibration, rear brake bleed.',
      'TRK-H95-1002',
      '2026-11-30 14:20:00'
    ).lastInsertRowid as number;

    const b3 = insertBooking.run(
      'MH-12-TR-7721',
      'ENGINE_DIAGNOSTICS',
      '2026-12-03T09:30',
      'PENDING',
      null,
      120000,
      'Intermittent turbo boost lag above 2,800 RPM; customer requested full OBD-II scan.',
      'TRK-H95-1003',
      '2026-12-01 07:45:00'
    ).lastInsertRowid as number;

    const b4 = insertBooking.run(
      'KA-05-KL-2905',
      'GENERAL_SERVICE',
      '2026-11-24T10:30',
      'COMPLETED',
      m2,
      100000,
      '15,000 km service completed with synthetic oil change and drive chain kit.',
      'TRK-H95-1004',
      '2026-11-22 11:00:00'
    ).lastInsertRowid as number;

    const b5 = insertBooking.run(
      'TN-09-CR-6104',
      'BRAKE_SUSPENSION',
      '2026-11-18T14:00',
      'COMPLETED',
      m3,
      185000,
      'Front brake pad replacement, rotor resurfacing, 4-wheel alignment.',
      'TRK-H95-1005',
      '2026-11-15 16:30:00'
    ).lastInsertRowid as number;

    const b6 = insertBooking.run(
      'KA-51-EM-3308',
      'OIL_FILTER_CHANGE',
      '2026-11-10T11:00',
      'COMPLETED',
      m2,
      60000,
      'Motul synthetic oil service and spark plug inspection.',
      'TRK-H95-1006',
      '2026-11-08 10:00:00'
    ).lastInsertRowid as number;

    const insertUsage = db.prepare(
      'INSERT INTO part_usages (part_id, booking_id, quantity_used, unit_price_paise, note) VALUES (?, ?, ?, ?, ?)'
    );
    insertUsage.run(p1, b1, 1, 285000, '40k km engine oil flush');
    insertUsage.run(p4, b1, 1, 48000, 'Oil filter cartridge');
    insertUsage.run(p5, b4, 2, 92000, 'MT-15 synthetic oil');
    insertUsage.run(p6, b4, 1, 340000, 'Chain sprocket replacement');
    insertUsage.run(p2, b5, 1, 215000, 'Front ceramic pads');
    insertUsage.run(p3, b6, 1, 125000, 'Iridium spark plug set');

    const insertInspection = db.prepare(
      `INSERT INTO inspections (
        registration_number, booking_id, inspection_notes, condition_status, checklist_json, photos_json, inspector_name, inspection_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertInspection.run(
      'KA-01-MJ-8842',
      b1,
      'Front brake pads measured at 4.5mm remaining; tires balanced with 5.8mm tread depth. Engine bay leak-free; battery load test passed at 12.7V.',
      'GOOD',
      JSON.stringify({
        brakes: 'ATTENTION',
        tires: 'PASS',
        engineOil: 'PASS',
        battery: 'PASS',
        suspension: 'PASS',
        electrical: 'PASS',
      }),
      '[]',
      'Rajesh Verma',
      '2026-12-01 08:10:00'
    );
    insertInspection.run(
      'KA-03-NH-4190',
      b2,
      'Left front fork seal weeping minor oil film; rear brake fluid dark and scheduled for full DOT-4 flush. Chain tension adjusted.',
      'ATTENTION_NEEDED',
      JSON.stringify({
        brakes: 'ATTENTION',
        tires: 'PASS',
        engineOil: 'PASS',
        battery: 'PASS',
        suspension: 'ATTENTION',
        electrical: 'PASS',
      }),
      '[]',
      'Karthik Nair',
      '2026-11-30 16:40:00'
    );
    insertInspection.run(
      'TN-09-CR-6104',
      b5,
      'Post-service quality verification passed. Braking distance balanced across front axle; steering centered cleanly at highway speed.',
      'EXCELLENT',
      JSON.stringify({
        brakes: 'PASS',
        tires: 'PASS',
        engineOil: 'PASS',
        battery: 'PASS',
        suspension: 'PASS',
        electrical: 'PASS',
      }),
      '[]',
      'Deepak Kulkarni',
      '2026-11-18 17:30:00'
    );

    const insertRecord = db.prepare(
      `INSERT INTO service_records (
        booking_id, registration_number, mechanic_id, work_performed, labor_paise, parts_paise, status, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const r1 = insertRecord.run(b4, 'KA-05-KL-2905', m2, '15,000 km periodic service, Motul synthetic oil fill, DID chain kit install & tension calibration.', 100000, 524000, 'COMPLETED', '2026-11-24 15:10:00').lastInsertRowid as number;
    const r2 = insertRecord.run(b5, 'TN-09-CR-6104', m3, 'Front ceramic brake pad replacement, disc skimming, caliper lubrication, wheel alignment.', 185000, 215000, 'COMPLETED', '2026-11-18 17:45:00').lastInsertRowid as number;
    const r3 = insertRecord.run(b6, 'KA-51-EM-3308', m2, 'Synthetic oil service, filter change, NGK iridium plug installation, ECU throttle calibration.', 60000, 125000, 'COMPLETED', '2026-11-10 13:20:00').lastInsertRowid as number;
    const r4 = insertRecord.run(b1, 'KA-01-MJ-8842', m1, '40,000 km periodic maintenance in progress — oil flush, filter replacement, brake inspection.', 250000, 333000, 'OPEN', '2026-12-01 08:20:00').lastInsertRowid as number;

    const insertInvoice = db.prepare(
      `INSERT INTO invoices (
        invoice_number, service_record_id, registration_number, customer_name, labor_paise, parts_paise, tax_paise, total_paise, payment_status, payment_method, paid_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    // Exact integer paise math (18% GST)
    insertInvoice.run('INV-H95-2026-0101', r1, 'KA-05-KL-2905', 'Vikram Joshi', 100000, 524000, 112320, 736320, 'PAID', 'UPI', '2026-11-24 15:30:00', '2026-11-24 15:15:00');
    insertInvoice.run('INV-H95-2026-0102', r2, 'TN-09-CR-6104', 'Priya Krishnan', 185000, 215000, 72000, 472000, 'PAID', 'CARD', '2026-11-18 18:00:00', '2026-11-18 17:50:00');
    insertInvoice.run('INV-H95-2026-0103', r3, 'KA-51-EM-3308', 'Siddharth Rao', 60000, 125000, 33300, 218300, 'PAID', 'UPI', '2026-11-10 13:45:00', '2026-11-10 13:30:00');
    insertInvoice.run('INV-H95-2026-0104', r4, 'KA-01-MJ-8842', 'Aarav Deshmukh', 250000, 333000, 104940, 687940, 'UNPAID', '', null, '2026-12-01 08:25:00');
    // Historical paid invoices for realistic analytics trend
    insertInvoice.run('INV-H95-2026-0096', null, 'KA-01-MJ-8842', 'Aarav Deshmukh', 250000, 180000, 77400, 507400, 'PAID', 'CARD', '2026-10-14 16:00:00', '2026-10-14 15:40:00');
    insertInvoice.run('INV-H95-2026-0091', null, 'MH-12-TR-7721', 'Meera Subramanian', 220000, 290000, 91800, 601800, 'PAID', 'UPI', '2026-09-19 17:15:00', '2026-09-19 17:00:00');
    insertInvoice.run('INV-H95-2026-0084', null, 'KA-03-NH-4190', 'Rohan Chatterjee', 100000, 145000, 44100, 289100, 'PAID', 'CASH', '2026-08-22 14:10:00', '2026-08-22 13:55:00');
    insertInvoice.run('INV-H95-2026-0079', null, 'TN-09-CR-6104', 'Priya Krishnan', 250000, 210000, 82800, 542800, 'PAID', 'CARD', '2026-07-11 16:30:00', '2026-07-11 16:20:00');

    const insertReminder = db.prepare(
      'INSERT INTO maintenance_reminders (registration_number, service_type, due_date, due_mileage, status, notes) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertReminder.run('KA-01-MJ-8842', 'GENERAL_SERVICE', '2027-06-01', 50000, 'UPCOMING', '50,000 km major fluid and coolant flush.');
    insertReminder.run('MH-12-TR-7721', 'BRAKE_SUSPENSION', '2026-12-15', 35000, 'SENT', 'Front brake rotor inspection and tire rotation due.');
    insertReminder.run('KA-03-NH-4190', 'OIL_FILTER_CHANGE', '2027-03-10', 12000, 'UPCOMING', '6-month synthetic engine oil change.');

    const insertFeedback = db.prepare(
      'INSERT INTO feedback (customer_name, registration_number, booking_id, rating, comments, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertFeedback.run(
      'Vikram Joshi',
      'KA-05-KL-2905',
      b4,
      5,
      'Transparent spare parts billing and zero guesswork. Tracking the service stages from the QR slip saved two phone calls.',
      '2026-11-25 10:12:00'
    );
    insertFeedback.run(
      'Priya Krishnan',
      'TN-09-CR-6104',
      b5,
      5,
      'Brake modulation feels factory-fresh after the ceramic pad install and alignment. Delivered right on the promised slot.',
      '2026-11-19 14:40:00'
    );
    insertFeedback.run(
      'Siddharth Rao',
      'KA-51-EM-3308',
      b6,
      4,
      'Quick turnaround on the Duke 390 oil service and ECU throttle calibration. Helpful digital checklist report.',
      '2026-11-11 18:05:00'
    );

    const insertNotif = db.prepare(
      'INSERT INTO notifications (recipient, channel, title, message, delivery_status, read_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    insertNotif.run('Workshop Admin', 'IN_APP', 'Low Stock Alert: Brake Pads', 'Bosch Ceramic Front Brake Pads (H95-BRK-402) dropped to 3 units (minimum threshold: 5).', 'DELIVERED', 0, '2026-12-01 08:05:00');
    insertNotif.run('Workshop Admin', 'IN_APP', 'Low Stock Alert: Drive Chain Kit', 'DID X-Ring Drive Chain Kit (H95-CHN-520) dropped to 2 units (minimum threshold: 4).', 'DELIVERED', 0, '2026-12-01 08:06:00');
    insertNotif.run('Aarav Deshmukh', 'EMAIL', 'Service In Progress — KA-01-MJ-8842', 'Your Honda City ZX i-VTEC is currently in Bay 1 with Rajesh Verma. Track live status using code TRK-H95-1001.', 'DELIVERED', 1, '2026-12-01 08:15:00');
    insertNotif.run('Rohan Chatterjee', 'IN_APP', 'Booking Confirmed — KA-03-NH-4190', 'Appointment confirmed for Dec 2 at 11:30 AM with specialist Karthik Nair.', 'DELIVERED', 0, '2026-11-30 15:00:00');
  });

  seed();
}
