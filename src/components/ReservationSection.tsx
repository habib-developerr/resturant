import { useState } from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { ApiResponseError, fetchJsonSafe } from '../lib/api.ts';
import type { ReservationDTO } from '../types.ts';

type ReservationSectionProps = {
  maxGuestsPerSlot: number;
};

export function ReservationSection({ maxGuestsPerSlot }: ReservationSectionProps) {
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [reservationDate, setReservationDate] = useState(tomorrow);
  const [reservationTime, setReservationTime] = useState('19:00');
  const [guestCount, setGuestCount] = useState(2);
  const [specialRequests, setSpecialRequests] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    reservation: ReservationDTO;
    whatsappUrl: string | null;
    whatsappMessage: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const data = await fetchJsonSafe<{
        reservation: ReservationDTO;
        whatsappUrl: string | null;
        whatsappMessage: string;
      }>(
        '/api/reservations',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName,
            customerPhone,
            customerEmail,
            reservationDate,
            reservationTime,
            guestCount: Number(guestCount),
            specialRequests,
          }),
        },
        'Could not submit reservation request.'
      );
      setResult(data);
    } catch (err) {
      if (err instanceof ApiResponseError) {
        setErrorMsg(
          err.isBackendUnavailable
            ? 'Online reservations require the backend server to be connected. Please contact us directly by phone or WhatsApp.'
            : err.message
        );
      } else {
        setErrorMsg('Network error submitting reservation request.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="reserve" className="cv-auto py-14 lg:py-20 border-t border-[#E2DBD0] bg-[#EDE6DA]">
      <div className="max-w-6xl mx-auto px-5 sm:px-6 grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-5 space-y-4">
          <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[#D96B38]">
            — Reservations
          </p>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-normal text-[#20201D] leading-[1.08] text-balance">
            Request your table
          </h2>
          <p className="text-sm text-[#4A4740] leading-relaxed max-w-md">
            Send your preferred date, time, and guest count to our host stand. Every request is reviewed and confirmed by our staff.
          </p>
          <div className="pt-4 border-t border-[#DDD5C8] space-y-1 text-xs text-[#6E6A61]">
            <p>Up to {Math.min(maxGuestsPerSlot, 20)} guests per online request.</p>
            <p>Note private dining or larger parties in special requests.</p>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E2DBD0] rounded-lg p-5 sm:p-8 shadow-xs">
          {result ? (
            <div className="space-y-5 animate-fade-in">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#D96B38] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-lg font-semibold text-[#20201D]">
                    Reservation request recorded
                  </h3>
                  <p className="text-sm text-[#4A4740] mt-1 leading-relaxed">
                    Request ID:{' '}
                    <span className="font-mono-tabular font-semibold">
                      {result.reservation.reservationCode}
                    </span>{' '}
                    for {result.reservation.guestCount} guest(s) on{' '}
                    {result.reservation.reservationDate} at {result.reservation.reservationTime}.
                    Pending restaurant confirmation.
                  </p>
                </div>
              </div>

              {result.whatsappUrl ? (
                <a
                  href={result.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 h-11 px-6 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] text-white text-sm font-medium rounded-md transition-[background-color,transform]"
                >
                  <span>Send Reservation via WhatsApp</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <p className="text-xs text-[#4A4740] bg-[#EDE6DA] border border-[#DDD5C8] p-3.5 rounded-md leading-relaxed">
                  Your request has been saved. Our staff will contact you directly to confirm your table.
                </p>
              )}

              <div>
                <pre className="p-3.5 bg-white border border-[#E2DBD0] rounded-md text-xs text-[#4A4740] whitespace-pre-wrap font-mono">
                  {result.whatsappMessage}
                </pre>
              </div>

              <button
                type="button"
                onClick={() => setResult(null)}
                className="text-sm font-medium text-[#D96B38] hover:underline"
              >
                Submit another request
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-md">
                  {errorMsg}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="res-name" className="block text-xs font-medium text-[#4A4740] mb-1">
                    Full Name *
                  </label>
                  <input
                    id="res-name"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full h-11 px-3.5 text-sm bg-white border border-[#E2DBD0] rounded-md hover:border-[#C2BDB3] focus:outline-none focus:border-[#D96B38] transition-colors"
                  />
                </div>
                <div>
                  <label htmlFor="res-phone" className="block text-xs font-medium text-[#4A4740] mb-1">
                    Phone / WhatsApp *
                  </label>
                  <input
                    id="res-phone"
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+1 555 000 0000"
                    className="w-full h-11 px-3.5 text-sm bg-white border border-[#E2DBD0] rounded-md hover:border-[#C2BDB3] focus:outline-none focus:border-[#D96B38] transition-colors"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="res-date" className="block text-xs font-medium text-[#4A4740] mb-1">
                    Date *
                  </label>
                  <input
                    id="res-date"
                    type="date"
                    required
                    min={new Date().toISOString().slice(0, 10)}
                    value={reservationDate}
                    onChange={(e) => setReservationDate(e.target.value)}
                    className="w-full h-11 px-3.5 text-sm bg-white border border-[#E2DBD0] rounded-md hover:border-[#C2BDB3] focus:outline-none focus:border-[#D96B38] transition-colors"
                  />
                </div>
                <div>
                  <label htmlFor="res-time" className="block text-xs font-medium text-[#4A4740] mb-1">
                    Preferred Time *
                  </label>
                  <input
                    id="res-time"
                    type="time"
                    required
                    value={reservationTime}
                    onChange={(e) => setReservationTime(e.target.value)}
                    className="w-full h-11 px-3.5 text-sm bg-white border border-[#E2DBD0] rounded-md hover:border-[#C2BDB3] focus:outline-none focus:border-[#D96B38] transition-colors"
                  />
                </div>
                <div>
                  <label htmlFor="res-guests" className="block text-xs font-medium text-[#4A4740] mb-1">
                    Guests *
                  </label>
                  <input
                    id="res-guests"
                    type="number"
                    min={1}
                    max={Math.min(maxGuestsPerSlot, 30)}
                    required
                    value={guestCount}
                    onChange={(e) => setGuestCount(Number(e.target.value))}
                    className="w-full h-11 px-3.5 text-sm bg-white border border-[#E2DBD0] rounded-md font-mono-tabular hover:border-[#C2BDB3] focus:outline-none focus:border-[#D96B38] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="res-email" className="block text-xs font-medium text-[#4A4740] mb-1">
                  Email (optional)
                </label>
                <input
                  id="res-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm bg-white border border-[#E2DBD0] rounded-md hover:border-[#C2BDB3] focus:outline-none focus:border-[#D96B38] transition-colors"
                />
              </div>

              <div>
                <label htmlFor="res-requests" className="block text-xs font-medium text-[#4A4740] mb-1">
                  Special Requests
                </label>
                <textarea
                  id="res-requests"
                  rows={2}
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  placeholder="Dietary needs, celebration, seating preference..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2DBD0] rounded-md hover:border-[#C2BDB3] focus:outline-none focus:border-[#D96B38] transition-colors"
                />
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-xs text-[#6E6A61]">
                  Bookings are confirmed by our team.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-11 px-7 bg-[#D96B38] hover:bg-[#BE592A] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-medium rounded-md transition-[background-color,transform] whitespace-nowrap"
                >
                  {submitting ? 'Submitting...' : 'Request Table via WhatsApp'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
