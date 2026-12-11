import { useEffect, useState } from 'react';
import { Plus, Printer, CheckCircle2, Send, X } from 'lucide-react';
import { apiRequest, formatDateTime, formatRupees, formatShortDate } from '../api';
import type { AuthUser, Invoice, MaintenanceReminder, Mechanic, ServiceBooking, ServiceRecord, Vehicle } from '../types';

interface BillingViewProps {
  user: AuthUser;
}

export function BillingView({ user }: BillingViewProps) {
  const [subTab, setSubTab] = useState<'invoices' | 'records' | 'reminders'>('invoices');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [reminders, setReminders] = useState<MaintenanceReminder[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [bookings, setBookings] = useState<ServiceBooking[]>([]);
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [payModal, setPayModal] = useState<Invoice | null>(null);
  const [payMethod, setPayMethod] = useState<'UPI' | 'CARD' | 'CASH' | 'BANK_TRANSFER'>('UPI');

  const [showRecordModal, setShowRecordModal] = useState(false);
  const [recReg, setRecReg] = useState('');
  const [recBookingId, setRecBookingId] = useState('');
  const [recMechId, setRecMechId] = useState('');
  const [recWork, setRecWork] = useState('');
  const [recLabor, setRecLabor] = useState('2500');
  const [recParts, setRecParts] = useState('');

  const [showReminderModal, setShowReminderModal] = useState(false);
  const [remReg, setRemReg] = useState('');
  const [remService, setRemService] = useState('GENERAL_SERVICE');
  const [remDate, setRemDate] = useState('2027-03-01');
  const [remMileage, setRemMileage] = useState('45000');
  const [remNotes, setRemNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [invRes, recRes, remRes, vRes, bRes, mRes] = await Promise.all([
        apiRequest<{ invoices: Invoice[] }>('/api/invoices'),
        apiRequest<{ records: ServiceRecord[] }>('/api/service-records'),
        apiRequest<{ reminders: MaintenanceReminder[] }>('/api/reminders'),
        apiRequest<{ vehicles: Vehicle[] }>('/api/vehicles'),
        apiRequest<{ bookings: ServiceBooking[] }>('/api/bookings'),
        apiRequest<{ mechanics: Mechanic[] }>('/api/mechanics'),
      ]);
      setInvoices(invRes.invoices);
      setRecords(recRes.records);
      setReminders(remRes.reminders);
      setVehicles(vRes.vehicles);
      setBookings(bRes.bookings);
      setMechanics(mRes.mechanics);
      if (vRes.vehicles.length > 0) {
        if (!recReg) setRecReg(vRes.vehicles[0].registrationNumber);
        if (!remReg) setRemReg(vRes.vehicles[0].registrationNumber);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load billing and service records.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleGenerateInvoice(recordId: number) {
    setError('');
    try {
      await apiRequest('/api/invoices', { method: 'POST', body: { serviceRecordId: recordId } });
      await loadAll();
      setSubTab('invoices');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate invoice.');
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payModal) return;
    setSubmitting(true);
    setError('');
    try {
      await apiRequest(`/api/invoices/${payModal.id}/pay`, {
        method: 'POST',
        body: { paymentMethod: payMethod },
      });
      setPayModal(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment recording failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateRecord(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/api/service-records', {
        method: 'POST',
        body: {
          registrationNumber: recReg,
          bookingId: recBookingId ? Number(recBookingId) : null,
          mechanicId: recMechId ? Number(recMechId) : null,
          workPerformed: recWork,
          laborRupees: Number(recLabor),
          partsRupees: recParts.trim() !== '' ? Number(recParts) : undefined,
        },
      });
      setShowRecordModal(false);
      setRecWork('');
      setRecParts('');
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to log service record.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateReminder(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await apiRequest('/api/reminders', {
        method: 'POST',
        body: {
          registrationNumber: remReg,
          serviceType: remService,
          dueDate: remDate,
          dueMileage: Number(remMileage),
          notes: remNotes,
        },
      });
      setShowReminderModal(false);
      setRemNotes('');
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to schedule reminder.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendReminder(id: number) {
    try {
      await apiRequest(`/api/reminders/${id}/send`, { method: 'PATCH' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reminder.');
    }
  }

  async function handleCompleteReminder(id: number) {
    try {
      await apiRequest(`/api/reminders/${id}/complete`, { method: 'PATCH' });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update reminder.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">
            Service Records, Invoices &amp; Reminders
          </h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-0.5">
            Exact paise-precision GST invoicing, completed work logs, and scheduled maintenance reminders.
          </p>
        </div>

        {user.role === 'ADMIN' && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setShowReminderModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-white dark:bg-[#141A22] border border-[#D0D5DD] dark:border-[#2E3A4A] hover:bg-[#F8F9FA] dark:hover:bg-[#1E2733] rounded-md whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Schedule Reminder
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setShowRecordModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Log Service Work
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-4 py-3 text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="inline-flex items-center p-1 bg-[#E9EDF2] dark:bg-[#141A22] border border-transparent dark:border-[#242E3B] rounded-md">
        <button
          type="button"
          onClick={() => setSubTab('invoices')}
          className={`px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'invoices'
              ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
              : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
          }`}
        >
          Invoices ({invoices.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('records')}
          className={`px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'records'
              ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
              : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
          }`}
        >
          Service Records ({records.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('reminders')}
          className={`px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'reminders'
              ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
              : 'text-[#475467] dark:text-[#94A3B8] hover:text-[#11161C] dark:hover:text-white'
          }`}
        >
          Maintenance Reminders ({reminders.length})
        </button>
      </div>

      {subTab === 'invoices' && (
        <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-11 bg-[#F2F4F7] dark:bg-[#1E2733] rounded" />
              ))}
            </div>
          ) : invoices.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#667085] dark:text-[#94A3B8]">No invoices issued yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8F9FA] dark:bg-[#0F141B] border-b border-[#EEF1F4] dark:border-[#242E3B] text-xs font-semibold text-[#667085] dark:text-[#94A3B8]">
                    <th className="px-5 py-3">Invoice &amp; Vehicle</th>
                    <th className="px-4 py-3 text-right">Labor</th>
                    <th className="px-4 py-3 text-right">Parts</th>
                    <th className="px-4 py-3 text-right">GST (18%)</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F4] dark:divide-[#242E3B] text-sm">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#1A222C]">
                      <td className="px-5 py-3.5">
                        <div className="font-mono font-semibold text-[#11161C] dark:text-white tabular-nums">
                          {inv.invoiceNumber}
                        </div>
                        <div className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">
                          {inv.registrationNumber} · {inv.customerName} · {formatShortDate(inv.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#475467] dark:text-[#CBD5E1]">
                        {formatRupees(inv.laborPaise)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#475467] dark:text-[#CBD5E1]">
                        {formatRupees(inv.partsPaise)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#667085] dark:text-[#94A3B8]">
                        {formatRupees(inv.taxPaise)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[#11161C] dark:text-white">
                        {formatRupees(inv.totalPaise)}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold">
                        <span className={inv.paymentStatus === 'PAID' ? 'text-[#15803D] dark:text-[#4ADE80]' : 'text-[#B45309] dark:text-[#FBBF24]'}>
                          {inv.paymentStatus === 'PAID' ? `PAID · ${inv.paymentMethod}` : 'UNPAID'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-[#F2F4F7] dark:bg-[#1E2733] hover:bg-[#E4E7EC] dark:hover:bg-[#273242] rounded cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Receipt
                          </button>
                          {user.role === 'ADMIN' && inv.paymentStatus === 'UNPAID' && (
                            <button
                              type="button"
                              onClick={() => setPayModal(inv)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded cursor-pointer"
                            >
                              Mark Paid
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
      )}

      {subTab === 'records' && (
        <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg overflow-hidden">
          {records.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#667085] dark:text-[#94A3B8]">No service records logged yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8F9FA] dark:bg-[#0F141B] border-b border-[#EEF1F4] dark:border-[#242E3B] text-xs font-semibold text-[#667085] dark:text-[#94A3B8]">
                    <th className="px-5 py-3">Vehicle &amp; Mechanic</th>
                    <th className="px-4 py-3">Work Performed</th>
                    <th className="px-4 py-3 text-right">Labor</th>
                    <th className="px-4 py-3 text-right">Parts</th>
                    <th className="px-5 py-3 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F4] dark:divide-[#242E3B] text-sm">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#1A222C]">
                      <td className="px-5 py-3.5 align-top">
                        <div className="font-mono font-semibold text-[#11161C] dark:text-white">{r.registrationNumber}</div>
                        <div className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">
                          {r.vehicleDisplay} · {r.mechanicName}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-[#344054] dark:text-[#CBD5E1] max-w-md leading-relaxed">
                        {r.workPerformed}
                        <div className="text-[11px] font-mono text-[#667085] dark:text-[#94A3B8] mt-1">{formatDateTime(r.completedAt)}</div>
                      </td>
                      <td className="px-4 py-3.5 align-top text-right font-mono tabular-nums text-[#11161C] dark:text-white">
                        {formatRupees(r.laborPaise)}
                      </td>
                      <td className="px-4 py-3.5 align-top text-right font-mono tabular-nums text-[#475467] dark:text-[#94A3B8]">
                        {formatRupees(r.partsPaise)}
                      </td>
                      <td className="px-5 py-3.5 align-top text-right whitespace-nowrap">
                        {r.invoiceId ? (
                          <span className="text-xs font-semibold text-[#15803D] dark:text-[#4ADE80]">Invoice Issued</span>
                        ) : user.role === 'ADMIN' ? (
                          <button
                            type="button"
                            onClick={() => handleGenerateInvoice(r.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#11161C] dark:bg-[#D9531E] hover:bg-[#232C36] dark:hover:bg-[#C04616] rounded cursor-pointer"
                          >
                            Generate GST Invoice
                          </button>
                        ) : (
                          <span className="text-xs text-[#667085] dark:text-[#94A3B8]">Pending</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'reminders' && (
        <div className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg overflow-hidden">
          {reminders.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#667085] dark:text-[#94A3B8]">No maintenance reminders scheduled.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8F9FA] dark:bg-[#0F141B] border-b border-[#EEF1F4] dark:border-[#242E3B] text-xs font-semibold text-[#667085] dark:text-[#94A3B8]">
                    <th className="px-5 py-3">Vehicle &amp; Owner</th>
                    <th className="px-4 py-3">Recommended Service</th>
                    <th className="px-4 py-3">Due Target</th>
                    <th className="px-4 py-3">Status</th>
                    {user.role === 'ADMIN' && <th className="px-5 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F4] dark:divide-[#242E3B] text-sm">
                  {reminders.map((rem) => (
                    <tr key={rem.id} className="hover:bg-[#F8F9FA] dark:hover:bg-[#1A222C]">
                      <td className="px-5 py-3.5">
                        <div className="font-mono font-semibold text-[#11161C] dark:text-white">{rem.registrationNumber}</div>
                        <div className="text-xs text-[#667085] dark:text-[#94A3B8]">
                          {rem.vehicleDisplay} · {rem.ownerName}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-[#11161C] dark:text-white">{rem.serviceLabel}</div>
                        {rem.notes && <div className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">{rem.notes}</div>}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[#344054] dark:text-[#CBD5E1]">
                        <div>{formatShortDate(rem.dueDate)}</div>
                        {rem.dueMileage > 0 && (
                          <div className="text-[#667085] dark:text-[#94A3B8]">{rem.dueMileage.toLocaleString('en-IN')} km</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold">
                        <span
                          className={
                            rem.status === 'COMPLETED'
                              ? 'text-[#15803D] dark:text-[#4ADE80]'
                              : rem.status === 'SENT'
                                ? 'text-[#C2410C] dark:text-[#FB923C]'
                                : 'text-[#475467] dark:text-[#94A3B8]'
                          }
                        >
                          {rem.status}
                        </span>
                      </td>
                      {user.role === 'ADMIN' && (
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {rem.status !== 'COMPLETED' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSendReminder(rem.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-[#F2F4F7] dark:bg-[#1E2733] hover:bg-[#E4E7EC] dark:hover:bg-[#273242] rounded cursor-pointer"
                                >
                                  <Send className="w-3 h-3" />
                                  Notify Owner
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCompleteReminder(rem.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#15803D] dark:text-[#4ADE80] hover:underline cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Complete
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between no-print">
              <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">Tax Invoice Receipt</h2>
              <button type="button" onClick={() => setSelectedInvoice(null)} className="p-1.5 text-[#667085] dark:text-[#94A3B8] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between border-b border-[#EEF1F4] dark:border-[#242E3B] pb-4">
                <div>
                  <div className="font-display text-xl font-bold text-[#11161C] dark:text-white">HORNET95</div>
                  <div className="text-xs text-[#667085] dark:text-[#94A3B8]">Precision Car &amp; Motorcycle Service Center</div>
                </div>
                <div className="text-right font-mono text-xs tabular-nums">
                  <div className="font-semibold text-[#11161C] dark:text-white">{selectedInvoice.invoiceNumber}</div>
                  <div className="text-[#667085] dark:text-[#94A3B8]">{formatShortDate(selectedInvoice.createdAt)}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="text-[#667085] dark:text-[#94A3B8]">Billed To</div>
                  <div className="font-semibold text-[#11161C] dark:text-white mt-0.5">{selectedInvoice.customerName}</div>
                </div>
                <div className="text-right">
                  <div className="text-[#667085] dark:text-[#94A3B8]">Vehicle</div>
                  <div className="font-mono font-semibold text-[#11161C] dark:text-white mt-0.5">
                    {selectedInvoice.registrationNumber}
                  </div>
                  <div className="text-[#667085] dark:text-[#94A3B8]">{selectedInvoice.vehicleDisplay}</div>
                </div>
              </div>

              <div className="text-xs text-[#344054] dark:text-[#CBD5E1] bg-[#F8F9FA] dark:bg-[#0F141B] border border-[#EEF1F4] dark:border-[#242E3B] rounded p-3">
                <span className="font-semibold text-[#11161C] dark:text-white">Work Summary: </span>
                {selectedInvoice.workPerformed}
              </div>

              <div className="space-y-2 text-sm border-t border-[#EEF1F4] dark:border-[#242E3B] pt-4">
                <div className="flex justify-between">
                  <span className="text-[#475467] dark:text-[#94A3B8]">Workshop Labor</span>
                  <span className="font-mono tabular-nums dark:text-[#F1F5F9]">{formatRupees(selectedInvoice.laborPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475467] dark:text-[#94A3B8]">Spare Parts &amp; Consumables</span>
                  <span className="font-mono tabular-nums dark:text-[#F1F5F9]">{formatRupees(selectedInvoice.partsPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475467] dark:text-[#94A3B8]">GST (18%)</span>
                  <span className="font-mono tabular-nums dark:text-[#F1F5F9]">{formatRupees(selectedInvoice.taxPaise)}</span>
                </div>
                <div className="flex justify-between pt-3 border-t border-[#E2E6EA] dark:border-[#242E3B] font-semibold text-base">
                  <span className="dark:text-white">Grand Total</span>
                  <span className="font-mono tabular-nums text-[#11161C] dark:text-white">{formatRupees(selectedInvoice.totalPaise)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#EEF1F4] dark:border-[#242E3B] text-xs">
                <span className={selectedInvoice.paymentStatus === 'PAID' ? 'font-semibold text-[#15803D] dark:text-[#4ADE80]' : 'font-semibold text-[#B45309] dark:text-[#FBBF24]'}>
                  Status: {selectedInvoice.paymentStatus}
                  {selectedInvoice.paymentMethod ? ` (${selectedInvoice.paymentMethod})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#11161C] dark:bg-[#D9531E] hover:bg-[#232C36] dark:hover:bg-[#C04616] rounded-md cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Receipt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {payModal && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">Record Invoice Payment</h2>
              <button type="button" onClick={() => setPayModal(null)} className="p-1 text-[#667085] dark:text-[#94A3B8] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="p-6 space-y-4">
              <div className="text-sm text-[#344054] dark:text-[#CBD5E1]">
                Confirm payment of <span className="font-mono font-semibold text-[#11161C] dark:text-white">{formatRupees(payModal.totalPaise)}</span> for{' '}
                <span className="font-mono">{payModal.invoiceNumber}</span>.
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Payment Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                >
                  <option value="UPI">UPI</option>
                  <option value="CARD">Credit / Debit Card</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer (NEFT/IMPS)</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setPayModal(null)} className="px-4 py-2 text-sm text-[#475467] dark:text-[#94A3B8] cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-md cursor-pointer"
                >
                  {submitting ? 'Recording...' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showRecordModal && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">Log Completed Service Work</h2>
              <button type="button" onClick={() => setShowRecordModal(false)} className="p-1 text-[#667085] dark:text-[#94A3B8] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateRecord} className="p-6 space-y-4">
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
                    value={recReg}
                    onChange={(e) => setRecReg(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                  >
                    {vehicles.map((v) => (
                      <option key={v.registrationNumber} value={v.registrationNumber}>
                        {v.registrationNumber} — {v.brand} {v.model}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Linked Booking</label>
                  <select
                    value={recBookingId}
                    onChange={(e) => setRecBookingId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                  >
                    <option value="">Standalone Record</option>
                    {bookings
                      .filter((b) => b.registrationNumber === recReg)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          #{b.id} — {b.trackingToken}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Lead Mechanic</label>
                  <select
                    value={recMechId}
                    onChange={(e) => setRecMechId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                  >
                    <option value="">Unassigned</option>
                    {mechanics.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Labor Charge (₹)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={recLabor}
                    onChange={(e) => setRecLabor(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Parts Override (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={recParts}
                    onChange={(e) => setRecParts(e.target.value)}
                    placeholder="Auto from usage"
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Work Performed Summary</label>
                <textarea
                  required
                  rows={3}
                  value={recWork}
                  onChange={(e) => setRecWork(e.target.value)}
                  placeholder="Describe repairs completed, fluids replaced, and test-drive verification..."
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowRecordModal(false)} className="px-4 py-2 text-sm text-[#475467] dark:text-[#94A3B8] cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Service Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showReminderModal && (
        <div className="fixed inset-0 z-50 bg-[#0B0F14]/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#11161C] dark:text-white">Schedule Maintenance Reminder</h2>
              <button type="button" onClick={() => setShowReminderModal(false)} className="p-1 text-[#667085] dark:text-[#94A3B8] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateReminder} className="p-6 space-y-4">
              {formError && (
                <div className="bg-[#FEF2F2] dark:bg-[#2C1417] border border-[#FECACA] dark:border-[#7F1D1D] rounded-md px-3.5 py-2.5 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Vehicle</label>
                <select
                  required
                  value={remReg}
                  onChange={(e) => setRemReg(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                >
                  {vehicles.map((v) => (
                    <option key={v.registrationNumber} value={v.registrationNumber}>
                      {v.registrationNumber} — {v.brand} {v.model}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Service Type</label>
                <select
                  value={remService}
                  onChange={(e) => setRemService(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                >
                  <option value="GENERAL_SERVICE">General Periodic Service</option>
                  <option value="OIL_FILTER_CHANGE">Synthetic Oil &amp; Filter Change</option>
                  <option value="BRAKE_SUSPENSION">Brake &amp; Suspension Check</option>
                  <option value="ENGINE_DIAGNOSTICS">Engine &amp; ECU Diagnostics</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Due Date</label>
                  <input
                    type="date"
                    required
                    value={remDate}
                    onChange={(e) => setRemDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Target Odometer (km)</label>
                  <input
                    type="number"
                    min={0}
                    value={remMileage}
                    onChange={(e) => setRemMileage(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Reminder Notes</label>
                <input
                  type="text"
                  value={remNotes}
                  onChange={(e) => setRemNotes(e.target.value)}
                  placeholder="e.g. Coolant flush & spark plug inspection"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowReminderModal(false)} className="px-4 py-2 text-sm text-[#475467] dark:text-[#94A3B8] cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md cursor-pointer"
                >
                  {submitting ? 'Scheduling...' : 'Save Reminder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
