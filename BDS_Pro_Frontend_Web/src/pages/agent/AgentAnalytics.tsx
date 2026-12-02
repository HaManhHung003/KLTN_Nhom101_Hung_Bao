import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Eye, Heart, Loader2, MessageSquare } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { propertyService } from '@/services/property.service'
import { chatService } from '@/services/chat.service'
import { formatPrice } from '@/utils/format'
import type { Property } from '@/types'

export function AgentAnalytics() {
  const [listings, setListings] = useState<Property[]>([])
  const [leadCount, setLeadCount] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      propertyService.getMyProperties({ limit: 100 }),
      chatService.getConversations(),
    ])
      .then(([propRes, convs]) => {
        setListings(propRes.data || [])
        setLeadCount(convs.length)
      })
      .finally(() => setLoading(false))
  }, [])

  const activeListings = listings
    .filter((p) => p.status === 'active')
    .sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0))

  const totalViews = listings.reduce((s, p) => s + (p.viewCount ?? 0), 0)
  const totalFavorites = listings.reduce((s, p) => s + (p.favoriteCount ?? 0), 0)

  const chartData = (activeListings.length > 0 ? activeListings : listings)
    .slice(0, 7)
    .map((p, idx) => ({
      name: p.title.length > 16 ? `${p.title.slice(0, 16)}…` : p.title || `Tin #${idx + 1}`,
      views: p.viewCount ?? 0,
      favorites: p.favoriteCount ?? 0,
    }))

  if (loading) {
    return (
      <div className="flex min-h-[280px] items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-brand-600" />
        Đang tổng hợp số liệu hiệu suất...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Thống kê hiệu suất</h1>
        <p className="text-slate-500">Số liệu thời gian thực từ các tin đăng và khách hàng của bạn</p>
      </div>

      {/* KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Tổng tin đăng</span>
            <Building2 className="h-4 w-4 text-brand-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{listings.length}</p>
          <p className="mt-0.5 text-xs text-emerald-600 font-medium">{activeListings.length} tin đang hiển thị</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Tổng lượt xem</span>
            <Eye className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalViews.toLocaleString('vi-VN')}</p>
          <p className="mt-0.5 text-xs text-slate-500">Trên toàn bộ tin đã đăng</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Lượt lưu yêu thích</span>
            <Heart className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{totalFavorites.toLocaleString('vi-VN')}</p>
          <p className="mt-0.5 text-xs text-slate-500">Khách quan tâm lưu tin</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Khách hàng / Lead</span>
            <MessageSquare className="h-4 w-4 text-violet-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{leadCount}</p>
          <p className="mt-0.5 text-xs text-slate-500">Cuộc hội thoại trực tiếp</p>
        </div>
      </div>

      {/* Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-slate-900">Hiệu suất lượt xem & yêu thích theo tin đăng</h2>
        {chartData.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Chưa có tin đăng nào để hiển thị biểu đồ.
          </div>
        ) : (
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="views" fill="#059669" name="Lượt xem" radius={[6, 6, 0, 0]} />
                <Bar dataKey="favorites" fill="#7c3aed" name="Yêu thích" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Top listings */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-slate-900">Top tin hiệu quả</h2>
        {listings.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            Bạn chưa có tin đăng nào.{' '}
            <Link to="/broker/properties/create" className="font-semibold text-brand-600 hover:underline">
              Đăng tin ngay →
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {(activeListings.length > 0 ? activeListings : listings).slice(0, 6).map((p, i) => (
              <Link
                key={p.id}
                to={`/broker/property/${p.id}`}
                className="flex items-center gap-4 rounded-xl bg-slate-50 p-4 hover:bg-slate-100/80 transition"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                  {i + 1}
                </span>
                <img
                  src={p.images?.[0] || 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=200'}
                  alt=""
                  className="h-12 w-16 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900 line-clamp-1">{p.title}</p>
                  <p className="text-sm text-brand-600">{formatPrice(p.price, p.transactionType)}</p>
                </div>
                <div className="text-right text-sm shrink-0">
                  <p className="font-bold text-slate-900">{p.viewCount ?? 0} lượt xem</p>
                  <p className="text-slate-500">{p.favoriteCount ?? 0} yêu thích</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
