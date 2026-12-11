import { useEffect, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest, formatRupees } from '../api';
import type { AuthUser, Vehicle } from '../types';

interface VehiclesViewProps {
  user: AuthUser;
}

function formatIndianPlate(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const match = cleaned.match(/^([A-Z]{2})(\d{2})([A-Z]{1,3})(\d{4})$/);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]}-${match[4]}`;
  }
  return raw.toUpperCase().replace(/\s+/g, '-');
}

export function VehiclesView({ user }: VehiclesViewProps) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'ALL' | 'CAR' | 'BIKE'>('ALL');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<'CAR' | 'BIKE'>('CAR');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('2024');
  const [ownerName, setOwnerName] = useState(user.role === 'CLIENT' ? user.name : '');
  const [ownerPhone, setOwnerPhone] = useState(user.role === 'CLIENT' ? user.phone : '');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function loadVehicles() {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ vehicles: Vehicle[] }>('/api/vehicles');
      setVehicles(res.vehicles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vehicles.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadVehicles();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    const formattedPlate = formatIndianPlate(registrationNumber);
    try {
      await apiRequest('/api/vehicles', {
        method: 'POST',
        body: {
          registrationNumber: formattedPlate,
          vehicleType,
          brand,
          model,
          year: Number(year),
          ownerName: user.role === 'CLIENT' ? user.name : ownerName,
          ownerPhone: user.role === 'CLIENT' ? user.phone : ownerPhone,
        },
      });
      setShowModal(false);
      setRegistrationNumber('');
      setBrand('');
      setModel('');
      if (user.role === 'ADMIN') {
        setOwnerName('');
        setOwnerPhone('');
      }
      await loadVehicles();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register vehicle.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(reg: string) {
    setError('');
    try {
      await apiRequest(`/api/vehicles/${encodeURIComponent(reg)}`, { method: 'DELETE' });
      await loadVehicles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete vehicle.');
    }
  }

  const filtered = vehicles.filter((v) => {
    if (filterType !== 'ALL' && v.vehicleType !== filterType) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        v.registrationNumber.toLowerCase().includes(q) ||
        v.brand.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        v.ownerName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">
            {user.role === 'ADMIN' ? 'Vehicle Fleet Registry' : 'My Registered Vehicles'}
          </h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-0.5">
            Car &amp; Motorcycle registry with standard vehicle number formatting (e.g. KA-06-SF-7865) and base service pricing.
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
          Register Vehicle
        </button>
      </div>

      {error && (
        <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-4 py-3 text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-[#E9EDF2] dark:bg-[#141A22] border border-transparent dark:border-[#242E3B] rounded-md self-start">
          {(['ALL', 'CAR', 'BIKE'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                filterType === t
                  ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
                  : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
              }`}
            >
              {t === 'ALL' ? `All (${vehicles.length})` : t === 'CAR' ? 'Cars' : 'Bikes'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#667085] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search KA-06-SF-7865, make, owner..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#141A22] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-11 bg-[#F2F4F7] dark:bg-[#1E2733] rounded" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[#11161C] dark:text-white">No vehicles found.</p>
            <p className="text-xs text-[#667085] dark:text-[#94A3B8]">Register a vehicle like KA-06-SF-7865 to begin scheduling services.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F9FA] dark:bg-[#0F141B] border-b border-[#EEF1F4] dark:border-[#242E3B] text-xs font-semibold text-[#667085] dark:text-[#94A3B8]">
                  <th className="px-5 py-3">Vehicle Number</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Make &amp; Model</th>
                  <th className="px-4 py-3">Owner Contact</th>
                  <th className="px-4 py-3 text-right">Base Service</th>
                  {user.role === 'ADMIN' && <th className="px-5 py-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4] dark:divide-[#242E3B] text-sm">
                {filtered.map((v) => (
                  <tr key={v.registrationNumber} className="hover:bg-[#F8F9FA] dark:hover:bg-[#1A222C]">
                    <td className="px-5 py-3.5 font-mono font-semibold text-[#11161C] dark:text-white tabular-nums">
                      {v.registrationNumber}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-mono font-semibold text-[#475467] dark:text-[#94A3B8]">
                      {v.vehicleType}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-medium text-[#11161C] dark:text-white">{v.brand} {v.model}</span>
                      <span className="text-xs font-mono text-[#667085] dark:text-[#94A3B8] ml-2 tabular-nums">{v.year}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-[#11161C] dark:text-[#F1F5F9]">{v.ownerName}</div>
                      <div className="text-xs font-mono text-[#667085] dark:text-[#94A3B8] tabular-nums">{v.ownerPhone}</div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#11161C] dark:text-white">
                      {formatRupees(v.baseServiceCostPaise)}
                    </td>
                    {user.role === 'ADMIN' && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(v.registrationNumber)}
                          aria-label={`Remove ${v.registrationNumber}`}
                          className="p-1.5 text-[#667085] dark:text-[#94A3B8] hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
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
              <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">Register Vehicle</h2>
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">
                    Vehicle Number
                  </label>
                  <input
                    type="text"
                    required
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                    onBlur={() => {
                      if (registrationNumber.trim()) {
                        setRegistrationNumber(formatIndianPlate(registrationNumber));
                      }
                    }}
                    placeholder="KA-06-SF-7865"
                    className="w-full px-3 py-2 text-sm font-mono uppercase bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  />
                  <p className="text-[11px] text-[#667085] dark:text-[#8492A6] mt-1">
                    Format: <span className="font-mono">KA-06-SF-7865</span>
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Vehicle Class</label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as 'CAR' | 'BIKE')}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  >
                    <option value="CAR">Car (Base ₹2,500)</option>
                    <option value="BIKE">Bike / Motorcycle (Base ₹1,000)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Brand</label>
                  <input
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Honda"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Model</label>
                  <input
                    type="text"
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="e.g. City VX"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Year</label>
                  <input
                    type="number"
                    required
                    min={1985}
                    max={2027}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  />
                </div>
              </div>

              {user.role === 'ADMIN' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Owner Full Name</label>
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Customer name"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Owner Phone</label>
                    <input
                      type="tel"
                      required
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                      placeholder="+91 98450 00000"
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    />
                  </div>
                </div>
              )}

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
                  {submitting ? 'Saving...' : 'Save Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
