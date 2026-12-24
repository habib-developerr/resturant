import { useEffect, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import type { GalleryItemDTO, PageSeoMap, RestaurantSettingsDTO } from '../../types.ts';
import { SafeImage } from '../SafeImage.tsx';

const SEO_PAGES: { key: keyof PageSeoMap; label: string }[] = [
  { key: 'menu', label: 'Menu Section' },
  { key: 'story', label: 'Our Story' },
  { key: 'gallery', label: 'Gallery' },
  { key: 'reserve', label: 'Reservations' },
  { key: 'contact', label: 'Contact & Hours' },
];

export function AdminContent({
  settings,
  onNotify,
  onDataChanged,
}: {
  settings: RestaurantSettingsDTO;
  onNotify: (msg: string, isError?: boolean) => void;
  onDataChanged: () => void;
}) {
  const [form, setForm] = useState(settings);
  const [gallery, setGallery] = useState<GalleryItemDTO[]>([]);
  const [newPhoto, setNewPhoto] = useState({ title: '', caption: '', imageUrl: '', category: 'food' as 'food' | 'interior' | 'atmosphere' });
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const loadGallery = async () => {
    const res = await authFetch('/api/admin/gallery');
    if (res.ok) {
      const data = await res.json();
      setGallery(data.gallery);
    }
  };

  useEffect(() => {
    loadGallery();
  }, []);

  const uploadImage = async (file: File, onUrl: (url: string) => void) => {
    setUploading(true);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await authFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, mimeType: file.type, dataBase64 }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Upload failed');
      onUrl(out.url);
      onNotify('Image uploaded.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', true);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          restaurantName: form.restaurantName,
          tagline: form.tagline,
          cityCountry: form.cityCountry,
          logoUrl: form.logoUrl,
          heroHeadline: form.heroHeadline,
          heroSubheadline: form.heroSubheadline,
          heroImageUrl: form.heroImageUrl,
          aboutTitle: form.aboutTitle,
          aboutStory: form.aboutStory,
          chefName: form.chefName,
          chefBio: form.chefBio,
          address: form.address,
          mapEmbedUrl: form.mapEmbedUrl,
          phone: form.phone,
          email: form.email,
          openingHours: form.openingHours,
          holidaySchedule: form.holidaySchedule,
          socialLinks: form.socialLinks,
          footerNote: form.footerNote,
          seoTitle: form.seoTitle,
          seoDescription: form.seoDescription,
          ogImageUrl: form.ogImageUrl || '',
          pageSeoJson: form.pageSeoJson || {},
          isSampleNoticeVisible: form.isSampleNoticeVisible,
        }),
      });
      if (!res.ok) throw new Error('Save failed');
      onNotify('Website content updated.');
      onDataChanged();
    } catch {
      onNotify('Failed to save website content.', true);
    }
  };

  const handleAddGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhoto.title || !newPhoto.imageUrl) return;
    const res = await authFetch('/api/admin/gallery', {
      method: 'POST',
      body: JSON.stringify({ ...newPhoto, sortOrder: gallery.length, isActive: true }),
    });
    if (!res.ok) {
      onNotify('Failed to add photo.', true);
      return;
    }
    onNotify('Gallery photo added.');
    setNewPhoto({ title: '', caption: '', imageUrl: '', category: 'food' });
    await loadGallery();
    onDataChanged();
  };

  const removePhoto = async (id: number) => {
    await authFetch(`/api/admin/gallery/${id}`, { method: 'DELETE' });
    onNotify('Photo removed.');
    await loadGallery();
    onDataChanged();
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSaveContent} className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <h2 className="text-sm font-semibold text-neutral-900">Brand, Homepage, Contact &amp; SEO</h2>
          <button type="submit" className="h-9 px-5 bg-[#1B4332] hover:bg-[#143326] hover:shadow-md active:scale-[0.98] text-white text-xs font-medium rounded-xl transition-all duration-200">
            Save Content
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-neutral-600 mb-1">Restaurant Name</label>
            <input value={form.restaurantName} onChange={(e) => setForm({ ...form, restaurantName: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">City &amp; Country</label>
            <input value={form.cityCountry} onChange={(e) => setForm({ ...form, cityCountry: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Tagline</label>
            <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-neutral-600 mb-1">Hero Headline</label>
            <input value={form.heroHeadline} onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Hero Image</label>
            <div className="flex gap-2">
              <input value={form.heroImageUrl} onChange={(e) => setForm({ ...form, heroImageUrl: e.target.value })} className="flex-1 px-3 py-2 border border-neutral-300 rounded-xl" />
              <label className="h-9 px-3 border border-neutral-300 rounded-xl inline-flex items-center gap-1 cursor-pointer hover:bg-neutral-50">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? '...' : 'Upload'}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadImage(f, (url) => setForm({ ...form, heroImageUrl: url }));
                }} />
              </label>
            </div>
          </div>
        </div>

        <div className="text-xs">
          <label className="block text-neutral-600 mb-1">Hero Subheadline</label>
          <textarea rows={2} value={form.heroSubheadline} onChange={(e) => setForm({ ...form, heroSubheadline: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
        </div>

        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-neutral-600 mb-1">About Title</label>
            <input value={form.aboutTitle} onChange={(e) => setForm({ ...form, aboutTitle: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Chef Name</label>
            <input value={form.chefName} onChange={(e) => setForm({ ...form, chefName: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-neutral-600 mb-1">About Story</label>
            <textarea rows={3} value={form.aboutStory} onChange={(e) => setForm({ ...form, aboutStory: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Chef Bio</label>
            <textarea rows={3} value={form.chefBio} onChange={(e) => setForm({ ...form, chefBio: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-neutral-600 mb-1">Full Address</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Phone Number</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Public Email</label>
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-neutral-600 mb-1">Google Maps Embed URL (https://...)</label>
            <input value={form.mapEmbedUrl} onChange={(e) => setForm({ ...form, mapEmbedUrl: e.target.value })} placeholder="https://www.google.com/maps/embed?..." className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Holiday Schedule Note</label>
            <input value={form.holidaySchedule} onChange={(e) => setForm({ ...form, holidaySchedule: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
        </div>

        <div className="space-y-2 text-xs pt-2 border-t border-neutral-200">
          <p className="font-semibold text-neutral-800">Opening Hours</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {form.openingHours.map((h, i) => (
              <div key={h.day} className="p-2.5 border border-neutral-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{h.day}</span>
                  <label className="flex items-center gap-1 text-[11px]">
                    <input
                      type="checkbox"
                      checked={h.closed}
                      onChange={(e) => {
                        const next = [...form.openingHours];
                        next[i] = { ...next[i], closed: e.target.checked };
                        setForm({ ...form, openingHours: next });
                      }}
                    />
                    Closed
                  </label>
                </div>
                {!h.closed && (
                  <div className="flex gap-1">
                    <input
                      type="time"
                      value={h.open}
                      onChange={(e) => {
                        const next = [...form.openingHours];
                        next[i] = { ...next[i], open: e.target.value };
                        setForm({ ...form, openingHours: next });
                      }}
                      className="w-1/2 px-1 py-1 border border-neutral-300 rounded-xl text-[11px]"
                    />
                    <input
                      type="time"
                      value={h.close}
                      onChange={(e) => {
                        const next = [...form.openingHours];
                        next[i] = { ...next[i], close: e.target.value };
                        setForm({ ...form, openingHours: next });
                      }}
                      className="w-1/2 px-1 py-1 border border-neutral-300 rounded-xl text-[11px]"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 text-xs pt-2 border-t border-neutral-200">
          <div>
            <label className="block text-neutral-600 mb-1">Instagram URL</label>
            <input value={form.socialLinks?.instagram || ''} onChange={(e) => setForm({ ...form, socialLinks: { ...form.socialLinks, instagram: e.target.value } })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
          <div>
            <label className="block text-neutral-600 mb-1">Facebook URL</label>
            <input value={form.socialLinks?.facebook || ''} onChange={(e) => setForm({ ...form, socialLinks: { ...form.socialLinks, facebook: e.target.value } })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
          </div>
        </div>

        <div className="pt-3 border-t border-neutral-200 space-y-4 text-xs">
          <p className="font-semibold text-neutral-800">Search Engine &amp; Social Sharing (SEO)</p>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-neutral-600 mb-1">Homepage SEO Title</label>
              <input value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
            </div>
            <div>
              <label className="block text-neutral-600 mb-1">Homepage Meta Description</label>
              <input value={form.seoDescription} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} className="w-full px-3 py-2 border border-neutral-300 rounded-xl" />
            </div>
          </div>

          <div>
            <label className="block text-neutral-600 mb-1">OpenGraph Social Share Image</label>
            <div className="flex gap-2">
              <input
                value={form.ogImageUrl || ''}
                onChange={(e) => setForm({ ...form, ogImageUrl: e.target.value })}
                placeholder="/api/media/... or https://..."
                className="flex-1 px-3 py-2 border border-neutral-300 rounded-xl"
              />
              <label className="h-9 px-3 border border-neutral-300 rounded-xl inline-flex items-center gap-1 cursor-pointer hover:bg-neutral-50">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? '...' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadImage(f, (url) => setForm({ ...form, ogImageUrl: url }));
                  }}
                />
              </label>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="font-medium text-neutral-700">Per-Page SEO Overrides</p>
            <div className="grid md:grid-cols-2 gap-3">
              {SEO_PAGES.map((pg) => {
                const entry = form.pageSeoJson?.[pg.key] || { title: '', description: '' };
                return (
                  <div key={pg.key} className="p-3 bg-neutral-50 border border-neutral-200 rounded-xl space-y-2">
                    <span className="font-medium text-neutral-800">{pg.label}</span>
                    <input
                      placeholder={`${pg.label} title`}
                      value={entry.title}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          pageSeoJson: {
                            ...(form.pageSeoJson || {}),
                            [pg.key]: { ...entry, title: e.target.value },
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg"
                    />
                    <input
                      placeholder={`${pg.label} meta description`}
                      value={entry.description}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          pageSeoJson: {
                            ...(form.pageSeoJson || {}),
                            [pg.key]: { ...entry, description: e.target.value },
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={form.isSampleNoticeVisible}
            onChange={(e) => setForm({ ...form, isSampleNoticeVisible: e.target.checked })}
            className="accent-[#1B4332]"
          />
          <span>Display sample placeholder notice banner on storefront (uncheck once real restaurant details are saved)</span>
        </label>
      </form>

      {/* Gallery Manager */}
      <div className="bg-white border border-neutral-200/90 rounded-2xl shadow-sm p-6 space-y-5">
        <h2 className="text-sm font-semibold text-neutral-900">Photo Gallery</h2>
        <form onSubmit={handleAddGallery} className="grid md:grid-cols-5 gap-3 text-xs">
          <input required placeholder="Title" value={newPhoto.title} onChange={(e) => setNewPhoto({ ...newPhoto, title: e.target.value })} className="px-3 py-2 border border-neutral-300 rounded-xl" />
          <input placeholder="Caption" value={newPhoto.caption} onChange={(e) => setNewPhoto({ ...newPhoto, caption: e.target.value })} className="px-3 py-2 border border-neutral-300 rounded-xl" />
          <select value={newPhoto.category} onChange={(e) => setNewPhoto({ ...newPhoto, category: e.target.value as 'food' | 'interior' | 'atmosphere' })} className="px-3 py-2 border border-neutral-300 rounded-xl">
            <option value="food">Food</option>
            <option value="interior">Interior</option>
            <option value="atmosphere">Atmosphere</option>
          </select>
          <div className="flex gap-1.5">
            <input required placeholder="Image URL" value={newPhoto.imageUrl} onChange={(e) => setNewPhoto({ ...newPhoto, imageUrl: e.target.value })} className="w-full px-2.5 py-2 border border-neutral-300 rounded-xl" />
            <label className="px-2.5 border border-neutral-300 rounded-xl inline-flex items-center cursor-pointer hover:bg-neutral-50" title="Upload photo">
              <Upload className="w-3.5 h-3.5" />
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadImage(f, (url) => setNewPhoto({ ...newPhoto, imageUrl: url }));
              }} />
            </label>
          </div>
          <button type="submit" className="h-9 bg-[#1B4332] text-white font-medium rounded-xl inline-flex items-center justify-center gap-1">
            <Plus className="w-3.5 h-3.5" />
            <span>Add Photo</span>
          </button>
        </form>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {gallery.map((g) => (
            <div key={g.id} className="border border-neutral-200 rounded-xl overflow-hidden">
              <SafeImage src={g.imageUrl} alt={g.title} className="w-full aspect-[4/3] object-cover" />
              <div className="p-3 flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-medium truncate">{g.title}</p>
                  <p className="text-neutral-500 capitalize">{g.category}</p>
                </div>
                <button type="button" onClick={() => removePhoto(g.id)} className="text-neutral-400 hover:text-red-700 p-1">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
