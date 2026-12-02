import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle, Send, AlertCircle, Loader2 } from 'lucide-react'
import { MapPinPicker } from '@/components/broker/MapPinPicker'
import { MediaUploadZone } from '@/components/broker/MediaUploadZone'
import { PropertyWizardProgress } from '@/components/broker/PropertyWizardProgress'
import { Badge } from '@/components/common/Badge'
import { BROKER_ROUTES } from '@/config/routes'
import {
  DIRECTIONS,
  DISTRICTS,
  FURNITURE_OPTIONS,
  INITIAL_WIZARD_FORM,
  LEGAL_OPTIONS,
  PROVINCES,
  WARDS,
  type ListingWizardForm,
} from '@/types/listingWizard'
import { formatPrice, legalLabels, propertyTypeLabels, transactionLabels } from '@/utils/format'
import type { PropertyType } from '@/types'

import { uploadService } from '@/services/upload.service'
import { propertyService } from '@/services/property.service'

const CATEGORIES: PropertyType[] = ['apartment', 'house', 'land', 'villa']

// Helper matching province/city from raw Nominatim address data
function matchProvince(raw: string, displayName = ''): string {
  const combined = `${raw} ${displayName}`.toLowerCase();
  if (
    combined.includes('hồ chí minh') ||
    combined.includes('ho chi minh') ||
    combined.includes('sài gòn') ||
    combined.includes('sai gon') ||
    combined.includes('tphcm') ||
    combined.includes('tp.hcm')
  ) {
    return 'TP. Hồ Chí Minh';
  }
  if (combined.includes('hà nội') || combined.includes('ha noi')) {
    return 'Hà Nội';
  }
  if (combined.includes('bình dương') || combined.includes('binh duong')) {
    return 'Bình Dương';
  }
  if (combined.includes('đà nẵng') || combined.includes('da nang')) {
    return 'Đà Nẵng';
  }
  if (combined.includes('đồng nai') || combined.includes('dong nai')) {
    return 'Đồng Nai';
  }
  if (
    combined.includes('bà rịa') ||
    combined.includes('ba ria') ||
    combined.includes('vũng tàu') ||
    combined.includes('vung tau')
  ) {
    return 'Bà Rịa - Vũng Tàu';
  }
  if (combined.includes('long an')) {
    return 'Long An';
  }

  // Look for any province in the PROVINCES array
  const found = PROVINCES.find((p) => {
    const pClean = p.replace(/^tp\.\s*/i, '').toLowerCase();
    return combined.includes(pClean);
  });
  return found || raw || '';
}

// Helper matching district from raw Nominatim address data
function matchDistrict(rawDistrict: string, prov: string, displayName = ''): string {
  const districtList = DISTRICTS[prov] ?? [];
  const text = `${rawDistrict} ${displayName}`.toLowerCase();

  // Strip prefixes like "quận", "huyện", "thị xã", "thành phố"
  const cleanRaw = rawDistrict
    .replace(/^(quận|huyện|thành phố|thị xã|tp\.|tx\.)\s+/i, '')
    .trim()
    .toLowerCase();

  // 1. Direct or normalized match with DISTRICTS[prov]
  for (const d of districtList) {
    const cleanD = d.replace(/^(quận|huyện|thành phố|thị xã|tp\.|tx\.)\s+/i, '').trim().toLowerCase();
    if (cleanRaw && (cleanD === cleanRaw || d.toLowerCase() === rawDistrict.toLowerCase())) {
      return d;
    }
  }

  // 2. Substring matching in rawDistrict or full displayName
  for (const d of districtList) {
    const cleanD = d.replace(/^(quận|huyện|thành phố|thị xã|tp\.|tx\.)\s+/i, '').trim().toLowerCase();
    if (cleanD.length >= 2 && text.includes(cleanD)) {
      return d;
    }
  }

  return rawDistrict || '';
}

