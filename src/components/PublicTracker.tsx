import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Wrench, Search, ShieldCheck, AlertTriangle } from 'lucide-react';
import { apiRequest, formatDateTime, formatShortDate } from '../api';
import type { PublicTrackingData, ThemeMode } from '../types';
import { ThemeToggle } from './ThemeToggle';

interface PublicTrackerProps {
  initialToken: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBack: () => void;
  onOpenAuth: () => void;
}

const STAGES: Array<{ key: PublicTrackingData['status']; label: string; detail: string }> = [
  { key: 'PENDING', label: 'Booked', detail: 'Appointment logged & slot reserved' },
  { key: 'CONFIRMED', label: 'Confirmed', detail: 'Specialist bay assigned' },
  { key: 'IN_PROGRESS', label: 'In Service', detail: 'Active workshop servicing & inspection' },
  { key: 'COMPLETED', label: 'Ready for Pickup', detail: 'Quality verification passed' },
];

const CHECKLIST_LABELS: Record<string, string> = {
  brakes: 'Braking System',
  tires: 'Tires & Tread',
  engineOil: 'Engine & Fluids',
  battery: 'Battery & Charging',
  suspension: 'Suspension & Steering',
  electrical: 'Lighting & Electrical',
};

export function PublicTracker({ initialToken, theme, onToggleTheme, onBack, onOpenAuth }: PublicTrackerProps) {
  const [queryToken, setQueryToken] = useState(initialToken);
  const [data, setData] = useState<PublicTrackingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function lookup(token: string) {
    const clean = token.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<PublicTrackingData>(`/api/public/track/${encodeURIComponent(clean)}`);
      setData(res);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Unable to locate tracking code.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    lookup(initialToken);
  }, [initialToken]);

  const currentStageIdx = data
    ? data.status === 'CANCELLED'
      ? -1
      : STAGES.findIndex((s) => s.key === data.status)
    : -1;

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#0B0F14] text-[#11161C] dark:text-[#F1F5F9] transition-colors duration-150">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0F141B]/95 backdrop-blur border-b border-[#E2E6EA] dark:border-[#242E3B]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onBack}
            className="font-display text-xl font-bold tracking-tight text-[#11161C] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            HORNET95
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475467] dark:text-[#94A3B8]">
            <button
              type="button"
              onClick={onBack}
              className="hover:text-[#11161C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Back to Overview
            </button>
            <span className="text-[#11161C] dark:text-white font-semibold whitespace-nowrap shrink-0">
              Live Service Tracker
            </span>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-sm font-medium text-white bg-[#11161C] dark:bg-[#D9531E] hover:bg-[#232C36] dark:hover:bg-[#C04616] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Workshop Sign In
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10 space-y-8">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to HORNET95
          </button>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#11161C] dark:text-[#F1F5F9]">
            Live Vehicle Service Status
          </h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-1">
            Customer-safe workshop tracker. Personal contact details and billing figures are never exposed publicly.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(queryToken);
          }}
          className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-5 flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#667085] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryToken}
              onChange={(e) => setQueryToken(e.target.value)}
              placeholder="Enter tracking code (e.g. TRK-H95-1001)"
              className="w-full pl-10 pr-4 py-2.5 text-sm font-mono uppercase bg-[#F8F9FA] dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:ring-2 focus:ring-[#D9531E]/25 focus:border-[#D9531E]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Searching...' : 'Track Service'}
          </button>
        </form>

        {error && (
          <div className="bg-white dark:bg-[#141A22] border border-[#FCA5A5] dark:border-[#7F1D1D] rounded-lg p-5 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#B91C1C] dark:text-[#F87171] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#B91C1C] dark:text-[#F87171]">Tracking Code Not Found</p>
              <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-1">{error}</p>
            </div>
          </div>
        )}

        {loading && !data && !error && (
          <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-8 space-y-4 animate-pulse">
            <div className="h-6 w-48 bg-[#EEF1F4] dark:bg-[#1E2733] rounded" />
            <div className="h-4 w-80 bg-[#EEF1F4] dark:bg-[#1E2733] rounded" />
            <div className="grid grid-cols-4 gap-4 pt-4">
              <div className="h-16 bg-[#EEF1F4] dark:bg-[#1E2733] rounded" />
              <div className="h-16 bg-[#EEF1F4] dark:bg-[#1E2733] rounded" />
              <div className="h-16 bg-[#EEF1F4] dark:bg-[#1E2733] rounded" />
              <div className="h-16 bg-[#EEF1F4] dark:bg-[#1E2733] rounded" />
            </div>
          </div>
        )}

        {data && (
          <div className="space-y-6">
            <section className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-6 space-y-6">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-6 border-b border-[#EEF1F4] dark:border-[#242E3B]">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#667085] dark:text-[#94A3B8] font-mono tabular-nums">
                    <span className="font-semibold text-[#11161C] dark:text-white">{data.trackingToken}</span>
                    <span aria-hidden="true">·</span>
                    <span>{data.vehicleType}</span>
                    <span aria-hidden="true">·</span>
                    <span>Plate {data.maskedRegistration}</span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-[#11161C] dark:text-white mt-1.5">
                    {data.vehicleDisplay}
                  </h2>
                  <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-1">{data.serviceLabel}</p>
                </div>

                <div className="text-left md:text-right">
                  <div className="text-xs text-[#667085] dark:text-[#94A3B8]">Current Status</div>
                  <div
                    className={`text-base font-semibold mt-0.5 ${
                      data.status === 'COMPLETED'
                        ? 'text-[#15803D] dark:text-[#4ADE80]'
                        : data.status === 'CANCELLED'
                          ? 'text-[#B91C1C] dark:text-[#F87171]'
                          : data.status === 'IN_PROGRESS'
                            ? 'text-[#C2410C] dark:text-[#FB923C]'
                            : 'text-[#11161C] dark:text-white'
                    }`}
                  >
                    {data.status.replace('_', ' ')}
                  </div>
                  <div className="text-xs text-[#667085] dark:text-[#94A3B8] font-mono tabular-nums mt-1">
                    Slot: {formatDateTime(data.appointmentDate)}
                  </div>
                </div>
              </div>

              {data.status === 'CANCELLED' ? (
                <div className="py-4 text-sm text-[#B91C1C] dark:text-[#F87171] font-medium">
                  This appointment has been cancelled. Contact HORNET95 reception or sign in to schedule a new time slot.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  {STAGES.map((stage, idx) => {
                    const completed = idx < currentStageIdx;
                    const active = idx === currentStageIdx;
                    return (
                      <div key={stage.key} className="space-y-2">
                        <div
                          className={`h-1.5 w-full rounded-sm ${
                            completed
                              ? 'bg-[#15803D] dark:bg-[#22C55E]'
                              : active
                                ? 'bg-[#D9531E]'
                                : 'bg-[#E2E6EA] dark:bg-[#242E3B]'
                          }`}
                        />
                        <div className="flex items-center gap-1.5">
                          {completed ? (
                            <CheckCircle2 className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] shrink-0" />
                          ) : active ? (
                            <Wrench className="w-4 h-4 text-[#D9531E] dark:text-[#FB923C] shrink-0" />
                          ) : (
                            <Clock className="w-4 h-4 text-[#98A2B3] dark:text-[#64748B] shrink-0" />
                          )}
                          <span
                            className={`text-sm font-semibold ${
                              completed || active ? 'text-[#11161C] dark:text-white' : 'text-[#667085] dark:text-[#94A3B8]'
                            }`}
                          >
                            {stage.label}
                          </span>
                        </div>
                        <p className="text-xs text-[#667085] dark:text-[#94A3B8] leading-relaxed">{stage.detail}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-4 border-t border-[#EEF1F4] dark:border-[#242E3B] flex flex-wrap items-center justify-between gap-4 text-sm">
                <div>
                  <span className="text-[#667085] dark:text-[#94A3B8]">Assigned Workshop Bay: </span>
                  <span className="font-medium text-[#11161C] dark:text-white">{data.specialistBay}</span>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs text-[#475467] dark:text-[#94A3B8]">
                  <ShieldCheck className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
                  <span>Privacy-safe live tracking view</span>
                </div>
              </div>
            </section>

            <section className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EEF1F4] dark:border-[#242E3B]">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#11161C] dark:text-white">
                    Digital Vehicle Inspection Summary
                  </h3>
                  <p className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">
                    Multi-point workshop health verification
                  </p>
                </div>
                {data.inspection && (
                  <div className="text-right">
                    <span
                      className={`text-sm font-semibold ${
                        data.inspection.conditionStatus === 'EXCELLENT' || data.inspection.conditionStatus === 'GOOD'
                          ? 'text-[#15803D] dark:text-[#4ADE80]'
                          : data.inspection.conditionStatus === 'ATTENTION_NEEDED'
                            ? 'text-[#B45309] dark:text-[#FBBF24]'
                            : 'text-[#B91C1C] dark:text-[#F87171]'
                      }`}
                    >
                      Condition: {data.inspection.conditionStatus.replace('_', ' ')}
                    </span>
                    <div className="text-xs text-[#667085] dark:text-[#94A3B8] font-mono tabular-nums">
                      Logged {formatShortDate(data.inspection.inspectionDate)}
                    </div>
                  </div>
                )}
              </div>

              {!data.inspection ? (
                <p className="text-sm text-[#667085] dark:text-[#94A3B8] pt-4">
                  Digital inspection report will appear here as soon as our technician completes the bay check-in.
                </p>
              ) : (
                <div className="pt-5 space-y-5">
                  <p className="text-sm text-[#344054] dark:text-[#CBD5E1] leading-relaxed">{data.inspection.summaryNotes}</p>

                  {Object.keys(data.inspection.checklist).length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-3 pt-2 border-t border-[#EEF1F4] dark:border-[#242E3B]">
                      {Object.entries(data.inspection.checklist).map(([key, status]) => (
                        <div key={key} className="flex items-center justify-between py-1.5 border-b border-[#F2F4F7] dark:border-[#1E2733]">
                          <span className="text-xs text-[#475467] dark:text-[#94A3B8]">{CHECKLIST_LABELS[key] || key}</span>
                          <span
                            className={`text-xs font-mono font-semibold ${
                              status === 'PASS'
                                ? 'text-[#15803D] dark:text-[#4ADE80]'
                                : status === 'ATTENTION'
                                  ? 'text-[#B45309] dark:text-[#FBBF24]'
                                  : 'text-[#B91C1C] dark:text-[#F87171]'
                            }`}
                          >
                            {status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {data.inspection.photos.length > 0 && (
                    <div className="pt-2">
                      <div className="text-xs font-semibold text-[#475467] dark:text-[#CBD5E1] mb-3">Inspection Photos</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {data.inspection.photos.map((photoUrl, idx) => (
                          <a
                            key={photoUrl}
                            href={photoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="block aspect-[4/3] bg-[#EEF1F4] dark:bg-[#1A222C] border border-[#E2E6EA] dark:border-[#242E3B] rounded-md overflow-hidden"
                          >
                            <img
                              src={photoUrl}
                              alt={`Vehicle inspection photo ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
