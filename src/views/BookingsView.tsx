import { useEffect, useState } from 'react';
import { Plus, QrCode, Search, X, Copy, Check, ExternalLink } from 'lucide-react';
import { apiRequest, formatDateTime, formatRupees } from '../api';
import type { AuthUser, Mechanic, ServiceBooking, Vehicle } from '../types';

interface BookingsViewProps {
  user: AuthUser;
  onOpenPublicTracker: (token: string) => void;
}

const SERVICE_OPTIONS = [
  { code: 'GENERAL_SERVICE', label: 'General Periodic Service (Car ₹2,500 · Bike ₹1,000)' },
  { code: 'ENGINE_DIAGNOSTICS', label: 'Engine & ECU Diagnostics (Car ₹1,200 · Bike ₹650)' },
  { code: 'BRAKE_SUSPENSION', label: 'Brake & Suspension Overhaul (Car ₹1,850 · Bike ₹850)' },
  { code: 'OIL_FILTER_CHANGE', label: 'Synthetic Oil & Filter Change (Car ₹1,400 · Bike ₹600)' },
  { code: 'ELECTRICAL_BATTERY', label: 'Electrical & Battery Service (Car ₹1,100 · Bike ₹550)' },
  { code: 'FULL_DETAILING', label: 'Deep Clean & Protective Detailing (Car ₹2,200 · Bike ₹950)' },
];