// Helper matching ward/commune from raw Nominatim address data
function matchWard(rawWard: string, prov: string, dist: string): string {
  const wardList = (prov && dist && WARDS[prov]?.[dist]) ? WARDS[prov][dist] : [];
  if (!rawWard) return '';

  const cleanRaw = rawWard
    .replace(/^(phường|xã|thị trấn)\s+/i, '')
    .trim()
    .toLowerCase();

  for (const w of wardList) {
    const cleanW = w.replace(/^(phường|xã|thị trấn)\s+/i, '').trim().toLowerCase();
    if (cleanW === cleanRaw || w.toLowerCase() === rawWard.toLowerCase()) {
      return w;
    }
  }

  return rawWard;
}

interface BrokerCreatePropertyPageProps {
  onSuccess?: () => void
}

export function BrokerCreatePropertyPage({ onSuccess }: BrokerCreatePropertyPageProps) {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [form, setForm] = useState<ListingWizardForm>(INITIAL_WIZARD_FORM)
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stepError, setStepError] = useState<string | null>(null)
  const [geocodingArea, setGeocodingArea] = useState(false)

  useEffect(() => {
    try {
      // Nạp bản nháp từ Trợ lý AI nếu người dùng chuyển từ khung chat sang form đầy đủ
      const aiDraftRaw = sessionStorage.getItem('bdspro_ai_draft_property')
      if (aiDraftRaw) {
        const d = JSON.parse(aiDraftRaw)
        sessionStorage.removeItem('bdspro_ai_draft_property')
        setForm((prev) => ({
          ...prev,
          title: d.title || prev.title,
          description: d.description || prev.description,
          transactionType: d.transactionType || prev.transactionType,
          category: d.type || prev.category,
          price: d.price ? String(d.price) : prev.price,
          area: d.area ? String(d.area) : prev.area,
          province: matchProvince(d.city || '', d.address || '') || prev.province,
          district: d.district || prev.district,
          street: d.address || prev.street,
          bedrooms: d.bedrooms !== undefined ? String(d.bedrooms) : prev.bedrooms,
          bathrooms: d.bathrooms !== undefined ? String(d.bathrooms) : prev.bathrooms,
          legalStatus: d.legalStatus || prev.legalStatus,
          latitude: d.latitude || prev.latitude,
          longitude: d.longitude || prev.longitude,
        }))
        return
      }

      const raw = localStorage.getItem('bdspro_broker_location')
      if (raw) {
        const parsed = JSON.parse(raw)
        // Tự động căn chỉnh tọa độ bản đồ vào vị trí GPS của môi giới nếu form đang ở tọa độ mặc định
        setForm((prev) => {
          if (prev.latitude === 10.7769 && prev.longitude === 106.7009 && parsed.lat && parsed.lng) {
            return { ...prev, latitude: parsed.lat, longitude: parsed.lng }
          }
          return prev
        })
      }
    } catch {}
  }, [])

  function patch(patch: Partial<ListingWizardForm>) {
    setForm((prev) => ({ ...prev, ...patch }))
    if (stepError) setStepError(null)
  }

  function validateCurrentStep(s: number): boolean {
    setStepError(null)

    // Validate Step 1
    if (s === 1) {
      if (!form.title.trim()) {
        setStepError('Vui lòng nhập tiêu đề bất động sản.')
        return false
      }
      if (!form.description.trim()) {
        setStepError('Vui lòng nhập mô tả bất động sản.')
        return false
      }
      const priceNum = parseFloat(form.price)
      if (!form.price.trim() || isNaN(priceNum) || priceNum <= 0) {
        setStepError('Vui lòng nhập giá bất động sản hợp lệ (> 0).')
        return false
      }
      const areaNum = parseFloat(form.area)
      if (!form.area.trim() || isNaN(areaNum) || areaNum <= 0) {
        setStepError('Vui lòng nhập diện tích hợp lệ (> 0).')
        return false
      }
    }

    // Validate Step 2
    if (s === 2) {
      if (!form.province) {
        setStepError('Vui lòng chọn Tỉnh/Thành phố.')
        return false
      }
      if (!form.district) {
        setStepError('Vui lòng chọn Quận/Huyện.')
        return false
      }
      if (!form.ward) {
        setStepError('Vui lòng chọn Phường/Xã.')
        return false
      }
      if (!form.street || !form.street.trim()) {
        setStepError('Vui lòng nhập địa chỉ đường (hoặc tìm kiếm / nhấp ghim trên bản đồ).')
        return false
      }
    }

    // Validate Step 3
    if (s === 3) {
      if (!form.media || form.media.length === 0) {
        setStepError('Vui lòng tải lên ít nhất 1 hình ảnh hoặc video của bất động sản trước khi tiếp tục.')
        return false
      }
    }

    // Validate Step 4
    if (s === 4) {
      if (!form.legalStatus) {
        setStepError('Vui lòng chọn giấy tờ pháp lý của bất động sản.')
        return false
      }
    }

    return true
  }

  function nextStep() {
    if (validateCurrentStep(step)) {
      setStepError(null)
      setStep((s) => Math.min(s + 1, 5))
    }
  }

  function prevStep() {
    setStepError(null)
    setStep((s) => Math.max(s - 1, 1))
  }

  async function handleGeocodeArea(customArea?: { province?: string; district?: string; ward?: string }) {
    const prov = customArea?.province ?? form.province;
    const dist = customArea?.district ?? form.district;
    const wrd = customArea?.ward ?? form.ward;
    const areaQuery = [wrd, dist, prov].filter(Boolean).join(', ');
    if (!areaQuery.trim()) return;

    setGeocodingArea(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          areaQuery.includes('Việt Nam') ? areaQuery : `${areaQuery}, Việt Nam`
        )}&limit=1`
      );
      const data = await res.json();
      if (data && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lng = parseFloat(data[0].lon);
        patch({ latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) });
      }
    } catch {
      // Ignore network errors
    } finally {
      setGeocodingArea(false);
    }
  }

  // Tự động định vị khu vực khi đổi dropdown Tỉnh/Quận/Phường
  const handleProvinceChange = (newProv: string) => {
    patch({ province: newProv, district: '', ward: '' });
    handleGeocodeArea({ province: newProv, district: '', ward: '' });
  };

  const handleDistrictChange = (newDist: string) => {
    patch({ district: newDist, ward: '' });
    handleGeocodeArea({ province: form.province, district: newDist, ward: '' });
  };

  const handleWardChange = (newWard: string) => {
    patch({ ward: newWard });
    handleGeocodeArea({ province: form.province, district: form.district, ward: newWard });
  };

  async function handleSubmit() {
    if (!validateCurrentStep(4)) {
      setStep(4)
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      // 1. Collect files to upload
      const rawFiles = form.media.map((m) => m.rawFile).filter((f): f is File => !!f)
      let imageUrls: string[] = form.media.map((m) => m.url).filter((u) => u && !u.startsWith('blob:'))

      if (rawFiles.length > 0) {
        try {
          const uploadRes = await uploadService.uploadMultipleImages(rawFiles)
          const newUrls = uploadRes.map((r) => r.url)
          imageUrls = [...imageUrls, ...newUrls]
        } catch {
          // If network or backend upload fails, fallback to existing preview URLs
          const previewUrls = form.media.map((m) => m.url)
          imageUrls = [...imageUrls, ...previewUrls]
        }
      }

      if (imageUrls.length === 0 && form.media.length > 0) {
        imageUrls = form.media.map((m) => m.url)
      }

      // 2. Gửi lên API backend — nguồn sự thật duy nhất
      await propertyService.createProperty({
        title: form.title || 'Bất động sản mới',
        description: form.description || 'Mô tả chi tiết bất động sản',
        type: form.category,
        transactionType: form.transactionType,
        price: parseFloat(form.price) || 1000000000,
        area: parseFloat(form.area) || 50,
        legalStatus: form.legalStatus,
        address: `${form.street ? form.street + ', ' : ''}${form.ward ? form.ward + ', ' : ''}${form.district || 'Quận 1'}, ${form.province}`,
        district: form.district || 'Quận 1',
        city: form.province || 'TP. Hồ Chí Minh',
        latitude: form.latitude || 10.7769,
        longitude: form.longitude || 106.7009,
        bedrooms: parseInt(form.bedrooms) || 1,
        bathrooms: parseInt(form.bathrooms) || 1,
        images: imageUrls.length > 0 ? imageUrls : [],
      })

      setSubmitted(true)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Lỗi tạo tin đăng. Vui lòng kiểm tra lại.'
      setError(Array.isArray(msg) ? msg.join('; ') : msg)
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100">
          <CheckCircle className="h-10 w-10 text-emerald-600" />
        </div>
        <h1 className="mt-6 text-2xl font-bold text-slate-900">Đã gửi kiểm duyệt</h1>
        <p className="mt-2 text-slate-500">
          Tin đăng &quot;{form.title || 'Bất động sản mới'}&quot; đang chờ admin duyệt. Bạn sẽ được thông báo trong vòng 24 giờ.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (onSuccess) onSuccess();
              else navigate(BROKER_ROUTES.properties);
            }}
            className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Tin đăng của tôi
          </button>
          <button
            type="button"
            onClick={() => { setSubmitted(false); setStep(1); setForm(INITIAL_WIZARD_FORM) }}
            className="rounded-xl border border-slate-200 px-6 py-2.5 text-sm font-medium hover:bg-slate-50"
          >
            Thêm tin khác
          </button>
        </div>
      </div>
    )
  }

  const districts = DISTRICTS[form.province] ?? []
  const wards = WARDS[form.province]?.[form.district] ?? []

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Đăng tin mới</h1>
        <p className="text-slate-500">Hoàn thành các bước — tin đăng sẽ được kiểm duyệt trước khi hiển thị</p>
      </div>

      <PropertyWizardProgress currentStep={step} />

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {/* Step 1 — General Info */}
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="font-bold text-slate-900">Bước 1: Thông tin chung</h2>
            <div>
              <label className="text-sm font-medium text-slate-700">Tiêu đề *</label>
              <input
                value={form.title}
                onChange={(e) => patch({ title: e.target.value })}
                placeholder="VD: Căn hộ 2PN cao cấp view sông"
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Mô tả *</label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => patch({ description: e.target.value })}
                placeholder="Mô tả bất động sản, tiện ích và điểm nổi bật..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-sm font-medium text-slate-700">Loại tin *</label>
                <select
                  value={form.transactionType}
                  onChange={(e) => patch({ transactionType: e.target.value as ListingWizardForm['transactionType'] })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                >
                  <option value="sale">Bán</option>
                  <option value="rent">Cho thuê</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Loại hình *</label>
                <select
                  value={form.category}
                  onChange={(e) => patch({ category: e.target.value as PropertyType })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{propertyTypeLabels[c]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Giá (VND) *</label>
                <input
                  type="number"
                  value={form.price}
                  onChange={(e) => patch({ price: e.target.value })}
                  placeholder={form.transactionType === 'rent' ? '25000000' : '5000000000'}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Diện tích (m²) *</label>
                <input
                  type="number"
                  value={form.area}
                  onChange={(e) => patch({ area: e.target.value })}
                  placeholder="85"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 2 — Location */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-slate-900">Bước 2: Vị trí bất động sản</h2>
                <p className="text-xs text-slate-500">
                  Chọn khu vực hành chính và ghim tọa độ vị trí chính xác trên bản đồ số
                </p>
              </div>

              {geocodingArea && (
                <div className="flex items-center gap-1.5 rounded-xl bg-brand-50 border border-brand-200 px-3 py-1 text-xs font-semibold text-brand-700 animate-pulse">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Đang tự động định vị khu vực trên bản đồ...</span>
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="text-sm font-medium text-slate-700">Tỉnh/Thành phố *</label>
                <select
                  value={form.province}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm bg-white outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                >
                  <option value="">Chọn Tỉnh/Thành phố</option>
                  {PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  {form.province && !PROVINCES.includes(form.province) && (
                    <option value={form.province}>{form.province}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Quận/Huyện *</label>
                <select
                  value={form.district}
                  disabled={!form.province}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm bg-white disabled:opacity-50 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                >
                  <option value="">Chọn quận/huyện</option>
                  {districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                  {form.district && !districts.includes(form.district) && (
                    <option value={form.district}>{form.district}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Phường/Xã *</label>
                <select
                  value={form.ward}
                  disabled={!form.district}
                  onChange={(e) => handleWardChange(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm bg-white disabled:opacity-50 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                >
                  <option value="">Chọn phường/xã</option>
                  {wards.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                  {form.ward && !wards.includes(form.ward) && (
                    <option value={form.ward}>{form.ward}</option>
                  )}
                </select>
              </div>
            </div>

            <MapPinPicker
              latitude={form.latitude}
              longitude={form.longitude}
              streetAddress={form.street}
              province={form.province}
              district={form.district}
              ward={form.ward}
              onChange={(lat, lng) => patch({ latitude: lat, longitude: lng })}
              onStreetAddressChange={(address) => patch({ street: address })}
              onAutoMatchedLocation={(matched) => {
                const matchedProv = matchProvince(matched.province || '', matched.displayName || '');
                const effectiveProv = matchedProv || form.province;
                const matchedDist = matchDistrict(matched.district || '', effectiveProv, matched.displayName || '');
                const effectiveDist = matchedDist || form.district;
                const matchedWard = matchWard(matched.ward || '', effectiveProv, effectiveDist);

                const updates: Partial<ListingWizardForm> = {};
                if (matchedProv && matchedProv !== form.province) {
                  updates.province = matchedProv;
                }
                if (matchedDist && matchedDist !== form.district) {
                  updates.district = matchedDist;
                }
                if (matchedWard && matchedWard !== form.ward) {
                  updates.ward = matchedWard;
                }
                if (matched.street && matched.street !== form.street) {
                  updates.street = matched.street;
                }

                if (Object.keys(updates).length > 0) {
                  patch(updates);
                }
              }}
            />
          </div>
        )}

        {/* Step 3 — Media */}
        {step === 3 && (
          <div className="space-y-4">
            <h2 className="font-bold text-slate-900">Bước 3: Tải media</h2>
            <MediaUploadZone files={form.media} onChange={(media) => patch({ media })} />
          </div>
        )}

        {/* Step 4 — Legal & Details */}
        {step === 4 && (
          <div className="space-y-4">
            <h2 className="font-bold text-slate-900">Bước 4: Pháp lý & Chi tiết</h2>
            <div>
              <label className="text-sm font-medium text-slate-700">Loại giấy tờ pháp lý *</label>
              <select
                value={form.legalStatus}
                onChange={(e) => patch({ legalStatus: e.target.value as ListingWizardForm['legalStatus'] })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              >
                {LEGAL_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="text-sm font-medium text-slate-700">Số tầng</label>
                <input
                  type="number"
                  value={form.floors}
                  onChange={(e) => patch({ floors: e.target.value })}
                  placeholder="4"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Phòng ngủ</label>
                <input
                  type="number"
                  value={form.bedrooms}
                  onChange={(e) => patch({ bedrooms: e.target.value })}
                  placeholder="2"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Phòng tắm</label>
                <input
                  type="number"
                  value={form.bathrooms}
                  onChange={(e) => patch({ bathrooms: e.target.value })}
                  placeholder="2"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-sm font-medium text-slate-700">Hướng nhà</label>
                <select
                  value={form.direction}
                  onChange={(e) => patch({ direction: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                >
                  {DIRECTIONS.map((d) => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700">Tình trạng nội thất</label>
                <select
                  value={form.furniture}
                  onChange={(e) => patch({ furniture: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                >
                  {FURNITURE_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>{f.label}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Step 5 — Review */}
        {step === 5 && (
          <div className="space-y-4">
            <h2 className="font-bold text-slate-900">Bước 5: Xem lại & Gửi</h2>
            <article className="overflow-hidden rounded-2xl border border-slate-200">
              <div className="aspect-[16/9] bg-slate-100">
                {form.media[0] ? (
                  form.media[0].type === 'video' ? (
                    <div className="flex h-full items-center justify-center bg-slate-800 text-white">Ảnh bìa video</div>
                  ) : (
                    <img src={form.media[0].url} alt="" className="h-full w-full object-cover" />
                  )
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">Chưa tải media</div>
                )}
              </div>
              <div className="p-5">
                <div className="flex flex-wrap gap-2">
                  <Badge className="bg-emerald-100 text-emerald-700">{transactionLabels[form.transactionType]}</Badge>
                  <Badge className="bg-slate-100 text-slate-600">{propertyTypeLabels[form.category]}</Badge>
                  <Badge className="bg-slate-100 text-slate-600">{legalLabels[form.legalStatus]}</Badge>
                </div>
                <h3 className="mt-3 text-xl font-bold text-slate-900">{form.title || 'Tin đăng chưa đặt tên'}</h3>
                <p className="mt-1 text-lg font-bold text-emerald-700">
                  {form.price
                    ? formatPrice(Number(form.price), form.transactionType)
                    : '—'}
                </p>
                <p className="mt-2 text-sm text-slate-500">
                  {[form.street, form.ward, form.district, form.province].filter(Boolean).join(', ') || 'Chưa nhập địa chỉ'}
                </p>
                <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-600">
                  {form.area && <span>{form.area} m²</span>}
                  {form.bedrooms && <span>{form.bedrooms} phòng ngủ</span>}
                  {form.bathrooms && <span>{form.bathrooms} phòng tắm</span>}
                  {form.floors && <span>{form.floors} tầng</span>}
                </div>
                {form.description && (
                  <p className="mt-3 line-clamp-3 text-sm text-slate-600">{form.description}</p>
                )}
                <p className="mt-2 text-xs text-slate-400">
                  GPS: {form.latitude.toFixed(4)}, {form.longitude.toFixed(4)} · {form.media.length} tệp media
                </p>
              </div>
            </article>
            {error && (
              <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700 border border-red-200">
                <p className="font-semibold">
                  {error.toLowerCase().includes('unauthorized')
                    ? 'Phiên đăng nhập đã hết hạn hoặc chưa đăng nhập tài khoản môi giới.'
                    : error}
                </p>
                {error.toLowerCase().includes('unauthorized') && (
                  <div className="mt-3 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        localStorage.removeItem('token');
                        localStorage.removeItem('refreshToken');
                        localStorage.removeItem('user');
                        window.location.href = '/client/ca-nhan';
                      }}
                      className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 transition shadow-sm"
                    >
                      Đăng nhập lại ngay
                    </button>
                    <span className="text-xs text-slate-500">
                      (Dùng tài khoản: <strong>vanbao@bdspro.vn</strong> / <strong>123456</strong>)
                    </span>
                  </div>
                )}
              </div>
            )}
            <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
              Sau khi gửi, tin đăng sẽ ở trạng thái <strong>Chờ kiểm duyệt</strong>. Admin thường duyệt trong vòng 24 giờ.
            </div>
          </div>
        )}

        {/* Step Validation Error Notification Banner */}
        {stepError && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-800 shadow-sm animate-pulse">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{stepError}</span>
          </div>
        )}

        {/* Navigation */}
        <div className="mt-6 flex justify-between border-t border-slate-100 pt-6">
          {step > 1 ? (
            <button type="button" onClick={prevStep} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50">
              Quay lại
            </button>
          ) : (
            <button type="button" onClick={() => navigate(BROKER_ROUTES.properties)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50">
              Hủy
            </button>
          )}
          {step < 5 ? (
            <button type="button" onClick={nextStep} className="rounded-xl bg-emerald-600 px-6 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition shadow-sm">
              Tiếp tục
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-sm"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Gửi kiểm duyệt
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
