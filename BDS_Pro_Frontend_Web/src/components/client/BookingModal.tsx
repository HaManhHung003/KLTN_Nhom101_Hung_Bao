import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Calendar, Check, Clock, Loader2, Lock, MessageSquare, User, Video, X } from 'lucide-react'
import type { Property } from '@/types'
import { appointmentService } from '@/services/appointment.service'
import { formatPrice } from '@/utils/format'

type TourType = 'in_person' | 'video'

interface BookingModalProps {
  property: Property
  onClose: () => void
}

function getLocalDateString(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseTimeToMinutes(hhmm: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim())
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return h * 60 + m
}

export function BookingModal({ property, onClose }: BookingModalProps) {
  const [date, setDate] = useState(() => getLocalDateString())
  const [time, setTime] = useState('')
  const [tourType, setTourType] = useState<TourType>('in_person')
  const [note, setNote] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [bookedSlots, setBookedSlots] = useState<string[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [nowTick, setNowTick] = useState(() => Date.now())
  const [error, setError] = useState<string | null>(null)

  const minDate = getLocalDateString(new Date(nowTick))

  // Cập nhật thời gian thực mỗi 30 giây để tự khóa nút nếu thời gian đã trôi qua
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!date || !property.ownerId) {
      setBookedSlots([])
      return
    }
    let mounted = true
    setLoadingSlots(true)
    appointmentService
      .getAgentBookedSlots(property.ownerId, date)
      .then((slots) => {
        if (!mounted) return
        setBookedSlots(slots)
      })
      .catch(() => {
        if (mounted) setBookedSlots([])
      })
      .finally(() => {
        if (mounted) setLoadingSlots(false)
      })
    return () => {
      mounted = false
    }
  }, [date, property.ownerId])

  const timeValidation = useMemo(() => {
    if (!date) return { valid: false, reason: null as string | null }
    const now = new Date(nowTick)
    const todayStr = getLocalDateString(now)
    const nowMinutes = now.getHours() * 60 + now.getMinutes()

    if (date < todayStr) {
      return { valid: false, reason: 'Không thể chọn ngày trong quá khứ.' }
    }
    if (!time) {
      if (date === todayStr && nowMinutes >= 18 * 60) {
        return {
          valid: false,
          reason: 'Đã quá khung giờ đặt lịch hôm nay (08:00 – 18:00). Vui lòng chọn ngày mai.',
        }
      }
      return { valid: false, reason: null }
    }

    const selectedMinutes = parseTimeToMinutes(time)
    if (selectedMinutes === null) {
      return { valid: false, reason: 'Định dạng giờ không hợp lệ.' }
    }

    if (selectedMinutes < 8 * 60 || selectedMinutes > 18 * 60) {
      return {
        valid: false,
        reason: 'Chỉ cho phép đặt lịch trong khung giờ từ 08:00 đến 18:00.',
      }
    }

    if (date === todayStr && selectedMinutes <= nowMinutes) {
      const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      return {
        valid: false,
        reason: `Giờ ${time} đã qua thời gian thực (${currentHHMM}). Vui lòng chọn giờ sau hiện tại.`,
      }
    }

    const conflictedSlot = bookedSlots.find((slot) => {
      const slotMins = parseTimeToMinutes(slot)
      if (slotMins === null) return slot === time
      return Math.abs(slotMins - selectedMinutes) < 30
    })

    if (conflictedSlot) {
      return {
        valid: false,
        reason: `Môi giới đã có lịch hẹn lúc ${conflictedSlot} (cần chọn cách tối thiểu 30 phút).`,
      }
    }

    return { valid: true, reason: null }
  }, [date, time, bookedSlots, nowTick])

  const minTimeForInput = useMemo(() => {
    const now = new Date(nowTick)
    const todayStr = getLocalDateString(now)
    if (date !== todayStr) return '08:00'
    const nextMins = Math.max(8 * 60, now.getHours() * 60 + now.getMinutes() + 1)
    if (nextMins > 18 * 60) return '18:00'
    const h = String(Math.floor(nextMins / 60)).padStart(2, '0')
    const m = String(nextMins % 60).padStart(2, '0')
    return `${h}:${m}`
  }, [date, nowTick])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!date || !time || !timeValidation.valid || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await appointmentService.createAppointment({
        propertyId: property.id,
        agentId: property.ownerId,
        date,
        time,
        tourType,
        note: note.trim() || undefined,
      })
      setSubmitted(true)
    } catch (err: any) {
      setError(err?.message || 'Không thể gửi yêu cầu đặt lịch. Vui lòng đăng nhập và thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto animate-fade-in rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-sky-600" />
            <h2 className="text-sm font-bold text-slate-900">Đặt lịch xem nhà</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4 text-slate-400" />
          </button>
        </div>

        {submitted ? (
          <div className="p-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
              <Check className="h-7 w-7 text-emerald-600" />
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-900">Đã gửi yêu cầu xem nhà!</h3>
            <p className="mt-1.5 text-xs text-slate-500">
              {property.ownerName} sẽ xác nhận lịch {tourType === 'video' ? 'gọi video' : 'xem trực tiếp'} vào{' '}
              <strong className="text-slate-700">{date}</strong> lúc{' '}
              <strong className="text-slate-700">{time}</strong>.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 rounded-xl bg-sky-600 px-6 py-2 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
            >
              Hoàn tất
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 p-4">
            <div className="rounded-xl bg-slate-50 px-3.5 py-2.5">
              <p className="line-clamp-1 text-xs font-semibold text-slate-900">{property.title}</p>
              <p className="mt-0.5 text-xs font-bold text-sky-700">
                {formatPrice(property.price, property.transactionType)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tour-date" className="text-xs font-medium text-slate-700">
                  Ngày mong muốn
                </label>
                <input
                  id="tour-date"
                  type="date"
                  required
                  min={minDate}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value)
                    setError(null)
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>

              <div>
                <label htmlFor="tour-time" className="flex items-center gap-1 text-xs font-medium text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-sky-600" />
                  Giờ xem (08:00 – 18:00)
                </label>
                <input
                  id="tour-time"
                  type="time"
                  required
                  min={minTimeForInput}
                  max="18:00"
                  value={time}
                  onChange={(e) => {
                    setTime(e.target.value)
                    setError(null)
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
              </div>
            </div>

            {/* Hiển thị lịch đã kín của môi giới trong ngày đã chọn */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px]">
              {loadingSlots ? (
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Loader2 className="h-3 w-3 animate-spin" /> Đang kiểm tra lịch môi giới...
                </span>
              ) : bookedSlots.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                    <Lock className="h-3 w-3" /> Môi giới đã có lịch:
                  </span>
                  {bookedSlots.map((slot) => (
                    <span
                      key={slot}
                      className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800 line-through"
                    >
                      {slot}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-emerald-700 font-medium">
                  ✓ Môi giới đang trống lịch trong khung 08:00 – 18:00 ngày này.
                </span>
              )}
            </div>

            {timeValidation.reason && (
              <div className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                <span>{timeValidation.reason}</span>
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-700">Hình thức xem</label>
              <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                {(
                  [
                    { value: 'in_person' as const, label: 'Xem trực tiếp', icon: User },
                    { value: 'video' as const, label: 'Gọi video', icon: Video },
                  ] as const
                ).map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTourType(value)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-xs font-medium transition cursor-pointer ${
                      tourType === value
                        ? 'border-sky-600 bg-sky-50 text-sky-700'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="tour-note" className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <MessageSquare className="h-3.5 w-3.5" />
                Ghi chú cho môi giới
              </label>
              <textarea
                id="tour-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Tôi muốn xem phòng ngủ chính và khu vực đậu xe..."
                className="mt-1 w-full resize-none rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={!date || !time || !timeValidation.valid || submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Đang gửi yêu cầu...' : 'Xác nhận đặt lịch'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
