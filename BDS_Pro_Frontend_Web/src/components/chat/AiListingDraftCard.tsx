import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Loader2,
  MapPin,
  Pencil,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AiPropertyDraft } from '@/services/aiChat.service';
import { propertyService } from '@/services/property.service';
import { uploadService } from '@/services/upload.service';
import { BROKER_ROUTES } from '@/config/routes';
import { formatPrice } from '@/utils/format';
import type { PropertyType } from '@/types';

interface AiListingDraftCardProps {
  draft: AiPropertyDraft;
  compact?: boolean;
  onPublished?: (title: string) => void;
}

const PROPERTY_TYPE_OPTIONS: { value: PropertyType; label: string }[] = [
  { value: 'apartment', label: 'Căn hộ' },
  { value: 'house', label: 'Nhà phố' },
  { value: 'land', label: 'Đất nền' },
  { value: 'villa', label: 'Biệt thự' },
  { value: 'office', label: 'Văn phòng' },
];

const LEGAL_STATUS_OPTIONS = [
  { value: 'so_hong', label: 'Sổ hồng riêng' },
  { value: 'so_do', label: 'Sổ đỏ chính chủ' },
  { value: 'hop_dong', label: 'Hợp đồng mua bán' },
  { value: 'cho_so', label: 'Đang chờ sổ' },
];

const FALLBACK_IMAGES: Record<string, string> = {
  apartment: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800',
  house: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800',
  villa: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=800',
  land: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800',
  office: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=800',
};

