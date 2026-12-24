import { useEffect, useState } from 'react';
import { ExternalLink, Trash2, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { buildWhatsAppUrl, formatStatusLabel, getStatusColorClass } from '../../lib/format.ts';
import type { ReservationDTO, RestaurantSettingsDTO } from '../../types.ts';

export function AdminReservations({
  settings,
  onNotify,
}: {
  settings: RestaurantSettingsDTO;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [rows, setRows] = useState<ReservationDTO[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<ReservationDTO | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/admin/reservations?status=${statusFilter}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load reservations');
      setRows(data.reservations);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load reservations', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      const res = await authFetch(`/api/admin/reservations/${editing.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          customerName: editing.customerName,
          customerPhone: editing.customerPhone,
          customerEmail: editing.customerEmail,
          reservationDate: editing.reservationDate,
          reservationTime: editing.reservationTime,
          guestCount: Number(editing.guestCount),
          specialRequests: editing.specialRequests,
          status: editing.status,
          internalNotes: editing.internalNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      onNotify('Reservation updated.');
      setEditing(null);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', true);
    }
  };

  const handleDelete = async (id: number) => {
    await authFetch(`/api/admin/reservations/${id}`, { method: 'DELETE' });
    onNotify('Reservation deleted.');
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 text-xs bg-white border border-neutral-300 hover:border-neutral-400 rounded-xl transition-colors"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <p className="text-xs text-neutral-500">Slot capacity limit: {settings.maxGuestsPerSlot} guests</p>
      </div>

      <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
            <tr>
              <th className="px-4 py-3 font-medium">Code</th>
              <th className="px-4 py-3 font-medium">Guest</th>
              <th className="px-4 py-3 font-medium">Date &amp; Time</th>
              <th className="px-4 py-3 font-medium">Guests</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {loading ? (
              <tr><td colSpan={6} className="py-10 text-center text-neutral-500">Loading reservations...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={6} className="py-10 text-center text-neutral-500">No reservation requests yet.</td></tr>
            ) : (
              rows.map((r) => {
                const waUrl = buildWhatsAppUrl(
                  r.customerPhone,
                  `Hello ${r.customerName}, regarding your table reservation (${r.reservationCode}) at ${settings.restaurantName} for ${r.guestCount} guest(s) on ${r.reservationDate} at ${r.reservationTime}: Status is *${formatStatusLabel(r.status)}*.`
                );
                return (
                  <tr key={r.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3 font-mono-tabular font-medium text-neutral-900">{r.reservationCode}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-neutral-900">{r.customerName}</p>
                      <p className="text-[11px] text-neutral-500">{r.customerPhone}</p>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-neutral-700">
                      {r.reservationDate} · {r.reservationTime}
                    </td>
                    <td className="px-4 py-3 font-mono-tabular">{r.guestCount}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-0.5 rounded-lg font-medium ${getStatusColorClass(r.status)}`}>
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditing(r)}
                        className="text-[#1B4332] hover:underline font-medium"
                      >
                        Manage
                      </button>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-neutral-600 hover:text-neutral-900"
                          title="Open WhatsApp confirmation"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="text-neutral-400 hover:text-red-700 p-1"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in" onClick={() => setEditing(null)}>
          <form onSubmit={handleSave} onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold">Manage Reservation {editing.reservationCode}</h3>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close modal" className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-neutral-500 mb-1">Status</label>
                <select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as ReservationDTO['status'] })}
                  className="w-full px-2.5 py-2 border border-neutral-300 rounded-xl"
                >
                  <option value="pending">Pending</option>
                  <option value="accepted">Accepted</option>
                  <option value="rejected">Rejected</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">Guest Count</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={editing.guestCount}
                  onChange={(e) => setEditing({ ...editing, guestCount: Number(e.target.value) })}
                  className="w-full px-2.5 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-neutral-500 mb-1">Date</label>
                <input
                  type="date"
                  value={editing.reservationDate}
                  onChange={(e) => setEditing({ ...editing, reservationDate: e.target.value })}
                  className="w-full px-2.5 py-2 border border-neutral-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">Time</label>
                <input
                  type="time"
                  value={editing.reservationTime}
                  onChange={(e) => setEditing({ ...editing, reservationTime: e.target.value })}
                  className="w-full px-2.5 py-2 border border-neutral-300 rounded-xl"
                />
              </div>
            </div>
            <div className="text-xs">
              <label className="block text-neutral-500 mb-1">Guest Requests</label>
              <textarea
                rows={2}
                value={editing.specialRequests}
                onChange={(e) => setEditing({ ...editing, specialRequests: e.target.value })}
                className="w-full px-2.5 py-2 border border-neutral-300 rounded-xl"
              />
            </div>
            <div className="text-xs">
              <label className="block text-neutral-500 mb-1">Internal Staff Notes</label>
              <textarea
                rows={2}
                value={editing.internalNotes}
                onChange={(e) => setEditing({ ...editing, internalNotes: e.target.value })}
                className="w-full px-2.5 py-2 border border-neutral-300 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="h-9 px-4 border border-neutral-300 text-xs rounded-xl">Cancel</button>
              <button type="submit" className="h-9 px-5 bg-[#1B4332] text-white text-xs font-medium rounded-xl">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
