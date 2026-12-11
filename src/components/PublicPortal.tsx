import { useEffect, useState } from 'react';
import { ArrowRight, QrCode, Star, CalendarClock, Wrench, ShieldCheck, Check } from 'lucide-react';
import { apiRequest, formatRupees, formatShortDate } from '../api';
import type { AuthStatus, PublicOverview, ThemeMode } from '../types';
import { ThemeToggle } from './ThemeToggle';

interface PublicPortalProps {
  authStatus: AuthStatus;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onTrackToken: (token: string) => void;
  onOpenAuth: (mode?: 'admin' | 'client-login' | 'client-register') => void;
}

export function PublicPortal({ authStatus, theme, onToggleTheme, onTrackToken, onOpenAuth }: PublicPortalProps) {
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [tokenInput, setTokenInput] = useState('');
  const [vehicleClass, setVehicleClass] = useState<'CAR' | 'BIKE'>('CAR');

  useEffect(() => {
    apiRequest<PublicOverview>('/api/public/overview')
      .then(setOverview)
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#0B0F14] text-[#11161C] dark:text-[#F1F5F9] transition-colors duration-150">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0F141B]/95 backdrop-blur border-b border-[#E2E6EA] dark:border-[#242E3B]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#11161C] dark:text-white whitespace-nowrap shrink-0"
          >
            HORNET95
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475467] dark:text-[#94A3B8]">
            <a href="#services" className="hover:text-[#11161C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Service Rates
            </a>
            <a href="#track" className="hover:text-[#11161C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              QR Tracker
            </a>
            <a href="#workflow" className="hover:text-[#11161C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#reviews" className="hover:text-[#11161C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Reviews
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button
              type="button"
              onClick={() => onOpenAuth('admin')}
              className="px-4 py-2 text-sm font-medium text-white bg-[#11161C] dark:bg-[#D9531E] hover:bg-[#232C36] dark:hover:bg-[#C04616] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {authStatus.requiresFirstRunClaim ? 'Demo & Sign In' : 'Workshop Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Balanced 2-Column Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Content Column */}
            <div className="lg:col-span-7 flex flex-col justify-between bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-8 lg:p-10">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#667085] dark:text-[#94A3B8]">
                  <span>Cars &amp; Motorcycles</span>
                  <span aria-hidden="true">·</span>
                  <span>Mon–Sat, 08:00–19:00</span>
                  <span aria-hidden="true">·</span>
                  <span>Digital Vehicle Inspections</span>
                </div>

                <h1 className="font-display text-4xl lg:text-[3.1rem] font-bold leading-[1.08] tracking-tight text-[#11161C] dark:text-[#F1F5F9] [text-wrap:balance]">
                  Precision garage operations from bay booking to verified pickup.
                </h1>

                <p className="text-base text-[#475467] dark:text-[#94A3B8] leading-relaxed max-w-2xl">
                  HORNET95 unifies online service scheduling, mechanic bay dispatch, transactional spare parts control, photo-backed digital inspections, GST invoicing, and live QR status tracking in one fast platform.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('admin')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Open Demo &amp; Workshop Login
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('client-register')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-[#F2F4F7] dark:bg-[#1E2733] hover:bg-[#E4E7EC] dark:hover:bg-[#273242] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Register Vehicle (e.g. KA-06-SF-7865)
                  </button>
                </div>
              </div>

              {/* Live QR / Service Tracking Quick Input */}
              <div id="track" className="mt-8 pt-6 border-t border-[#EEF1F4] dark:border-[#242E3B] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="hero-track-input" className="text-xs font-semibold text-[#344054] dark:text-[#CBD5E1]">
                    Track a Vehicle by QR Code or Tracking Token
                  </label>
                  <span className="text-xs text-[#667085] dark:text-[#8492A6]">No login required</span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (tokenInput.trim()) onTrackToken(tokenInput.trim().toUpperCase());
                  }}
                  className="flex flex-col sm:flex-row gap-2.5"
                >
                  <div className="relative flex-1">
                    <QrCode className="w-4 h-4 text-[#667085] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="hero-track-input"
                      type="text"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="Enter token (e.g. TRK-H95-1001)"
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-mono uppercase bg-[#F8F9FA] dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:ring-2 focus:ring-[#D9531E]/25 focus:border-[#D9531E]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2.5 text-sm font-semibold text-white bg-[#11161C] dark:bg-[#1E2733] hover:bg-[#232C36] dark:hover:bg-[#2B3748] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Check Status
                  </button>
                </form>

                {overview && overview.sampleTokens.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#667085] dark:text-[#94A3B8]">
                    <span>Active demo slips:</span>
                    {overview.sampleTokens.map((item) => (
                      <button
                        key={item.token}
                        type="button"
                        onClick={() => onTrackToken(item.token)}
                        className="font-mono text-[#C2410C] dark:text-[#FB923C] hover:underline cursor-pointer"
                      >
                        {item.token} ({item.brand} {item.model})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Precision Workshop Bay Schematic */}
            <div className="lg:col-span-5 bg-[#11161C] dark:bg-[#141A22] text-white rounded-lg p-7 flex flex-col justify-between border border-[#1E2630] dark:border-[#242E3B]">
              <div className="flex items-center justify-between text-xs text-[#98A2B3] pb-4 border-b border-white/10">
                <span className="font-medium text-white">Service Bay Telemetry Blueprint</span>
                <span className="font-mono tabular-nums">3 Active Bays</span>
              </div>

              <div className="my-6 flex-1 flex items-center justify-center">
                <svg
                  viewBox="0 0 420 260"
                  className="w-full h-auto max-h-[250px]"
                  role="img"
                  aria-label="HORNET95 vehicle lift bay and multi-point diagnostic schematic"
                >
                  <defs>
                    <pattern id="h95-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="420" height="260" fill="url(#h95-grid)" rx="6" />
                  <rect x="28" y="24" width="364" height="176" rx="6" fill="none" stroke="rgba(255,255,255,0.18)" strokeDasharray="5 5" />

                  <g transform="translate(82, 54)">
                    <rect x="26" y="14" width="204" height="88" rx="28" fill="#1A222C" stroke="#E2E6EA" strokeWidth="1.75" />
                    <path d="M 74 20 L 166 20 L 182 32 L 182 84 L 166 96 L 74 96 L 62 84 L 62 32 Z" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" />
                    <rect x="52" y="6" width="32" height="9" rx="3" fill="#D9531E" />
                    <rect x="172" y="6" width="32" height="9" rx="3" fill="#D9531E" />
                    <rect x="52" y="101" width="32" height="9" rx="3" fill="#D9531E" />
                    <rect x="172" y="101" width="32" height="9" rx="3" fill="#D9531E" />
                    <line x1="68" y1="15" x2="68" y2="101" stroke="rgba(217,83,30,0.45)" strokeWidth="1.2" />
                    <line x1="188" y1="15" x2="188" y2="101" stroke="rgba(217,83,30,0.45)" strokeWidth="1.2" />
                    <circle cx="68" cy="58" r="10" fill="rgba(217,83,30,0.22)" stroke="#D9531E" strokeWidth="1.5" />
                    <circle cx="188" cy="58" r="7" fill="rgba(22,163,74,0.22)" stroke="#22C55E" strokeWidth="1.5" />
                    <line x1="78" y1="58" x2="181" y2="58" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" strokeDasharray="3 3" />
                  </g>

                  <text x="42" y="44" fill="#98A2B3" fontSize="10" fontFamily="IBM Plex Mono, monospace">ECU + POWERTRAIN</text>
                  <text x="278" y="44" fill="#98A2B3" fontSize="10" fontFamily="IBM Plex Mono, monospace">BRAKE &amp; AXLE</text>
                  <text x="42" y="226" fill="#E2E6EA" fontSize="11" fontFamily="IBM Plex Mono, monospace">CAR BASE: ₹2,500.00</text>
                  <text x="242" y="226" fill="#FB923C" fontSize="11" fontFamily="IBM Plex Mono, monospace">BIKE BASE: ₹1,000.00</text>
                </svg>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-5 border-t border-white/10">
                <div>
                  <div className="text-2xl font-display font-bold font-mono tabular-nums text-white">
                    {overview ? overview.stats.completedServices : 3}+
                  </div>
                  <div className="text-xs text-[#98A2B3] mt-0.5">Verified Jobs</div>
                </div>
                <div>
                  <div className="text-2xl font-display font-bold font-mono tabular-nums text-white">
                    {overview ? overview.stats.activeSpecialists : 3}
                  </div>
                  <div className="text-xs text-[#98A2B3] mt-0.5">Active Specialists</div>
                </div>
                <div>
                  <div className="text-2xl font-display font-bold font-mono tabular-nums text-white">
                    {overview ? overview.stats.avgRating.toFixed(1) : '4.7'}/5
                  </div>
                  <div className="text-xs text-[#98A2B3] mt-0.5">Owner Rating</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 4-Column Service Rate Strip Below Hero */}
        <section id="services" className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">
                Transparent Base Service Rates
              </h2>
              <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-1">
                Standardized labor pricing for cars and motorcycles before itemized spare parts and 18% GST.
              </p>
            </div>

            <div className="inline-flex items-center p-1 bg-[#E9EDF2] dark:bg-[#141A22] border border-transparent dark:border-[#242E3B] rounded-md self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setVehicleClass('CAR')}
                className={`px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  vehicleClass === 'CAR'
                    ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
                    : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
                }`}
              >
                Car Pricing
              </button>
              <button
                type="button"
                onClick={() => setVehicleClass('BIKE')}
                className={`px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  vehicleClass === 'BIKE'
                    ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
                    : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
                }`}
              >
                Bike Pricing
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(overview?.pricing.slice(0, 4) || []).map((item) => {
              const pricePaise = vehicleClass === 'CAR' ? item.carPricePaise : item.bikePricePaise;
              return (
                <div
                  key={item.code}
                  className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="text-xs text-[#667085] dark:text-[#94A3B8] font-mono tabular-nums">
                      {vehicleClass} · Est. {item.durationMins} mins
                    </div>
                    <h3 className="font-display text-base font-semibold text-[#11161C] dark:text-[#F1F5F9] mt-1.5">
                      {item.label}
                    </h3>
                  </div>
                  <div className="flex items-baseline justify-between pt-3 border-t border-[#EEF1F4] dark:border-[#242E3B]">
                    <span className="font-mono text-xl font-semibold tabular-nums text-[#11161C] dark:text-white">
                      {formatRupees(pricePaise)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('client-register')}
                      className="text-xs font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Book slot
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Workshop Capabilities Section */}
        <section id="workflow" className="max-w-7xl mx-auto px-6 py-10">
          <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-8">
            <div className="max-w-2xl mb-8">
              <h2 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">
                Complete End-to-End Garage Architecture
              </h2>
              <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-1">
                Every workflow module from the HORNET95 specification works out of the box with role-based access control and live persistence.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-[#11161C] dark:text-[#F1F5F9] font-display font-semibold">
                  <CalendarClock className="w-4 h-4 text-[#D9531E]" />
                  <span>01. Conflict-Free Online Booking</span>
                </div>
                <p className="text-sm text-[#475467] dark:text-[#94A3B8] leading-relaxed">
                  Server-validated time slots enforcing Mon–Sat 08:00–19:00 workshop hours, duplicate vehicle checks, and 3-bay hourly capacity limits.
                </p>
                <ul className="space-y-1 text-xs text-[#475467] dark:text-[#94A3B8] pt-1">
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" /> Automatic QR tracking slip generation</li>
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" /> Live mechanic dispatch &amp; workload balance</li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-[#11161C] dark:text-[#F1F5F9] font-display font-semibold">
                  <Wrench className="w-4 h-4 text-[#D9531E]" />
                  <span>02. Transactional Inventory &amp; DVI</span>
                </div>
                <p className="text-sm text-[#475467] dark:text-[#94A3B8] leading-relaxed">
                  Atomic spare parts deduction linked to service jobs prevents negative stock and fires instant low-stock alerts when thresholds drop.
                </p>
                <ul className="space-y-1 text-xs text-[#475467] dark:text-[#94A3B8] pt-1">
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" /> Photo-backed 6-point digital inspections</li>
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" /> Exact integer-paise GST invoicing</li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-[#11161C] dark:text-[#F1F5F9] font-display font-semibold">
                  <ShieldCheck className="w-4 h-4 text-[#D9531E]" />
                  <span>03. RBAC Security &amp; AI Diagnostics</span>
                </div>
                <p className="text-sm text-[#475467] dark:text-[#94A3B8] leading-relaxed">
                  Strict ADMIN and CLIENT boundaries with scrypt password hashing, ownership-verified feedback, and server-side Gemini diagnostic assistance.
                </p>
                <ul className="space-y-1 text-xs text-[#475467] dark:text-[#94A3B8] pt-1">
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" /> Privacy-safe public QR tracking view</li>
                  <li className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" /> Revenue, fleet &amp; mechanic analytics</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Verified Customer Reviews */}
        <section id="reviews" className="max-w-7xl mx-auto px-6 pt-4 pb-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">
                Verified Vehicle Owner Reviews
              </h2>
              <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-1">
                Reviews are restricted server-side to completed service bookings.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('client-login')}
              className="text-sm font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline self-start sm:self-auto cursor-pointer"
            >
              Sign in to review a completed service
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {(overview?.reviews || []).map((rev) => (
              <article key={rev.id} className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#667085] dark:text-[#94A3B8]">
                    <span className="font-mono font-semibold text-[#11161C] dark:text-white inline-flex items-center gap-1 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-[#D9531E] text-[#D9531E]" />
                      {rev.rating}.0 / 5
                    </span>
                    <span className="font-mono tabular-nums">{formatShortDate(rev.created_at)}</span>
                  </div>
                  <p className="text-sm text-[#344054] dark:text-[#CBD5E1] leading-relaxed">“{rev.comments}”</p>
                </div>

                <div className="pt-3 border-t border-[#EEF1F4] dark:border-[#242E3B] text-xs text-[#667085] dark:text-[#94A3B8] flex items-center justify-between">
                  <span className="font-semibold text-[#11161C] dark:text-[#F1F5F9]">{rev.customer_name}</span>
                  <span>
                    {rev.brand} {rev.model} · {rev.vehicle_type}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E6EA] dark:border-[#242E3B] bg-white dark:bg-[#0F141B]">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#667085] dark:text-[#94A3B8]">
          <div>HORNET95 Garage Management System · Automotive &amp; Two-Wheeler Service Operations</div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onOpenAuth('admin')}
              className="hover:text-[#11161C] dark:hover:text-white cursor-pointer"
            >
              Admin Console
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('client-login')}
              className="hover:text-[#11161C] dark:hover:text-white cursor-pointer"
            >
              Client Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