const STATUS_OPTIONS = ['ALL', 'PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;

export function BookingsView({ user, onOpenPublicTracker }: BookingsViewProps) {
  const [bookings, setBookings] = useState<ServiceBooking[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [regNumber, setRegNumber] = useState('');
  const [serviceType, setServiceType] = useState('GENERAL_SERVICE');
  const [appointmentDate, setAppointmentDate] = useState('2026-12-04T10:30');
  const [assignedMechanicId, setAssignedMechanicId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [qrModal, setQrModal] = useState<{
    booking: ServiceBooking;
    qrDataUrl: string;
    trackingUrl: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [bRes, vRes, mRes] = await Promise.all([
        apiRequest<{ bookings: ServiceBooking[] }>('/api/bookings'),
        apiRequest<{ vehicles: Vehicle[] }>('/api/vehicles'),
        apiRequest<{ mechanics: Mechanic[] }>('/api/mechanics'),
      ]);
      setBookings(bRes.bookings);
      setVehicles(vRes.vehicles);
      setMechanics(mRes.mechanics);
      if (!regNumber && vRes.vehicles.length > 0) {
        setRegNumber(vRes.vehicles[0].registrationNumber);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/api/bookings', {
        method: 'POST',
        body: {
          registrationNumber: regNumber,
          serviceType,
          appointmentDate,
          assignedMechanicId: assignedMechanicId ? Number(assignedMechanicId) : null,
          notes,
        },
      });
      setShowModal(false);
      setNotes('');
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Booking validation failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateBooking(id: number, patch: { status?: string; assignedMechanicId?: number | null }) {
    setError('');
    try {
      await apiRequest(`/api/bookings/${id}`, { method: 'PATCH', body: patch });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update booking.');
    }
  }

  async function openQrModal(booking: ServiceBooking) {
    try {
      const qr = await apiRequest<{ qrDataUrl: string; trackingUrl: string }>(
        `/api/public/qr/${encodeURIComponent(booking.trackingToken)}`
      );
      setQrModal({ booking, qrDataUrl: qr.qrDataUrl, trackingUrl: qr.trackingUrl });
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate QR code.');
    }
  }

  const filtered = bookings.filter((b) => {
    if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        b.registrationNumber.toLowerCase().includes(q) ||
        b.vehicleDisplay.toLowerCase().includes(q) ||
        b.ownerName.toLowerCase().includes(q) ||
        b.trackingToken.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">
            {user.role === 'ADMIN' ? 'Online Service Bookings & Dispatch' : 'My Service Bookings'}
          </h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-0.5">
            Mon–Sat 08:00–19:00 slot validation with bay conflict protection and live QR tracking slips.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError('');
            setShowModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Service Booking
        </button>
      </div>

      {error && (
        <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-4 py-3 text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#E9EDF2] dark:bg-[#141A22] border border-transparent dark:border-[#242E3B] rounded-md">
          {STATUS_OPTIONS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
                  : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
              }`}
            >
              {st === 'ALL' ? 'All' : st.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#667085] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search plate, owner, or token..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#141A22] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:ring-2 focus:ring-[#D9531E]/25 focus:border-[#D9531E]"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-11 bg-[#F2F4F7] dark:bg-[#1E2733] rounded" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-[#11161C] dark:text-white">No bookings match your current filter.</p>
            <p className="text-xs text-[#667085] dark:text-[#94A3B8]">
              {vehicles.length === 0
                ? 'Register a vehicle first in the Vehicles tab before scheduling a service slot.'
                : 'Click New Service Booking to reserve an available workshop bay.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F9FA] dark:bg-[#0F141B] border-b border-[#EEF1F4] dark:border-[#242E3B] text-xs font-semibold text-[#667085] dark:text-[#94A3B8]">
                  <th className="px-5 py-3">Vehicle &amp; Token</th>
                  <th className="px-4 py-3">Service &amp; Slot</th>
                  <th className="px-4 py-3">Specialist</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Base Est.</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4] dark:divide-[#242E3B] text-sm">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#1A222C]">
                    <td className="px-5 py-3.5 align-top">
                      <div className="font-mono font-semibold text-[#11161C] dark:text-white tabular-nums">
                        {b.registrationNumber}
                      </div>
                      <div className="text-xs text-[#475467] dark:text-[#94A3B8] mt-0.5">
                        {b.vehicleDisplay} · {b.vehicleType} · {b.ownerName}
                      </div>
                      <div className="text-xs font-mono text-[#667085] dark:text-[#8492A6] mt-0.5">{b.trackingToken}</div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-[#11161C] dark:text-white">{b.serviceLabel}</div>
                      <div className="text-xs font-mono tabular-nums text-[#475467] dark:text-[#94A3B8] mt-0.5">
                        {formatDateTime(b.appointmentDate)}
                      </div>
                      {b.notes && (
                        <div className="text-xs text-[#667085] dark:text-[#8492A6] mt-1 max-w-xs truncate" title={b.notes}>
                          {b.notes}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      {user.role === 'ADMIN' ? (
                        <select
                          aria-label={`Assign mechanic for booking ${b.id}`}
                          value={b.assignedMechanicId ?? ''}
                          onChange={(e) =>
                            handleUpdateBooking(b.id, {
                              assignedMechanicId: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="text-xs bg-white dark:bg-[#0F141B] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded px-2.5 py-1.5 text-[#11161C] dark:text-[#F1F5F9] focus:outline-none focus:border-[#D9531E]"
                        >
                          <option value="">Unassigned</option>
                          {mechanics.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} {m.available ? '' : '(Off)'}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-[#344054] dark:text-[#CBD5E1]">{b.mechanicName || 'Awaiting assignment'}</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      {user.role === 'ADMIN' ? (
                        <select
                          aria-label={`Update status for booking ${b.id}`}
                          value={b.status}
                          onChange={(e) => handleUpdateBooking(b.id, { status: e.target.value })}
                          className={`text-xs font-semibold bg-white dark:bg-[#0F141B] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded px-2.5 py-1.5 focus:outline-none focus:border-[#D9531E] ${
                            b.status === 'COMPLETED'
                              ? 'text-[#15803D] dark:text-[#4ADE80]'
                              : b.status === 'CANCELLED'
                                ? 'text-[#B91C1C] dark:text-[#F87171]'
                                : b.status === 'IN_PROGRESS'
                                  ? 'text-[#C2410C] dark:text-[#FB923C]'
                                  : 'text-[#11161C] dark:text-white'
                          }`}
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="CONFIRMED">CONFIRMED</option>
                          <option value="IN_PROGRESS">IN PROGRESS</option>
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </select>
                      ) : (
                        <span
                          className={`text-xs font-semibold ${
                            b.status === 'COMPLETED'
                              ? 'text-[#15803D] dark:text-[#4ADE80]'
                              : b.status === 'CANCELLED'
                                ? 'text-[#B91C1C] dark:text-[#F87171]'
                                : b.status === 'IN_PROGRESS'
                                  ? 'text-[#C2410C] dark:text-[#FB923C]'
                                  : 'text-[#11161C] dark:text-white'
                          }`}
                        >
                          {b.status.replace('_', ' ')}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top text-right font-mono tabular-nums text-[#11161C] dark:text-white">
                      {formatRupees(b.estimatedCostPaise)}
                    </td>

                    <td className="px-5 py-3.5 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openQrModal(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-[#F2F4F7] dark:bg-[#1E2733] hover:bg-[#E4E7EC] dark:hover:bg-[#273242] rounded transition-colors cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          QR Slip
                        </button>
                        {user.role === 'CLIENT' && ['PENDING', 'CONFIRMED'].includes(b.status) && (
                          <button
                            type="button"
                            onClick={() => handleUpdateBooking(b.id, { status: 'CANCELLED' })}
                            className="px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] dark:text-[#F87171] hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">Schedule Service Appointment</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-[#667085] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {formError && (
                <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-3.5 py-2.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                  {formError}
                </div>
              )}

              {vehicles.length === 0 ? (
                <p className="text-sm text-[#B45309] dark:text-[#FBBF24]">
                  No registered vehicles found. Please register a car or bike in the Vehicles section first.
                </p>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Vehicle</label>
                    <select
                      required
                      value={regNumber}
                      onChange={(e) => setRegNumber(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    >
                      {vehicles.map((v) => (
                        <option key={v.registrationNumber} value={v.registrationNumber}>
                          {v.registrationNumber} — {v.brand} {v.model} ({v.vehicleType})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Service Package</label>
                    <select
                      required
                      value={serviceType}
                      onChange={(e) => setServiceType(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    >
                      {SERVICE_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">
                      Appointment Date &amp; Time (Mon–Sat, 08:00–18:30)
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={appointmentDate}
                      onChange={(e) => setAppointmentDate(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    />
                  </div>

                  {user.role === 'ADMIN' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">
                        Assign Specialist (Optional)
                      </label>
                      <select
                        value={assignedMechanicId}
                        onChange={(e) => setAssignedMechanicId(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                      >
                        <option value="">Assign later</option>
                        {mechanics.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} — {m.specialization} ({m.available ? 'Available' : 'Off Duty'})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Service Notes / Symptoms</label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Describe vibration, warning lights, mileage milestone, or specific requests..."
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="px-4 py-2 text-sm font-medium text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md cursor-pointer disabled:opacity-60"
                    >
                      {submitting ? 'Validating Slot...' : 'Confirm Booking'}
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {qrModal && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">Customer QR Tracking Slip</h2>
                <p className="text-xs font-mono text-[#667085] dark:text-[#94A3B8]">{qrModal.booking.trackingToken}</p>
              </div>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="p-1.5 text-[#667085] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 text-center space-y-4">
              <div className="inline-block p-3 bg-white border border-[#E2E6EA] rounded-lg">
                <img
                  src={qrModal.qrDataUrl}
                  alt={`QR Code for ${qrModal.booking.trackingToken}`}
                  referrerPolicy="no-referrer"
                  className="w-52 h-52 mx-auto"
                />
              </div>

              <div className="space-y-1">
                <div className="font-mono font-semibold text-sm text-[#11161C] dark:text-white">
                  {qrModal.booking.registrationNumber} · {qrModal.booking.vehicleDisplay}
                </div>
                <p className="text-xs text-[#667085] dark:text-[#94A3B8]">
                  Exposes only customer-safe service stage &amp; inspection summary. Zero personal contact details or private billing data.
                </p>
              </div>

              <div className="flex items-center gap-2 bg-[#F8F9FA] dark:bg-[#0F141B] border border-[#E2E6EA] dark:border-[#242E3B] rounded-md p-2 text-left">
                <input
                  type="text"
                  readOnly
                  value={qrModal.trackingUrl}
                  className="flex-1 text-xs font-mono bg-transparent text-[#344054] dark:text-[#CBD5E1] focus:outline-none truncate"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(qrModal.trackingUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#11161C] dark:text-white bg-white dark:bg-[#1E2733] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <a
                  href={qrModal.qrDataUrl}
                  download={`HORNET95-${qrModal.booking.trackingToken}.png`}
                  className="px-4 py-2 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-[#F2F4F7] dark:bg-[#1E2733] hover:bg-[#E4E7EC] dark:hover:bg-[#273242] rounded-md"
                >
                  Download QR PNG
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const token = qrModal.booking.trackingToken;
                    setQrModal(null);
                    onOpenPublicTracker(token);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md cursor-pointer"
                >
                  Open Live Tracker
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
