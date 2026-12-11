import { useEffect, useState } from 'react';
import { Plus, ArrowDownRight, ArrowUpRight, Search, X } from 'lucide-react';
import { apiRequest, formatDateTime, formatRupees } from '../api';
import type { PartUsage, ServiceBooking, SparePart } from '../types';

export function InventoryView() {
  const [parts, setParts] = useState<SparePart[]>([]);
  const [usages, setUsages] = useState<PartUsage[]>([]);
  const [bookings, setBookings] = useState<ServiceBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [partName, setPartName] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [category, setCategory] = useState('Fluids');
  const [quantity, setQuantity] = useState('10');
  const [priceRupees, setPriceRupees] = useState('1200');
  const [minimumStock, setMinimumStock] = useState('5');
  const [formError, setFormError] = useState('');

  const [stockModal, setStockModal] = useState<{ mode: 'restock' | 'deduct'; part: SparePart } | null>(null);
  const [stockQty, setStockQty] = useState('1');
  const [linkedBookingId, setLinkedBookingId] = useState('');
  const [stockNote, setStockNote] = useState('');
  const [stockError, setStockError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [pRes, bRes] = await Promise.all([
        apiRequest<{ parts: SparePart[]; usages: PartUsage[] }>('/api/parts'),
        apiRequest<{ bookings: ServiceBooking[] }>('/api/bookings'),
      ]);
      setParts(pRes.parts);
      setUsages(pRes.usages);
      setBookings(bRes.bookings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load spare parts inventory.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleAddPart(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/api/parts', {
        method: 'POST',
        body: {
          partName,
          partNumber,
          category,
          quantity: Number(quantity),
          priceRupees: Number(priceRupees),
          minimumStock: Number(minimumStock),
        },
      });
      setShowAdd(false);
      setPartName('');
      setPartNumber('');
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add spare part.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStockAction(e: React.FormEvent) {
    e.preventDefault();
    if (!stockModal) return;
    setStockError('');
    setSubmitting(true);
    try {
      if (stockModal.mode === 'restock') {
        await apiRequest(`/api/parts/${stockModal.part.id}/restock`, {
          method: 'POST',
          body: { quantity: Number(stockQty) },
        });
      } else {
        await apiRequest(`/api/parts/${stockModal.part.id}/deduct`, {
          method: 'POST',
          body: {
            quantity: Number(stockQty),
            bookingId: linkedBookingId ? Number(linkedBookingId) : null,
            note: stockNote,
          },
        });
      }
      setStockModal(null);
      setStockQty('1');
      setLinkedBookingId('');
      setStockNote('');
      await loadAll();
    } catch (err) {
      setStockError(err instanceof Error ? err.message : 'Stock update failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const lowStockCount = parts.filter((p) => p.isLowStock).length;
  const filtered = parts.filter((p) => {
    if (onlyLowStock && !p.isLowStock) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        p.partName.toLowerCase().includes(q) ||
        p.partNumber.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">Spare Parts Inventory</h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-0.5">
            Transactional stock receipts and job-linked usage deductions with zero-negative protection.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError('');
            setShowAdd(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Spare Part
        </button>
      </div>

      {error && (
        <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-4 py-3 text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-[#E9EDF2] dark:bg-[#141A22] border border-transparent dark:border-[#242E3B] rounded-md self-start">
          <button
            type="button"
            onClick={() => setOnlyLowStock(false)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
              !onlyLowStock
                ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
                : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
            }`}
          >
            All Parts ({parts.length})
          </button>
          <button
            type="button"
            onClick={() => setOnlyLowStock(true)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
              onlyLowStock
                ? 'bg-white dark:bg-[#1E2733] text-[#B45309] dark:text-[#FBBF24] shadow-xs'
                : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
            }`}
          >
            Low Stock Alerts ({lowStockCount})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#667085] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, part name, category..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#141A22] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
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
          <div className="p-10 text-center text-sm text-[#667085] dark:text-[#94A3B8]">No spare parts match your filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F9FA] dark:bg-[#0F141B] border-b border-[#EEF1F4] dark:border-[#242E3B] text-xs font-semibold text-[#667085] dark:text-[#94A3B8]">
                  <th className="px-5 py-3">Part Name &amp; SKU</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Unit Price</th>
                  <th className="px-4 py-3 text-right">On Hand</th>
                  <th className="px-4 py-3">Stock State</th>
                  <th className="px-5 py-3 text-right">Transactions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F4] dark:divide-[#242E3B] text-sm">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#1A222C]">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#11161C] dark:text-white">{p.partName}</div>
                      <div className="text-xs font-mono text-[#667085] dark:text-[#94A3B8]">{p.partNumber}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#475467] dark:text-[#94A3B8]">{p.category}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#11161C] dark:text-white">
                      {formatRupees(p.pricePaise)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[#11161C] dark:text-white">
                      {p.quantity}{' '}
                      <span className="text-xs font-normal text-[#667085] dark:text-[#94A3B8]">/ min {p.minimumStock}</span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold">
                      <span className={p.isLowStock ? 'text-[#B91C1C] dark:text-[#F87171]' : 'text-[#15803D] dark:text-[#4ADE80]'}>
                        {p.isLowStock ? 'Low Stock — Reorder' : 'Healthy Stock'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setStockError('');
                            setStockQty('5');
                            setStockModal({ mode: 'restock', part: p });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#15803D] dark:text-[#4ADE80] bg-[#F0FDF4] dark:bg-[#13291E] hover:bg-[#DCFCE7] dark:hover:bg-[#183827] rounded cursor-pointer"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          Receive
                        </button>
                        <button
                          type="button"
                          disabled={p.quantity === 0}
                          onClick={() => {
                            setStockError('');
                            setStockQty('1');
                            setLinkedBookingId(bookings[0] ? String(bookings[0].id) : '');
                            setStockModal({ mode: 'deduct', part: p });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-[#F2F4F7] dark:bg-[#1E2733] hover:bg-[#E4E7EC] dark:hover:bg-[#273242] rounded cursor-pointer disabled:opacity-40"
                        >
                          <ArrowDownRight className="w-3.5 h-3.5" />
                          Deduct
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

      <section className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B]">
          <h2 className="font-display text-base font-semibold text-[#11161C] dark:text-white">Recent Service-Part Consumption Ledger</h2>
          <p className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">Transactional deductions linked directly to vehicle service jobs</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8F9FA] dark:bg-[#0F141B] border-b border-[#EEF1F4] dark:border-[#242E3B] text-xs font-semibold text-[#667085] dark:text-[#94A3B8]">
                <th className="px-5 py-2.5">Part</th>
                <th className="px-4 py-2.5">Linked Vehicle</th>
                <th className="px-4 py-2.5 text-right">Qty Used</th>
                <th className="px-4 py-2.5 text-right">Line Value</th>
                <th className="px-5 py-2.5 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1F4] dark:divide-[#242E3B] text-xs">
              {usages.map((u) => (
                <tr key={u.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#1A222C]">
                  <td className="px-5 py-3">
                    <span className="font-medium text-[#11161C] dark:text-white">{u.part_name}</span>
                    <span className="font-mono text-[#667085] dark:text-[#94A3B8] ml-2">{u.part_number}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[#344054] dark:text-[#CBD5E1]">
                    {u.registration_number || 'General Workshop'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#11161C] dark:text-white">
                    -{u.quantity_used}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#11161C] dark:text-white">
                    {formatRupees(u.quantity_used * u.unit_price_paise)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-[#667085] dark:text-[#94A3B8]">
                    {formatDateTime(u.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">Add Spare Part SKU</h2>
              <button type="button" onClick={() => setShowAdd(false)} className="p-1.5 text-[#667085] dark:text-[#94A3B8] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddPart} className="p-6 space-y-4">
              {formError && (
                <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-3.5 py-2.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Part Name</label>
                <input
                  type="text"
                  required
                  value={partName}
                  onChange={(e) => setPartName(e.target.value)}
                  placeholder="e.g. Brembo Rear Brake Rotor"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Part Number / SKU</label>
                  <input
                    type="text"
                    required
                    value={partNumber}
                    onChange={(e) => setPartNumber(e.target.value)}
                    placeholder="H95-BRK-510"
                    className="w-full px-3 py-2 text-sm font-mono uppercase bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Category</label>
                  <input
                    type="text"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Opening Qty</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Unit Price (₹)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={priceRupees}
                    onChange={(e) => setPriceRupees(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Min Alert</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={minimumStock}
                    onChange={(e) => setMinimumStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm text-[#475467] dark:text-[#94A3B8] cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : 'Add Part'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {stockModal && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">
                  {stockModal.mode === 'restock' ? 'Receive Spare Stock' : 'Transactional Part Usage'}
                </h2>
                <p className="text-xs text-[#667085] dark:text-[#94A3B8]">
                  {stockModal.part.partName} · On hand: {stockModal.part.quantity}
                </p>
              </div>
              <button type="button" onClick={() => setStockModal(null)} className="p-1.5 text-[#667085] dark:text-[#94A3B8] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleStockAction} className="p-6 space-y-4">
              {stockError && (
                <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-3.5 py-2.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                  {stockError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">
                  {stockModal.mode === 'restock' ? 'Units Received' : 'Units Consumed'}
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={stockModal.mode === 'deduct' ? stockModal.part.quantity : undefined}
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                />
              </div>

              {stockModal.mode === 'deduct' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Link to Service Booking</label>
                    <select
                      value={linkedBookingId}
                      onChange={(e) => setLinkedBookingId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    >
                      <option value="">General Workshop Usage</option>
                      {bookings.map((b) => (
                        <option key={b.id} value={b.id}>
                          #{b.id} — {b.registrationNumber} ({b.status})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Usage Note</label>
                    <input
                      type="text"
                      value={stockNote}
                      onChange={(e) => setStockNote(e.target.value)}
                      placeholder="e.g. Replaced worn front brake pads"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md focus:outline-none focus:border-[#D9531E]"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setStockModal(null)} className="px-4 py-2 text-sm text-[#475467] dark:text-[#94A3B8] cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? 'Processing...'
                    : stockModal.mode === 'restock'
                      ? 'Confirm Receipt'
                      : 'Deduct Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