export function AiListingDraftCard({ draft, compact = false, onPublished }: AiListingDraftCardProps) {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<AiPropertyDraft>({ ...draft });
  const [editing, setEditing] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadService.uploadMultipleImages(files, 'bdspro/properties');
      const urls = uploaded.map((u) => u.url).filter(Boolean);
      setImages((prev) => [...prev, ...urls]);
    } catch {
      // Fallback local object URLs if cloud upload unavailable
      const previews = files.map((f) => URL.createObjectURL(f));
      setImages((prev) => [...prev, ...previews]);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePublish = async () => {
    if (!form.title.trim()) {
      setError('Vui lòng nhập tiêu đề tin đăng.');
      return;
    }
    if (!form.price || form.price <= 0) {
      setError('Giá BĐS phải lớn hơn 0.');
      return;
    }

    setPublishing(true);
    setError(null);
    try {
      const finalImages =
        images.length > 0
          ? images
          : [FALLBACK_IMAGES[form.type] || FALLBACK_IMAGES.apartment];

      await propertyService.createProperty({
        title: form.title.trim(),
        description: form.description.trim() || form.title.trim(),
        type: form.type,
        transactionType: form.transactionType,
        price: Number(form.price),
        area: Number(form.area) || 50,
        legalStatus: form.legalStatus || 'so_hong',
        address: form.address.trim() || `${form.district}, ${form.city}`,
        district: form.district.trim() || 'Quận 1',
        city: form.city.trim() || 'TP. Hồ Chí Minh',
        latitude: Number(form.latitude) || 10.7769,
        longitude: Number(form.longitude) || 106.7009,
        bedrooms: Number(form.bedrooms) || 0,
        bathrooms: Number(form.bathrooms) || 0,
        images: finalImages,
      });

      setPublished(true);
      onPublished?.(form.title);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message || err?.message || 'Không thể đăng tin. Vui lòng thử lại.';
      setError(Array.isArray(msg) ? msg.join('; ') : msg);
    } finally {
      setPublishing(false);
    }
  };

  const handleOpenInWizard = () => {
    try {
      sessionStorage.setItem('bdspro_ai_draft_property', JSON.stringify(form));
    } catch {}
    navigate(BROKER_ROUTES.newProperty);
  };

  if (published) {
    return (
      <div className="mt-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-left shadow-xs">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-emerald-900">
              Đã gửi tin đăng chờ Admin duyệt thành công!
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-800 line-clamp-2">{form.title}</p>
            <button
              type="button"
              onClick={() => navigate(BROKER_ROUTES.properties)}
              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
            >
              <span>Xem danh sách tin đăng</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`mt-2 rounded-2xl border border-emerald-200 bg-white text-left shadow-sm overflow-hidden ${
        compact ? 'text-[11px]' : 'text-xs'
      }`}
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-white">
        <div className="flex items-center gap-1.5 font-bold">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          <span>Bản nháp tin đăng AI</span>
        </div>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-0.5 text-[11px] font-semibold hover:bg-white/25 transition cursor-pointer"
        >
          <Pencil className="h-3 w-3" />
          <span>{editing ? 'Xong' : 'Chỉnh sửa'}</span>
        </button>
      </div>

      {/* Card Body */}
      <div className="p-3.5 space-y-2.5">
        {editing ? (
          <div className="space-y-2">
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase">Tiêu đề</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Loại tin</label>
                <select
                  value={form.transactionType}
                  onChange={(e) =>
                    setForm({ ...form, transactionType: e.target.value as 'sale' | 'rent' })
                  }
                  className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                >
                  <option value="sale">Bán</option>
                  <option value="rent">Cho thuê</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Loại hình</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as PropertyType })}
                  className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                >
                  {PROPERTY_TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Giá (VND)</label>
                <input
                  type="number"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                  className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Diện tích (m²)</label>
                <input
                  type="number"
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: Number(e.target.value) })}
                  className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">PN</label>
                <input
                  type="number"
                  value={form.bedrooms}
                  onChange={(e) => setForm({ ...form, bedrooms: Number(e.target.value) })}
                  className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">WC</label>
                <input
                  type="number"
                  value={form.bathrooms}
                  onChange={(e) => setForm({ ...form, bathrooms: Number(e.target.value) })}
                  className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Pháp lý</label>
                <select
                  value={form.legalStatus}
                  onChange={(e) => setForm({ ...form, legalStatus: e.target.value })}
                  className="mt-0.5 w-full rounded-lg border border-slate-200 px-1.5 py-1.5 text-xs bg-white"
                >
                  {LEGAL_STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Quận/Huyện</label>
                <input
                  type="text"
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                  className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase">Tỉnh/TP</label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase">Địa chỉ cụ thể</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase">Mô tả</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
        ) : (
          <>
            <p className="font-bold text-slate-900 leading-snug">{form.title}</p>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-bold text-emerald-700">
                {formatPrice(form.price, form.transactionType)}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                {form.area} m²
              </span>
              {form.bedrooms > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                  {form.bedrooms} PN · {form.bathrooms} WC
                </span>
              )}
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-amber-800">
                {LEGAL_STATUS_OPTIONS.find((l) => l.value === form.legalStatus)?.label ||
                  form.legalStatus}
              </span>
            </div>

            <p className="flex items-center gap-1 text-slate-600">
              <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">{form.address}</span>
            </p>

            <p className="text-slate-600 whitespace-pre-line line-clamp-3 leading-relaxed bg-slate-50 rounded-xl p-2 border border-slate-100">
              {form.description}
            </p>
          </>
        )}

        {/* Quick Image Upload */}
        <div className="pt-1 border-t border-slate-100">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleUploadFiles}
            className="hidden"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600">
              Hình ảnh đính kèm ({images.length})
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700 transition cursor-pointer"
            >
              {uploading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <ImagePlus className="h-3 w-3" />
              )}
              <span>{uploading ? 'Đang tải...' : 'Thêm ảnh'}</span>
            </button>
          </div>

          {images.length > 0 && (
            <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
              {images.map((url, idx) => (
                <div key={`${url}-${idx}`} className="relative h-12 w-16 shrink-0 rounded-lg overflow-hidden border border-slate-200">
                  <img src={url} alt="" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white hover:bg-red-600"
                    title="Xóa ảnh"
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-[11px] font-medium text-red-600">
            {error}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing || uploading}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 transition shadow-xs cursor-pointer"
          >
            {publishing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span>{publishing ? 'Đang đăng tin...' : 'Xác nhận đăng tin'}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenInWizard}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
            title="Mở bản nháp này trong form đăng tin 5 bước để ghim bản đồ & tùy chỉnh sâu hơn"
          >
            <ExternalLink className="h-3 w-3" />
            <span>Mở form đầy đủ</span>
          </button>
        </div>
      </div>
    </div>
  );
}
