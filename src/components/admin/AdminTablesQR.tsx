import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Edit2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import type { DiningTableDTO } from '../../types.ts';

type TableFormState = {
  id?: number;
  tableNumber: string;
  label: string;
  seats: string;
  isActive: boolean;
};

const EMPTY_TABLE: TableFormState = {
  tableNumber: '',
  label: '',
  seats: '4',
  isActive: true,
};

export function AdminTablesQR({
  restaurantName,
  onNotify,
}: {
  restaurantName: string;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [tables, setTables] = useState<DiningTableDTO[]>([]);
  const [qrImages, setQrImages] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<TableFormState | null>(null);
  const [previewTable, setPreviewTable] = useState<DiningTableDTO | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<DiningTableDTO | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const buildTableUrl = (token: string) =>
    `${window.location.origin}/?table=${encodeURIComponent(token)}`;

  const generateAllQrs = async (rows: DiningTableDTO[]) => {
    const map: Record<number, string> = {};
    for (const row of rows) {
      try {
        map[row.id] = await QRCode.toDataURL(buildTableUrl(row.qrToken), {
          width: 480,
          margin: 2,
          color: { dark: '#141412', light: '#FFFFFF' },
        });
      } catch {
        // Ignore individual QR render failure
      }
    }
    setQrImages(map);
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/tables');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load tables');
      const rows = (data.tables || []) as DiningTableDTO[];
      setTables(rows);
      await generateAllQrs(rows);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load dining tables', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const isNew = !editing.id;
      const res = await authFetch(
        isNew ? '/api/admin/tables' : `/api/admin/tables/${editing.id}`,
        {
          method: isNew ? 'POST' : 'PUT',
          body: JSON.stringify({
            tableNumber: editing.tableNumber.trim().toUpperCase(),
            label: editing.label.trim(),
            seats: Math.max(1, Number(editing.seats) || 4),
            isActive: editing.isActive,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save table');
      onNotify(isNew ? 'Table created with unique QR code.' : 'Table updated.');
      setEditing(null);
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', true);
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async (table: DiningTableDTO) => {
    try {
      const res = await authFetch(`/api/admin/tables/${table.id}/regenerate-qr`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not regenerate QR code');
      const updated = data.table as DiningTableDTO;
      setTables((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (previewTable?.id === updated.id) setPreviewTable(updated);
      const qr = await QRCode.toDataURL(buildTableUrl(updated.qrToken), {
        width: 480,
        margin: 2,
        color: { dark: '#141412', light: '#FFFFFF' },
      });
      setQrImages((prev) => ({ ...prev, [updated.id]: qr }));
      onNotify(`New QR code generated for ${updated.tableNumber}. Old link invalidated.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Regeneration failed', true);
    }
  };

  const handleToggleActive = async (table: DiningTableDTO) => {
    try {
      const res = await authFetch(`/api/admin/tables/${table.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          tableNumber: table.tableNumber,
          label: table.label,
          seats: table.seats,
          isActive: !table.isActive,
        }),
      });
      if (!res.ok) throw new Error('Update failed');
      setTables((prev) =>
        prev.map((t) => (t.id === table.id ? { ...t, isActive: !table.isActive } : t))
      );
      onNotify(`${table.tableNumber} ${!table.isActive ? 'enabled' : 'disabled'}.`);
    } catch {
      onNotify('Unable to update table status.', true);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      const res = await authFetch(`/api/admin/tables/${confirmDelete.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed');
      onNotify(`Table ${confirmDelete.tableNumber} deleted.`);
      setConfirmDelete(null);
      if (previewTable?.id === confirmDelete.id) setPreviewTable(null);
      await load();
    } catch {
      onNotify('Unable to delete table.', true);
    }
  };

  const handleDownloadQr = (table: DiningTableDTO) => {
    const src = qrImages[table.id];
    if (!src) return;
    const a = document.createElement('a');
    a.href = src;
    a.download = `${restaurantName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-table-${table.tableNumber.toLowerCase()}.png`;
    a.click();
  };

  const handleCopyLink = async (table: DiningTableDTO) => {
    try {
      await navigator.clipboard.writeText(buildTableUrl(table.qrToken));
      setCopiedId(table.id);
      setTimeout(() => setCopiedId(null), 1800);
      onNotify(`Link copied for ${table.tableNumber}.`);
    } catch {
      onNotify('Unable to copy link.', true);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-neutral-500">Generating dining table QR codes...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">QR Code Table Ordering</h2>
          <p className="text-xs text-neutral-500">
            All QR codes are generated locally in your browser with unique opaque tokens verified server-side.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {tables.length > 0 && (
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3.5 border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium rounded-xl inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print All Tents</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditing(EMPTY_TABLE)}
            className="h-9 px-4 bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-medium rounded-xl inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Table</span>
          </button>
        </div>
      </div>

      {tables.length === 0 ? (
        <div className="bg-white border border-neutral-200/90 rounded-2xl p-12 text-center space-y-3">
          <QrCode className="w-8 h-8 mx-auto text-neutral-400" />
          <p className="text-sm font-medium text-neutral-800">No dining tables yet</p>
          <p className="text-xs text-neutral-500">Add a table to generate its printable QR ordering tent.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {tables.map((table) => (
            <div
              key={table.id}
              className={`bg-white border rounded-2xl shadow-sm p-4 flex flex-col gap-3 transition-opacity ${
                table.isActive ? 'border-neutral-200/90' : 'border-neutral-200 opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-neutral-900">Table {table.tableNumber}</p>
                  <p className="text-[11px] text-neutral-500">
                    {table.label || `${table.seats} seats`} · {table.seats} seats
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-medium ${
                    table.isActive ? 'bg-[#EBF3EE] text-[#1B4332]' : 'bg-neutral-100 text-neutral-600'
                  }`}
                >
                  {table.isActive ? 'Active' : 'Disabled'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setPreviewTable(table)}
                className="bg-[#FAF9F6] border border-[#E5E2DC] rounded-xl p-3 flex flex-col items-center gap-2 hover:border-[#1B4332]/40 transition-colors cursor-pointer"
              >
                {qrImages[table.id] ? (
                  <img
                    src={qrImages[table.id]}
                    alt={`QR code for table ${table.tableNumber}`}
                    className="w-36 h-36 rounded-lg"
                  />
                ) : (
                  <div className="w-36 h-36 flex items-center justify-center text-xs text-neutral-400">
                    Generating...
                  </div>
                )}
                <span className="text-[10px] font-medium text-neutral-600 tracking-wide uppercase">
                  {restaurantName} · Scan to Order
                </span>
              </button>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] no-print">
                <button
                  type="button"
                  onClick={() => handleDownloadQr(table)}
                  className="h-8 border border-neutral-300 rounded-lg inline-flex items-center justify-center gap-1 hover:bg-neutral-50 font-medium"
                >
                  <Download className="w-3 h-3" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyLink(table)}
                  className="h-8 border border-neutral-300 rounded-lg inline-flex items-center justify-center gap-1 hover:bg-neutral-50 font-medium"
                >
                  {copiedId === table.id ? <Check className="w-3 h-3 text-[#1B4332]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedId === table.id ? 'Copied' : 'Link'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-neutral-100 text-[11px] no-print">
                <button
                  type="button"
                  onClick={() => handleToggleActive(table)}
                  className="text-neutral-600 hover:text-neutral-900 font-medium"
                >
                  {table.isActive ? 'Disable' : 'Enable'}
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleRegenerate(table)}
                    title="Regenerate QR token"
                    className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-[#1B4332]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        id: table.id,
                        tableNumber: table.tableNumber,
                        label: table.label,
                        seats: String(table.seats),
                        isActive: table.isActive,
                      })
                    }
                    title="Edit table"
                    className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(table)}
                    title="Delete table"
                    className="p-1.5 rounded-lg text-neutral-500 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Printable Tent Preview Modal */}
      {previewTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in"
          onClick={() => setPreviewTable(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-5 text-center animate-modal-in"
          >
            <div className="flex items-center justify-between no-print">
              <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                Table Tent Preview
              </span>
              <button
                type="button"
                onClick={() => setPreviewTable(null)}
                aria-label="Close preview"
                className="p-1.5 rounded-lg hover:bg-neutral-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#FAF9F6] border border-[#E5E2DC] rounded-2xl p-6 space-y-3">
              <p className="font-display text-2xl font-semibold text-[#141412]">{restaurantName}</p>
              <p className="text-xs uppercase tracking-[0.2em] text-[#1B4332] font-semibold">
                Table {previewTable.tableNumber}
              </p>
              {qrImages[previewTable.id] && (
                <img
                  src={qrImages[previewTable.id]}
                  alt={`Table ${previewTable.tableNumber} QR`}
                  className="w-52 h-52 mx-auto rounded-xl border border-[#E5E2DC] bg-white p-2"
                />
              )}
              <p className="text-xs text-neutral-600">
                Scan with your phone camera to browse our menu and place a dine-in order.
              </p>
              {previewTable.label && (
                <p className="text-[11px] text-neutral-400">{previewTable.label}</p>
              )}
            </div>

            <div className="flex gap-2 justify-center no-print">
              <button
                type="button"
                onClick={() => handleDownloadQr(previewTable)}
                className="h-9 px-4 border border-neutral-300 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 hover:bg-neutral-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-4 bg-[#1B4332] hover:bg-[#143326] text-white rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Card</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Table Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h3 className="text-sm font-semibold text-neutral-900">
                {editing.id ? 'Edit Dining Table' : 'Add Dining Table'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg hover:bg-neutral-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Table Number *</label>
                <input
                  required
                  value={editing.tableNumber}
                  onChange={(e) => setEditing({ ...editing, tableNumber: e.target.value })}
                  placeholder="e.g. T5"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xl uppercase"
                />
              </div>
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Area / Label</label>
                <input
                  value={editing.label}
                  onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                  placeholder="e.g. Courtyard Window"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Seats</label>
                <input
                  type="number"
                  min="1"
                  max="40"
                  required
                  value={editing.seats}
                  onChange={(e) => setEditing({ ...editing, seats: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-xl font-mono-tabular"
                />
              </div>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.isActive}
                  onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                  className="accent-[#1B4332]"
                />
                <span>Active for QR dine-in ordering</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-9 px-4 border border-neutral-300 rounded-xl text-xs font-medium hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-5 bg-[#1B4332] hover:bg-[#143326] text-white rounded-xl text-xs font-medium disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Table'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 animate-fade-in"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white border border-neutral-200 rounded-2xl shadow-2xl p-6 space-y-4 animate-modal-in"
          >
            <h3 className="text-sm font-semibold text-neutral-900">Delete Table</h3>
            <p className="text-xs text-neutral-600">
              Remove <strong>Table {confirmDelete.tableNumber}</strong>? Its QR ordering link will stop working.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="h-9 px-4 border border-neutral-300 rounded-xl text-xs font-medium hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="h-9 px-4 bg-red-700 hover:bg-red-800 text-white rounded-xl text-xs font-medium"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
