import { useEffect, useState } from 'react';
import { CheckCheck, Star } from 'lucide-react';
import { apiRequest, formatDateTime, formatShortDate } from '../api';
import type { AuthUser, FeedbackItem, NotificationItem, ServiceBooking } from '../types';

interface EngagementViewProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onNotificationsChanged: () => void;
}

export function EngagementView({ user, onUserUpdated, onNotificationsChanged }: EngagementViewProps) {
  const [subTab, setSubTab] = useState<'notifications' | 'feedback'>('notifications');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackItem[]>([]);
  const [completedBookings, setCompletedBookings] = useState<ServiceBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [bookingId, setBookingId] = useState('');
  const [rating, setRating] = useState(5);
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [nRes, fRes, bRes] = await Promise.all([
        apiRequest<{ notifications: NotificationItem[] }>('/api/notifications'),
        apiRequest<{ feedback: FeedbackItem[] }>('/api/feedback'),
        apiRequest<{ bookings: ServiceBooking[] }>('/api/bookings'),
      ]);
      setNotifications(nRes.notifications);
      setFeedbackList(fRes.feedback);
      const reviewedIds = new Set(fRes.feedback.map((f) => f.bookingId));
      const eligible = bRes.bookings.filter((b) => b.status === 'COMPLETED' && !reviewedIds.has(b.id));
      setCompletedBookings(eligible);
      if (eligible.length > 0 && !bookingId) {
        setBookingId(String(eligible[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications and reviews.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function markRead(id: number) {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      await loadAll();
      onNotificationsChanged();
    } catch {
      // ignore
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      await loadAll();
      onNotificationsChanged();
    } catch {
      // ignore
    }
  }

  async function togglePreference(field: 'notifyEmail' | 'notifyInApp') {
    const next = {
      notifyEmail: field === 'notifyEmail' ? !user.notifyEmail : user.notifyEmail,
      notifyInApp: field === 'notifyInApp' ? !user.notifyInApp : user.notifyInApp,
    };
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/preferences', {
        method: 'PATCH',
        body: next,
      });
      onUserUpdated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save notification preferences.');
    }
  }

  async function handleSubmitFeedback(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setFeedbackMsg('');
    setSubmitting(true);
    try {
      await apiRequest('/api/feedback', {
        method: 'POST',
        body: {
          bookingId: Number(bookingId),
          rating,
          comments,
        },
      });
      setComments('');
      setBookingId('');
      setFeedbackMsg('Thank you — your verified review has been recorded.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#11161C] dark:text-[#F1F5F9]">Notifications &amp; Verified Feedback</h1>
          <p className="text-sm text-[#475467] dark:text-[#94A3B8] mt-0.5">
            In-app &amp; email delivery logs, user notification preferences, and ownership-verified 1–5 service reviews.
          </p>
        </div>

        {subTab === 'notifications' && notifications.some((n) => !n.readStatus) && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#11161C] dark:text-[#F1F5F9] bg-white dark:bg-[#141A22] border border-[#D0D5DD] dark:border-[#2E3A4A] hover:bg-[#F8F9FA] dark:hover:bg-[#1E2733] rounded-md cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark All Read
          </button>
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
          onClick={() => setSubTab('notifications')}
          className={`px-4 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
            subTab === 'notifications'
              ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
              : 'text-[#475467] dark:text-[#94A3B8]'
          }`}
        >
          Notifications ({notifications.filter((n) => !n.readStatus).length} unread)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('feedback')}
          className={`px-4 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
            subTab === 'feedback'
              ? 'bg-white dark:bg-[#1E2733] text-[#11161C] dark:text-white shadow-xs'
              : 'text-[#475467] dark:text-[#94A3B8]'
          }`}
        >
          Customer Reviews ({feedbackList.length})
        </button>
      </div>

      {subTab === 'notifications' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg divide-y divide-[#EEF1F4] dark:divide-[#242E3B]">
            {loading ? (
              <div className="p-6 space-y-3 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 bg-[#F2F4F7] dark:bg-[#1E2733] rounded" />
                ))}
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#667085] dark:text-[#94A3B8]">No notifications yet.</div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-5 flex items-start justify-between gap-4 ${
                    n.readStatus ? 'bg-white dark:bg-[#141A22]' : 'bg-[#FFF9F6] dark:bg-[#1F1713]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#667085] dark:text-[#94A3B8] font-mono tabular-nums">
                      <span className="font-semibold text-[#11161C] dark:text-white">{n.channel}</span>
                      <span aria-hidden="true">·</span>
                      <span>To: {n.recipient}</span>
                      <span aria-hidden="true">·</span>
                      <span>{n.deliveryStatus}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(n.createdAt)}</span>
                    </div>
                    <div className="text-sm font-semibold text-[#11161C] dark:text-white">{n.title}</div>
                    <p className="text-sm text-[#475467] dark:text-[#CBD5E1] leading-relaxed">{n.message}</p>
                  </div>
                  {!n.readStatus && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      className="text-xs font-semibold text-[#C2410C] dark:text-[#FB923C] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <aside className="lg:col-span-4 bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-6 h-fit space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#11161C] dark:text-white">Delivery Preferences</h2>
              <p className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">
                Control how HORNET95 sends booking, inspection, and maintenance alerts.
              </p>
            </div>
            <div className="space-y-3 pt-2 border-t border-[#EEF1F4] dark:border-[#242E3B]">
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-[#11161C] dark:text-white">In-App Alerts</div>
                  <div className="text-xs text-[#667085] dark:text-[#94A3B8]">Live booking &amp; inspection notifications</div>
                </div>
                <input
                  type="checkbox"
                  checked={user.notifyInApp}
                  onChange={() => togglePreference('notifyInApp')}
                  className="mt-1"
                />
              </label>
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-[#11161C] dark:text-white">Email Notifications</div>
                  <div className="text-xs text-[#667085] dark:text-[#94A3B8]">Invoice receipts &amp; service reminders</div>
                </div>
                <input
                  type="checkbox"
                  checked={user.notifyEmail}
                  onChange={() => togglePreference('notifyEmail')}
                  className="mt-1"
                />
              </label>
            </div>
          </aside>
        </div>
      )}

      {subTab === 'feedback' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-6 h-fit space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#11161C] dark:text-white">Submit Verified Review</h2>
              <p className="text-xs text-[#667085] dark:text-[#94A3B8] mt-0.5">
                Only completed service bookings you own are eligible for rating.
              </p>
            </div>

            {feedbackMsg && (
              <div className="bg-[#F0FDF4] dark:bg-[#13291E] border border-[#BBF7D0] dark:border-[#166534] rounded-md px-3.5 py-2.5 text-xs text-[#15803D] dark:text-[#4ADE80]">
                {feedbackMsg}
              </div>
            )}

            {completedBookings.length === 0 ? (
              <p className="text-sm text-[#667085] dark:text-[#94A3B8] pt-2">
                No unreviewed completed services available right now. Once a service booking reaches COMPLETED status, you can rate it here.
              </p>
            ) : (
              <form onSubmit={handleSubmitFeedback} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Completed Service</label>
                  <select
                    required
                    value={bookingId}
                    onChange={(e) => setBookingId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                  >
                    {completedBookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.registrationNumber} — {b.serviceLabel} ({formatShortDate(b.appointmentDate)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Rating (1–5)</label>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        className={`px-3 py-1.5 text-xs font-mono font-semibold border rounded cursor-pointer ${
                          rating === n
                            ? 'bg-[#D9531E] text-white border-[#D9531E]'
                            : 'bg-white dark:bg-[#0F141B] text-[#344054] dark:text-[#CBD5E1] border-[#D0D5DD] dark:border-[#2E3A4A]'
                        }`}
                      >
                        {n} ★
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#344054] dark:text-[#CBD5E1] mb-1.5">Comments</label>
                  <textarea
                    required
                    minLength={6}
                    rows={3}
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Share your experience with service quality, turnaround time, and transparency..."
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F141B] text-[#11161C] dark:text-[#F1F5F9] border border-[#D0D5DD] dark:border-[#2E3A4A] rounded-md"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 text-sm font-semibold text-white bg-[#D9531E] hover:bg-[#C04616] rounded-md cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Post Verified Review'}
                </button>
              </form>
            )}
          </section>

          <section className="lg:col-span-7 space-y-4">
            {feedbackList.map((f) => (
              <article key={f.id} className="bg-white dark:bg-[#141A22] border border-[#E2E6EA] dark:border-[#242E3B] rounded-lg p-5 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#667085] dark:text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#11161C] dark:text-white tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-[#D9531E] text-[#D9531E]" />
                    {f.rating}.0 / 5
                  </span>
                  <span className="font-mono tabular-nums">{formatShortDate(f.createdAt)}</span>
                </div>
                <p className="text-sm text-[#344054] dark:text-[#CBD5E1] leading-relaxed">“{f.comments}”</p>
                <div className="text-xs text-[#667085] dark:text-[#94A3B8] pt-2 border-t border-[#EEF1F4] dark:border-[#242E3B] flex items-center justify-between">
                  <span className="font-semibold text-[#11161C] dark:text-white">{f.customerName}</span>
                  <span className="font-mono">
                    {f.registrationNumber} · {f.vehicleDisplay}
                  </span>
                </div>
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
