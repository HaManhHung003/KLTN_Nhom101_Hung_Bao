import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Calendar,
  Check,
  Edit,
  Eye,
  Heart,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
  Shield,
  X,
} from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { DepositModal } from '@/components/common/DepositModal'
import { RealMap } from '@/components/common/RealMap'
import { useAuth } from '@/context/AuthContext'
import { propertyService } from '@/services/property.service'
import { transactionService } from '@/services/transaction.service'
import {
  formatPrice,
  legalLabels,
  propertyTypeLabels,
  statusColors,
  statusLabels,
  transactionLabels,
} from '@/utils/format'
import type { Property, UserRole } from '@/types'

interface PropertyDetailViewProps {
  role: UserRole
  basePath: string
}

export function PropertyDetailView({ role, basePath }: PropertyDetailViewProps) {
  const { id } = useParams()
  const { user } = useAuth()
  const [property, setProperty] = useState<Property | null>(null)
  const [loading, setLoading] = useState(true)
  const [moderating, setModerating] = useState(false)
  const [showDeposit, setShowDeposit] = useState(false)
  const [isDeposited, setIsDeposited] = useState(false)
  const [activeImage, setActiveImage] = useState(0)

  useEffect(() => {
    if (!id) return
    setLoading(true)
    setIsDeposited(false)
    Promise.all([
      propertyService.getDetail(id),
      transactionService.checkPaymentStatus(id).catch(() => ({ alreadyDeposited: false })),
    ])
      .then(([data, depositStatus]) => {
        setProperty(data)
        setIsDeposited(Boolean(depositStatus?.alreadyDeposited || data.status === 'sold'))
        setActiveImage(0)
      })
      .catch(() => setProperty(null))
      .finally(() => setLoading(false))
  }, [id])

  const handleModerate = async (status: 'active' | 'rejected') => {
    if (!property || moderating) return
    const reason =
      status === 'rejected'
        ? window.prompt('Nhập lý do từ chối tin đăng:', 'Thông tin hoặc hình ảnh chưa đầy đủ') || undefined
        : undefined
    if (status === 'rejected' && reason === undefined) return

    setModerating(true)
    try {
      const updated = await propertyService.moderateProperty(property.id, status, reason)
      setProperty((prev) => (prev ? { ...prev, ...updated, status } : updated))
    } catch (err: any) {
      alert(err?.message || 'Không thể cập nhật trạng thái tin đăng.')
    } finally {
      setModerating(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" />
        Đang tải chi tiết bất động sản...
      </div>
    )
  }

  if (!property) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <p className="text-lg font-bold text-slate-900">Không tìm thấy tin bất động sản</p>
        <p className="mt-1 text-sm text-slate-500">Tin đăng có thể đã bị xóa hoặc đường dẫn không hợp lệ.</p>
        <Link
          to={role === 'admin' ? '/admin/properties' : role === 'agent' ? '/broker/properties' : '/client/tim-kiem'}
          className="mt-4 inline-flex rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Quay lại danh sách
        </Link>
      </div>
    )
  }

  const isOwner = Boolean(user?.id && property.ownerId === user.id)
  const chatPath =
    role === 'buyer' ? '/client/chat' : role === 'agent' ? '/broker/khach-hang?tab=hop-thu' : '/admin/van-hanh?tab=chat'
  const appointmentsPath =
    role === 'buyer' ? '/client/hoat-dong?tab=lich-hen' : role === 'agent' ? '/broker/bookings' : '/admin/van-hanh?tab=lich-hen'
  const images =
    property.images && property.images.length > 0
      ? property.images
      : ['https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=900']
  const ownerName = property.ownerName || 'Môi giới BDS Pro'

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6">
        {role === 'admin' && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-violet-200 bg-violet-50 p-4">
            <span className="text-sm font-medium text-violet-800">
              Chế độ kiểm duyệt Admin · Trạng thái hiện tại:{' '}
              <strong>{statusLabels[property.status] || property.status}</strong>
            </span>
            <button
              type="button"
              disabled={moderating || property.status === 'active'}
              onClick={() => handleModerate('active')}
              className="ml-auto inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" /> Duyệt tin
            </button>
            <button
              type="button"
              disabled={moderating || property.status === 'rejected'}
              onClick={() => handleModerate('rejected')}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" /> Từ chối
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="overflow-hidden rounded-2xl shadow-md bg-slate-100">
              <img src={images[activeImage] || images[0]} alt={property.title} className="aspect-video w-full object-cover" />
            </div>
            {images.length > 1 && (
              <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {images.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setActiveImage(idx)}
                    className={`h-20 w-28 shrink-0 overflow-hidden rounded-lg ring-2 transition cursor-pointer ${
                      activeImage === idx ? 'ring-brand-600' : 'ring-slate-200 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap gap-2">
              <Badge className={statusColors[property.status]}>{statusLabels[property.status] || property.status}</Badge>
              {property.aiScore && role !== 'admin' && (
                <Badge className="bg-violet-100 text-violet-700">Điểm tin {property.aiScore}/100</Badge>
              )}
            </div>
            <p className="mt-3 text-2xl font-bold text-brand-700">
              {formatPrice(property.price, property.transactionType)}
            </p>
            <h1 className="mt-2 text-xl font-bold text-slate-900">{property.title}</h1>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge className="bg-brand-100 text-brand-700">{transactionLabels[property.transactionType]}</Badge>
              <Badge className="bg-slate-100 text-slate-600">{propertyTypeLabels[property.type]}</Badge>
              <Badge className="bg-slate-100 text-slate-600">{legalLabels[property.legalStatus]}</Badge>
            </div>
            <div className="mt-4 flex items-center gap-2 text-sm text-slate-500">
              <MapPin className="h-4 w-4 shrink-0" />
              {property.address}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="font-bold text-slate-900">{property.area}m²</p>
                <p className="text-slate-500">Diện tích</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="font-bold text-slate-900">{property.bedrooms ? `${property.bedrooms} PN` : '—'}</p>
                <p className="text-slate-500">Phòng ngủ</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="font-bold text-slate-900">{property.viewCount ?? 0}</p>
                <p className="text-slate-500">Lượt xem</p>
              </div>
            </div>

            {role === 'buyer' && (
              <div className="mt-6 space-y-2">
                <Link to={appointmentsPath} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 font-semibold text-white hover:bg-brand-700">
                  <Calendar className="h-4 w-4" /> Đặt lịch xem
                </Link>
                <button
                  type="button"
                  disabled={isDeposited}
                  onClick={() => !isDeposited && setShowDeposit(true)}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl border-2 py-3 font-semibold transition ${
                    isDeposited
                      ? 'border-amber-200 bg-amber-50 text-amber-800 cursor-not-allowed'
                      : 'border-brand-600 text-brand-600 hover:bg-brand-50 cursor-pointer'
                  }`}
                >
                  {isDeposited ? (
                    <>
                      <Lock className="h-4 w-4" /> Đã có khách đặt cọc
                    </>
                  ) : (
                    <>
                      <Shield className="h-4 w-4" /> Đặt cọc online
                    </>
                  )}
                </button>
                <div className="flex gap-2">
                  <Link to={chatPath} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-medium hover:bg-slate-50">
                    <MessageCircle className="h-4 w-4" /> Chat môi giới
                  </Link>
                  <button type="button" className="rounded-xl border border-slate-200 p-2.5 hover:bg-red-50 hover:text-red-500">
                    <Heart className="h-4 w-4" />
                  </button>
                  <button type="button" className="rounded-xl border border-slate-200 p-2.5 hover:bg-slate-50">
                    <Share2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {role === 'agent' && (
              <div className="mt-6 space-y-2">
                {isOwner ? (
                  <>
                    <Link to={`${basePath}/properties/${property.id}/edit`} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 font-semibold text-white hover:bg-brand-700">
                      <Edit className="h-4 w-4" /> Sửa tin đăng
                    </Link>
                    <Link to={`${basePath}/phan-tich`} className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-3 font-medium hover:bg-slate-50">
                      <Eye className="h-4 w-4" /> Xem thống kê tin
                    </Link>
                  </>
                ) : (
                  <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                    Xem thị trường — tin của {ownerName}
                  </p>
                )}
                <Link to={chatPath} className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-medium hover:bg-slate-50">
                  <MessageCircle className="h-4 w-4" /> Liên hệ / Chat
                </Link>
              </div>
            )}

            {role === 'admin' && (
              <div className="mt-6 space-y-2 text-sm text-slate-600">
                <p><strong>Chủ tin:</strong> {ownerName}</p>
                <p><strong>Ngày đăng:</strong> {property.createdAt ? new Date(property.createdAt).toLocaleDateString('vi-VN') : '—'}</p>
                <p><strong>Yêu thích:</strong> {property.favoriteCount ?? 0} · <strong>Lượt xem:</strong> {property.viewCount ?? 0}</p>
                <Link to="/admin/van-hanh?tab=chat" className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-medium hover:bg-slate-50">
                  <Eye className="h-4 w-4" /> Giám sát vận hành
                </Link>
              </div>
            )}

            <div className="mt-6 flex items-center gap-3 border-t border-slate-100 pt-4">
              <img
                src={`https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(ownerName)}`}
                alt={ownerName}
                className="h-10 w-10 rounded-full ring-2 ring-brand-100 object-cover"
              />
              <div>
                <p className="font-semibold text-slate-900">{ownerName}</p>
                <p className="text-sm text-slate-500">Môi giới · Đã xác minh</p>
              </div>
              {role === 'buyer' && (
                <button type="button" className="ml-auto rounded-xl bg-brand-50 p-2.5 hover:bg-brand-100">
                  <Phone className="h-4 w-4 text-brand-600" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="font-bold text-slate-900">Mô tả chi tiết</h2>
            <p className="mt-3 whitespace-pre-line leading-relaxed text-slate-600">{property.description}</p>
            {property.amenities && property.amenities.length > 0 && (
              <>
                <h3 className="mt-6 font-bold text-slate-900">Tiện ích xung quanh</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {property.amenities.map((a) => (
                    <Badge key={a} className="bg-slate-100 text-slate-600">{a}</Badge>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-3 font-bold text-slate-900">Vị trí trên bản đồ</h2>
            <RealMap
              mode="display"
              center={[Number(property.latitude) || 10.7769, Number(property.longitude) || 106.7009]}
              zoom={15}
              height="280px"
              properties={[property]}
              selectedPropertyId={property.id}
            />
            <p className="mt-2 text-xs text-slate-400">
              GPS: {Number(property.latitude || 0).toFixed(5)}, {Number(property.longitude || 0).toFixed(5)}
            </p>
          </div>
        </div>
      </div>

      {showDeposit && (
        <DepositModal
          property={property}
          onClose={() => setShowDeposit(false)}
          onSuccess={() => setIsDeposited(true)}
        />
      )}
    </>
  )
}
