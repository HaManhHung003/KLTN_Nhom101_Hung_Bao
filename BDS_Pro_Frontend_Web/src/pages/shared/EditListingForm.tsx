import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Loader2, MapPin, Trash2, Upload } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { propertyService } from '@/services/property.service'
import { uploadService } from '@/services/upload.service'
import { formatPrice, legalLabels, propertyTypeLabels, transactionLabels } from '@/utils/format'
import type { LegalStatus, Property, PropertyType, TransactionType } from '@/types'

export function EditListingForm({ role }: { role: 'agent' | 'admin' }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [type, setType] = useState<PropertyType>('apartment')
  const [transactionType, setTransactionType] = useState<TransactionType>('sale')
  const [price, setPrice] = useState('')
  const [area, setArea] = useState('')
  const [bedrooms, setBedrooms] = useState('')
  const [bathrooms, setBathrooms] = useState('')
  const [legalStatus, setLegalStatus] = useState<LegalStatus>('so_hong')
  const [address, setAddress] = useState('')
  const [district, setDistrict] = useState('')
  const [city, setCity] = useState('')
  const [latitude, setLatitude] = useState(10.7769)
  const [longitude, setLongitude] = useState(106.7009)
  const [description, setDescription] = useState('')
  const [images, setImages] = useState<string[]>([])

  useEffect(() => {
    if (!id) {
      setError('Không tìm thấy mã tin đăng.')
      setLoading(false)
      return
    }

    setLoading(true)
    propertyService
      .getDetail(id)
      .then((p: Property) => {
        setTitle(p.title || '')
        setType(p.type || 'apartment')
        setTransactionType(p.transactionType || 'sale')
        setPrice(String(p.price ?? ''))
        setArea(String(p.area ?? ''))
        setBedrooms(String(p.bedrooms ?? 0))
        setBathrooms(String(p.bathrooms ?? 0))
        setLegalStatus((p.legalStatus as LegalStatus) || 'so_hong')
        setAddress(p.address || '')
        setDistrict(p.district || '')
        setCity(p.city || '')
        setLatitude(Number(p.latitude) || 10.7769)
        setLongitude(Number(p.longitude) || 106.7009)
        setDescription(p.description || '')
        setImages(Array.isArray(p.images) ? p.images : [])
      })
      .catch((err: any) => {
        setError(err?.message || 'Không thể tải thông tin tin đăng từ máy chủ.')
      })
      .finally(() => setLoading(false))
  }, [id])

  const handleUploadImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return

    setUploading(true)
    setError(null)
    try {
      const uploaded = await uploadService.uploadMultipleImages(files, 'bdspro/properties')
      setImages((prev) => [...prev, ...uploaded.map((u) => u.url).filter(Boolean)])
    } catch (err: any) {
      setError(err?.message || 'Tải ảnh lên thất bại.')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleSave = async (resubmit = false) => {
    if (!id) return
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề tin đăng.')
      return
    }
    const priceNum = Number(price)
    const areaNum = Number(area)
    if (!priceNum || priceNum <= 0 || !areaNum || areaNum <= 0) {
      setError('Giá và diện tích phải lớn hơn 0.')
      return
    }

    setSaving(true)
    setError(null)
    setSuccess(null)
    try {
      await propertyService.updateProperty(id, {
        title: title.trim(),
        type,
        transactionType,
        price: priceNum,
        area: areaNum,
        bedrooms: Number(bedrooms) || 0,
        bathrooms: Number(bathrooms) || 0,
        legalStatus,
        address: address.trim(),
        district: district.trim() || 'Quận 1',
        city: city.trim() || 'TP. Hồ Chí Minh',
        latitude,
        longitude,
        description: description.trim(),
        images,
      })

      if (resubmit) {
        await propertyService.submitProperty(id)
        setSuccess('Đã lưu thay đổi và gửi tin đăng kiểm duyệt lại thành công!')
      } else {
        setSuccess('Đã lưu thay đổi tin đăng thành công!')
      }

      setTimeout(() => {
        navigate(role === 'admin' ? '/admin/properties' : '/broker/properties')
      }, 900)
    } catch (err: any) {
      setError(err?.message || 'Không thể lưu thay đổi tin đăng.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" />
        Đang tải thông tin tin đăng...
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Sửa tin BĐS"
        description={`Cập nhật thông tin tin đăng · ${
          Number(price) > 0 ? formatPrice(Number(price), transactionType) : 'Chưa nhập giá'
        }`}
      />

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700">Tiêu đề tin *</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-slate-700">Loại BĐS</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as PropertyType)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm"
              >
                {Object.entries(propertyTypeLabels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Hình thức</label>
              <select
                value={transactionType}
                onChange={(e) => setTransactionType(e.target.value as TransactionType)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm"
              >
                {Object.entries(transactionLabels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Giá (VND) *</label>
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Diện tích (m²) *</label>
              <input
                type="number"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Phòng ngủ</label>
              <input
                type="number"
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Phòng tắm (WC)</label>
              <input
                type="number"
                value={bathrooms}
                onChange={(e) => setBathrooms(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="text-sm font-medium text-slate-700">Tỉnh/Thành phố</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Quận/Huyện</label>
              <input
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700">Pháp lý</label>
              <select
                value={legalStatus}
                onChange={(e) => setLegalStatus(e.target.value as LegalStatus)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm"
              >
                {Object.entries(legalLabels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">Địa chỉ</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <MapPin className="h-4 w-4 text-brand-600 shrink-0" />
            <span>
              Tọa độ hiện tại: <strong>{latitude.toFixed(6)}, {longitude.toFixed(6)}</strong>
            </span>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">Mô tả</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
            />
          </div>

          {/* Hình ảnh */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-700">
                Hình ảnh BĐS ({images.length})
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleUploadImages}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-brand-50 hover:text-brand-700 transition cursor-pointer"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{uploading ? 'Đang tải...' : 'Thêm ảnh mới'}</span>
              </button>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {images.map((img, idx) => (
                  <div key={`${img}-${idx}`} className="group relative aspect-video overflow-hidden rounded-xl border border-slate-200">
                    <img src={img} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute right-1.5 top-1.5 rounded-full bg-black/65 p-1 text-white opacity-90 hover:bg-red-600 transition cursor-pointer"
                      title="Xóa ảnh"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            disabled={saving}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          {role === 'agent' && (
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={saving || uploading}
              className="rounded-xl border border-amber-300 px-4 py-2 text-sm font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-50 cursor-pointer"
            >
              Gửi duyệt lại
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSave(false)}
            disabled={saving || uploading}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 cursor-pointer"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
