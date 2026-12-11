import { useEffect, useState } from 'react';
import { Plus, Upload, X } from 'lucide-react';
import { apiRequest, formatDateTime } from '../api';
import type { AuthUser, Inspection, ServiceBooking, Vehicle } from '../types';

interface InspectionsViewProps {
  user: AuthUser;
}

const CHECKLIST_KEYS: Array<{ key: string; label: string }> = [
  { key: 'brakes', label: 'Braking System' },
  { key: 'tires', label: 'Tires & Tread' },
  { key: 'engineOil', label: 'Engine & Oil' },
  { key: 'battery', label: 'Battery & Charging' },
  { key: 'suspension', label: 'Suspension & Steering' },
  { key: 'electrical', label: 'Lights & Electrical' },
];

export function InspectionsView({ user }: InspectionsViewProps) {
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [bookings, setBookings] = useState<ServiceBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadingId, setUploadingId] = useState<number | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [regNumber, setRegNumber] = useState('');
  const [bookingId, setBookingId] = useState('');
  const [conditionStatus, setConditionStatus] = useState<'EXCELLENT' | 'GOOD' | 'ATTENTION_NEEDED' | 'CRITICAL'>('GOOD');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [checklist, setChecklist] = useState<Record<string, 'PASS' | 'ATTENTION' | 'REPLACE'>>({
    brakes: 'PASS',
    tires: 'PASS',
    engineOil: 'PASS',
    battery: 'PASS',
    suspension: 'PASS',
    electrical: 'PASS',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [iRes, vRes, bRes] = await Promise.all([
        apiRequest<{ inspections: Inspection[] }>('/api/inspections'),
        apiRequest<{ vehicles: Vehicle[] }>('/api/vehicles'),
        apiRequest<{ bookings: ServiceBooking[] }>('/api/bookings'),
      ]);
      setInspections(iRes.inspections);
      setVehicles(vRes.vehicles);
      setBookings(bRes.bookings);
      if (!regNumber && vRes.vehicles.length > 0) {
        setRegNumber(vRes.vehicles[0].registrationNumber);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load inspection reports.');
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
      await apiRequest('/api/inspections', {
        method: 'POST',
        body: {
          registrationNumber: regNumber,
          bookingId: bookingId ? Number(bookingId) : null,
          conditionStatus,
          inspectionNotes,
          checklist,
        },
      });
      setShowModal(false);
      setInspectionNotes('');
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save inspection report.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePhotoUpload(inspectionId: number, files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingId(inspectionId);
    setError('');
    try {
      const formData = new FormData();
      Array.from(files).slice(0, 4).forEach((f) => formData.append('photos', f));
      await apiRequest(`/api/inspections/${inspectionId}/photos`, {
        method: 'POST',
        formData,
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">Digital Vehicle Inspections (DVI)</h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-0.5">
            6-point health verification with controlled JPEG/PNG/WebP photo evidence synced to customer QR tracking.
          </p>
        </div>

        {user.role === 'ADMIN' && (
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setShowModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Log Inspection
          </button>
        )}
      </div>

      {error && (
        <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-4 py-3 text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg" />
          ))}
        </div>
      ) : inspections.length === 0 ? (
        <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-10 text-center text-sm text-[#667085] dark:text-[#94A3B8]">
          No digital inspection reports recorded yet.
        </div>
      ) : (
        <div className="space-y-4">
          {inspections.map((insp) => (
            <article key={insp.id} className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#EEF1F4] dark:border-[#242E3B]">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#667085] dark:text-[#94A3B8] font-mono tabular-nums">
                    <span className="font-semibold text-[#11161C] dark:text-white">{insp.registrationNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{insp.vehicleType}</span>
                    <span aria-hidden="true">·</span>
                    <span>Inspector: {insp.inspectorName}</span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white mt-1">
                    {insp.vehicleDisplay} — {insp.ownerName}
                  </h2>
                </div>

                <div className="text-left sm:text-right">
                  <div
                    className={`text-sm font-semibold ${
                      insp.conditionStatus === 'EXCELLENT' || insp.conditionStatus === 'GOOD'
                        ? 'text-[#15803D] dark:text-[#4ADE80]'
                        : insp.conditionStatus === 'ATTENTION_NEEDED'
                          ? 'text-[#B45309] dark:text-[#FBBF24]'
                          : 'text-[#B91C1C] dark:text-[#F87171]'
                    }`}
                  >
                    {insp.conditionStatus.replace('_', ' ')}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#667085] dark:text-[#94A3B8] mt-0.5">
                    {formatDateTime(insp.inspectionDate)}
                  </div>
                </div>
              </div>

              <p className="text-sm text-[#344054] dark:text-[#CBD5E1] leading-relaxed">{insp.inspectionNotes}</p>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-2.5 pt-2 border-t border-[#EEF1F4] dark:border-[#242E3B]">
                {CHECKLIST_KEYS.map(({ key, label }) => {
                  const val = insp.checklist[key] || 'PASS';
                  return (
                    <div key={key} className="flex items-center justify-between py-1 border-b border-[#F2F4F7] dark:border-[#1E2733]">
                      <span className="text-xs text-[#475467] dark:text-[#94A3B8]">{label}</span>
                      <span
                        className={`text-xs font-mono font-semibold ${
                          val === 'PASS'
                            ? 'text-[#15803D] dark:text-[#4ADE80]'
                            : val === 'ATTENTION'
                              ? 'text-[#B45309] dark:text-[#FBBF24]'
                              : 'text-[#B91C1C] dark:text-[#F87171]'
                        }`}
                      >
                        {val}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[#EEF1F4] dark:border-[#242E3B] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#475467] dark:text-[#CBD5E1]">
                    Evidence Photos ({insp.photos.length})
                  </span>
                  {user.role === 'ADMIN' && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-[#F2F4F7] dark:bg-[#1E2733] hover:bg-[#E4E7EC] dark:hover:bg-[#273242] rounded cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingId === insp.id ? 'Uploading...' : 'Attach Inspection Photos'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={uploadingId === insp.id}
                        onChange={(e) => handlePhotoUpload(insp.id, e.target.files)}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>

                {insp.photos.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                    {insp.photos.map((url, idx) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="block aspect-[4/3] bg-[#F2F4F7] dark:bg-[#1A222C] border border-[#E2E6EA] dark:border-[#242E3B] rounded overflow-hidden"
                      >
                        <img
                          src={url}
                          alt={`Inspection ${insp.id} photo ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/70 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">New Digital Vehicle Inspection</h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5 text-[#667085] dark:text-[#94A3B8] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-3.5 py-2.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Vehicle</label>
                  <select
                    required
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  >
                    {vehicles.map((v) => (
                      <option key={v.registrationNumber} value={v.registrationNumber}>
                        {v.registrationNumber} — {v.brand} {v.model}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Linked Booking (Optional)</label>
                  <select
                    value={bookingId}
                    onChange={(e) => setBookingId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  >
                    <option value="">Standalone Inspection</option>
                    {bookings
                      .filter((b) => b.registrationNumber === regNumber)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          #{b.id} — {b.trackingToken} ({b.status})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Overall Condition Status</label>
                <select
                  value={conditionStatus}
                  onChange={(e) => setConditionStatus(e.target.value as typeof conditionStatus)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                >
                  <option value="EXCELLENT">EXCELLENT — All systems optimal</option>
                  <option value="GOOD">GOOD — Routine service verified</option>
                  <option value="ATTENTION_NEEDED">ATTENTION NEEDED — Preventive wear detected</option>
                  <option value="CRITICAL">CRITICAL — Immediate repair recommended</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-2">6-Point Checklist</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8F9FA] dark:bg-[#0F141B] border border-[#EEF1F4] dark:border-[#242E3B] rounded-md p-4">
                  {CHECKLIST_KEYS.map(({ key, label }) => (
                    <div key={key} className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#344054] dark:text-[#CBD5E1]">{label}</span>
                      <select
                        value={checklist[key]}
                        onChange={(e) =>
                          setChecklist((prev) => ({
                            ...prev,
                            [key]: e.target.value as 'PASS' | 'ATTENTION' | 'REPLACE',
                          }))
                        }
                        className="text-xs font-mono bg-white dark:bg-[#141A22] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded px-2 py-1"
                      >
                        <option value="PASS">PASS</option>
                        <option value="ATTENTION">ATTENTION</option>
                        <option value="REPLACE">REPLACE</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Detailed Findings &amp; Notes</label>
                <textarea
                  required
                  rows={4}
                  value={inspectionNotes}
                  onChange={(e) => setInspectionNotes(e.target.value)}
                  placeholder="Record brake pad thickness, tire tread mm, fluid quality, battery voltage, and technician recommendations..."
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-[#475467] dark:text-[#94A3B8] cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Save Inspection Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
