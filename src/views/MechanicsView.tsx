import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../api';
import type { Mechanic } from '../types';

export function MechanicsView() {
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [available, setAvailable] = useState(true);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ mechanics: Mechanic[] }>('/api/mechanics');
      setMechanics(res.mechanics);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load mechanics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/api/mechanics', {
        method: 'POST',
        body: { name, phone, specialization, available },
      });
      setShowModal(false);
      setName('');
      setPhone('');
      setSpecialization('');
      setAvailable(true);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add mechanic.');
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleAvailability(m: Mechanic) {
    try {
      await apiRequest(`/api/mechanics/${m.id}/availability`, {
        method: 'PATCH',
        body: { available: !m.available },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update availability.');
    }
  }

  async function handleDelete(id: number) {
    try {
      await apiRequest(`/api/mechanics/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete mechanic.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">Mechanic Roster &amp; Workload</h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-0.5">
            Track technician specializations, live bay availability, and active assigned jobs.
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
          Add Mechanic
        </button>
      </div>

      {error && (
        <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-4 py-3 text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-11 bg-[#F2F4F7] dark:bg-[#1E2733] rounded" />
            ))}
          </div>
        ) : mechanics.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#667085] dark:text-[#94A3B8]">No mechanics registered yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F9FA] dark:bg-[#0F141B] border-b border-[#EEF1F4] dark:border-[#242E3B] text-xs font-semibold text-[#667085] dark:text-[#94A3B8]">
                  <th className="px-5 py-3">Technician</th>
                  <th className="px-4 py-3">Specialization</th>
                  <th className="px-4 py-3">Availability</th>
                  <th className="px-4 py-3 text-right">Active Jobs</th>
                  <th className="px-4 py-3 text-right">Completed</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4] dark:divide-[#242E3B] text-sm">
                {mechanics.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#1A222C]">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[#11161C] dark:text-white">{m.name}</div>
                      <div className="text-xs font-mono text-[#667085] dark:text-[#94A3B8] tabular-nums">{m.phone}</div>
                    </td>
                    <td className="px-4 py-3.5 text-[#344054] dark:text-[#CBD5E1]">{m.specialization}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`text-xs font-semibold ${
                          m.available ? 'text-[#15803D] dark:text-[#4ADE80]' : 'text-[#667085] dark:text-[#94A3B8]'
                        }`}
                      >
                        {m.available ? 'Available for Dispatch' : 'Off Duty'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[#11161C] dark:text-white">
                      {m.activeJobs}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#475467] dark:text-[#94A3B8]">
                      {m.completedJobs}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => toggleAvailability(m)}
                          className="text-xs font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline cursor-pointer"
                        >
                          {m.available ? 'Set Off Duty' : 'Set Available'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(m.id)}
                          aria-label={`Remove ${m.name}`}
                          className="p-1 text-[#667085] dark:text-[#94A3B8] hover:text-[#B91C1C] dark:hover:text-[#F87171] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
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
          <div className="w-full max-w-md bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">Add Workshop Specialist</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-[#667085] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-6 space-y-4">
              {formError && (
                <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-3.5 py-2.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Arvind Shetty"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Phone Number</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98450 11223"
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Specialization</label>
                <input
                  type="text"
                  required
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder="e.g. Transmission & Clutch Systems"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-[#344054] dark:text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={available}
                  onChange={(e) => setAvailable(e.target.checked)}
                  className="rounded border-[#D0D5DD]"
                />
                Available for immediate bay assignment
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-[#475467] dark:text-[#94A3B8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Add Mechanic'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
