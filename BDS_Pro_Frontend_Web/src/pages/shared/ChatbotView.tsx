import { useEffect, useRef, useState } from 'react'
import {
  Bot,
  Crosshair,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { PropertyCard } from '@/components/common/PropertyCard'
import { PageHeader } from '@/components/common/PageHeader'
import { AiListingDraftCard } from '@/components/chat/AiListingDraftCard'
import {
  AiChatEngine,
  type AiHistoryMessage,
  type AiPropertyDraft,
  type PropertyWithDistance,
} from '@/services/aiChat.service'
import { useUserLocation } from '@/context/LocationContext'
import { useAuth } from '@/context/AuthContext'
import { useVoiceAssistant } from '@/hooks/useVoiceAssistant'
import { BROKER_AI_QUICK_PROMPTS } from '@/types/chat'

interface ChatMessage {
  id: string
  role: 'bot' | 'user'
  content: string
  matchedProperties?: PropertyWithDistance[]
  draftProperty?: AiPropertyDraft | null
}

interface ChatbotViewProps {
  messages?: ChatMessage[]
  title: string
  description: string
  transferPath?: string
  transferLabel?: string
}

const CUSTOMER_QUICK_PROMPTS = [
  'Tìm căn hộ gần tôi dưới 2,5 tỷ',
  'So sánh 2 BĐS nổi bật nhất trên hệ thống',
  'Nhà phố cho thuê Quận 1 hoặc Bình Thạnh',
  'Căn hộ dưới 3 tỷ có sổ hồng riêng',
  'Tư vấn gói vay mua nhà và lãi suất ngân hàng',
]

export function ChatbotView({
  messages: initialMessages,
  title,
  description,
  transferPath,
  transferLabel = 'Chuyển sang môi giới thật',
}: ChatbotViewProps) {
  const { user } = useAuth()
  const isBroker = user?.role === 'agent' || user?.role === 'admin'

  const defaultWelcome: ChatMessage = {
    id: 'welcome-1',
    role: 'bot',
    content: isBroker
      ? 'Xin chào Môi giới! Tôi là Trợ lý AI BDS Pro 🤖.\nTôi có thể hỗ trợ bạn:\n• 📝 **Đăng tin BĐS tự động bằng chat hoặc giọng nói** (VD: "Đăng bán căn hộ 2PN 75m² tại Bình Thạnh giá 4,8 tỷ sổ hồng")\n• 📊 Tham khảo giá thị trường từ dữ liệu thật của sàn\n• 📍 Tra cứu BĐS theo vị trí GPS, so sánh giá & tư vấn pháp lý\n• 🎤 Nhấn nút Micro để ra lệnh bằng giọng nói tiếng Việt!'
      : 'Xin chào! Tôi là Trợ lý AI BDS Pro 🤖.\nTôi có thể hỗ trợ bạn:\n• 📍 **Tìm BĐS gần bạn nhất bằng GPS** (VD: "tìm căn hộ gần tôi dưới 2,5 tỷ")\n• ⚖️ Tra cứu & so sánh BĐS trực tiếp từ dữ liệu thật của hệ thống\n• 📋 Thẩm định pháp lý sổ hồng / sổ đỏ & quy trình đặt cọc Escrow\n• 🏦 Tính toán lãi suất và hạn mức vay ngân hàng\n• 🎤 Bấm Micro để hỏi bằng giọng nói tiếng Việt!',
  }

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(
    initialMessages && initialMessages.length > 0 ? initialMessages : [defaultWelcome],
  )
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [matchedProperties, setMatchedProperties] = useState<PropertyWithDistance[]>([])
  const [aiProvider, setAiProvider] = useState<'gemini' | 'fallback' | null>(null)
  const messagesBoxRef = useRef<HTMLDivElement>(null)

  const voice = useVoiceAssistant()

  // User GPS Geolocation State from Global Location Context
  const {
    userLocation,
    userAddress,
    isLocating,
    refreshLocation,
    setCustomLocation,
  } = useUserLocation()
  const locationLabel =
    userAddress ||
    (userLocation ? `Tọa độ [${userLocation.lat.toFixed(3)}, ${userLocation.lng.toFixed(3)}]` : null)

  // Load real properties on mount
  useEffect(() => {
    AiChatEngine.getRealProperties().then((list) => {
      if (list.length > 0) {
        setMatchedProperties(list.slice(0, 4))
      }
    })
  }, [])

  // Auto-scroll strictly inside messages box
  useEffect(() => {
    const el = messagesBoxRef.current
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    }
  }, [chatMessages, loading])

  // Geolocation trigger
  const requestUserLocation = async (): Promise<{ lat: number; lng: number }> => {
    if (userLocation) return userLocation
    const coords = await refreshLocation()
    return coords || { lat: 10.7769, lng: 106.7009 }
  }

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || inputValue).trim()
    if (!text || loading) return

    if (!textToSend) setInputValue('')
    voice.clearVoiceError()

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    }

    const historyPayload: AiHistoryMessage[] = chatMessages
      .filter((m) => m.id !== 'welcome-1')
      .slice(-8)
      .map((m) => ({
        role: m.role === 'bot' ? 'model' : 'user',
        content: m.content,
      }))

    setChatMessages((prev) => [...prev, userMsg])
    setLoading(true)

    try {
      const lower = text.toLowerCase()
      let currentCoords = userLocation

      if (
        !currentCoords &&
        (lower.includes('gần tôi') ||
          lower.includes('gần đây') ||
          lower.includes('quanh đây') ||
          lower.includes('quanh tôi') ||
          lower.includes('gần nhất'))
      ) {
        currentCoords = await requestUserLocation()
      }

      const res = await AiChatEngine.generateReply(text, currentCoords, historyPayload)
      if (res.provider) setAiProvider(res.provider)

      const botMsg: ChatMessage = {
        id: `b-${Date.now()}`,
        role: 'bot',
        content: res.reply,
        matchedProperties: res.matchedProperties,
        draftProperty: res.draftProperty ?? null,
      }

      setChatMessages((prev) => [...prev, botMsg])
      if (res.matchedProperties.length > 0) {
        setMatchedProperties(res.matchedProperties)
      }
      if (voice.autoSpeak) {
        voice.speak(res.reply)
      }
    } catch {
      const botMsg: ChatMessage = {
        id: `b-${Date.now()}`,
        role: 'bot',
        content:
          'Tôi đã tiếp nhận yêu cầu của bạn. Hãy thử hỏi về khoảng giá, khu vực hoặc chia sẻ vị trí GPS để tôi hỗ trợ ngay nhé!',
      }
      setChatMessages((prev) => [...prev, botMsg])
    } finally {
      setLoading(false)
    }
  }

  const quickPrompts = isBroker ? BROKER_AI_QUICK_PROMPTS : CUSTOMER_QUICK_PROMPTS

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={title} description={description} />

      <div className="rounded-3xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-700 p-6 text-white shadow-xl shadow-violet-500/10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="rounded-2xl bg-white/20 p-3 backdrop-blur-md">
              <Bot className="h-8 w-8 text-white" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-xl">Trợ lý AI BDS Pro Thông Minh</p>
                {aiProvider && (
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-sm">
                    {aiProvider === 'gemini' ? '✨ Gemini AI' : '⚡ Dữ liệu trực tiếp'}
                  </span>
                )}
              </div>
              <p className="text-sm text-violet-100">
                {isBroker
                  ? 'Hỗ trợ Môi giới đăng bài tự động · Định giá tham khảo · Điều khiển giọng nói 🎤'
                  : 'Truy vấn BĐS thật từ hệ thống · Định vị GPS · Hỏi đáp bằng giọng nói 🎤'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Auto-speak Voice Toggle */}
            {voice.isTtsSupported && (
              <button
                type="button"
                onClick={() => {
                  if (voice.isSpeaking) voice.stopSpeaking()
                  voice.setAutoSpeak((v) => !v)
                }}
                className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold backdrop-blur-md transition cursor-pointer ${
                  voice.autoSpeak
                    ? 'bg-emerald-400/30 text-white ring-1 ring-emerald-200/70'
                    : 'bg-white/15 text-violet-100 hover:bg-white/25'
                }`}
                title="Bật/tắt tự động đọc câu trả lời AI bằng giọng nói"
              >
                {voice.autoSpeak ? (
                  <Volume2 className="h-4 w-4 text-emerald-300" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
                <span>{voice.autoSpeak ? 'Đang bật loa AI' : 'Tự đọc trả lời'}</span>
              </button>
            )}

            {/* GPS Quick Button on Banner */}
            <button
              type="button"
              onClick={() => requestUserLocation()}
              disabled={isLocating}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-white/20 px-4 py-2 text-xs font-bold text-white backdrop-blur-md hover:bg-white/30 transition cursor-pointer"
            >
              {isLocating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Crosshair className="h-4 w-4 text-emerald-300" />
              )}
              <span>{locationLabel ? `🎯 ${locationLabel}` : 'Bật định vị GPS'}</span>
            </button>
          </div>
        </div>

        {/* Quick prompt chips */}
        <div className="mt-5 flex flex-wrap gap-2">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => handleSend(prompt)}
              className="rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/30 backdrop-blur-sm cursor-pointer"
            >
              {prompt.startsWith('Đăng') ? '📝 ' : '💬 '}
              {prompt}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {/* Active Location Indicator */}
        {locationLabel && (
          <div className="flex items-center justify-between border-b border-violet-100 bg-violet-50/60 px-5 py-2.5 text-xs text-violet-800 font-medium">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-violet-600" />
              <span>
                Đang kết nối GPS: <strong>{locationLabel}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCustomLocation(null, null)
              }}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold text-violet-600 hover:bg-violet-100 transition cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Tắt định vị</span>
            </button>
          </div>
        )}

        {/* Messages thread */}
        <div ref={messagesBoxRef} className="max-h-[500px] space-y-4 overflow-y-auto p-6 bg-slate-50/30">
          {chatMessages.map((m) => (
            <div key={m.id} className={`flex gap-3.5 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              {m.role === 'bot' && (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-600 shadow-xs ring-2 ring-violet-200 mt-0.5">
                  <Bot className="h-5 w-5" />
                </div>
              )}
              <div className="max-w-[85%] space-y-2">
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line shadow-xs ${
                    m.role === 'user'
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-tr-none font-medium'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none'
                  }`}
                >
                  {m.content}
                  {m.role === 'bot' && voice.isTtsSupported && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => (voice.isSpeaking ? voice.stopSpeaking() : voice.speak(m.content))}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium text-slate-400 hover:bg-violet-50 hover:text-violet-600 transition cursor-pointer"
                        title="Nghe AI đọc câu trả lời này"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{voice.isSpeaking ? 'Dừng đọc' : 'Nghe'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Broker AI Listing Draft Preview Card */}
                {m.draftProperty && <AiListingDraftCard draft={m.draftProperty} />}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2.5 text-xs font-semibold text-violet-600 p-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>AI đang phân tích dữ liệu BĐS thật trên hệ thống...</span>
            </div>
          )}
        </div>

        {/* Live Voice Status / Error Banner */}
        {(voice.isListening || voice.voiceError) && (
          <div
            className={`flex items-center justify-between border-t px-4 py-2 text-xs ${
              voice.voiceError
                ? 'border-red-100 bg-red-50 text-red-700'
                : 'border-rose-100 bg-rose-50 text-rose-700'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {voice.isListening ? (
                <>
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
                  <span className="font-semibold truncate">
                    {voice.interimTranscript
                      ? `Đang nghe: "${voice.interimTranscript}"`
                      : 'Đang lắng nghe giọng nói tiếng Việt của bạn... Hãy nói ngay!'}
                  </span>
                </>
              ) : (
                <span className="font-medium">{voice.voiceError}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                voice.stopListening()
                voice.clearVoiceError()
              }}
              className="rounded-md px-2 py-0.5 text-[11px] font-bold hover:bg-black/5 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Chat input form */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleSend()
          }}
          className="border-t border-slate-200 bg-white p-4"
        >
          <div className="flex items-center gap-2">
            {/* Voice Mic Button */}
            <button
              type="button"
              onClick={() =>
                voice.toggleListening((spokenText) => {
                  setInputValue(spokenText)
                  handleSend(spokenText)
                })
              }
              disabled={loading}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition cursor-pointer ${
                voice.isListening
                  ? 'border-rose-300 bg-rose-500 text-white shadow-md shadow-rose-500/30 animate-pulse'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700'
              }`}
              title={
                voice.isSttSupported
                  ? voice.isListening
                    ? 'Nhấn để dừng ghi âm'
                    : 'Nói tiếng Việt để hỏi AI hoặc đọc thông tin đăng bài'
                  : 'Trình duyệt không hỗ trợ nhận diện giọng nói (dùng Chrome/Edge)'
              }
            >
              {voice.isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            <div className="relative flex-1">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={
                  isBroker
                    ? 'Nhập hoặc bấm 🎤 nói: "Đăng bán căn hộ 2PN 75m² Bình Thạnh 4.8 tỷ sổ hồng"...'
                    : 'Nhập hoặc bấm 🎤 nói: "Tìm căn hộ gần tôi dưới 2,5 tỷ", "So sánh 2 căn tốt nhất"...'
                }
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 pr-24 text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white focus:ring-4 focus:ring-violet-100 transition"
              />
              {/* GPS button inside input */}
              <button
                type="button"
                onClick={() => requestUserLocation()}
                disabled={isLocating}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-xl bg-violet-100/80 px-2.5 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-200 transition cursor-pointer"
                title="Bật GPS định vị vị trí hiện tại của tôi"
              >
                {isLocating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Crosshair className="h-3.5 w-3.5 text-violet-600" />
                )}
                <span>{userLocation ? 'GPS bật' : 'Vị trí tôi'}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={loading || !inputValue.trim()}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-violet-500/20 hover:opacity-95 disabled:opacity-50 transition cursor-pointer shrink-0"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Hỏi AI</span>
            </button>
          </div>
        </form>
      </div>

      {/* Suggested Properties */}
      <section className="pt-2">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-violet-600" />
            <h2 className="font-bold text-slate-900 text-lg">
              BĐS AI tuyển chọn {userLocation ? 'gần bạn nhất' : ''} ({matchedProperties.length})
            </h2>
          </div>
          {userLocation && (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
              📍 Đã sắp xếp theo khoảng cách gần nhất
            </span>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {matchedProperties.map((p) => (
            <div key={p.id} className="relative">
              {p.distanceKm !== undefined && (
                <div className="absolute right-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-sky-600/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-md backdrop-blur-md">
                  <span>📍 Cách bạn {Number(p.distanceKm).toFixed(1)} km</span>
                </div>
              )}
              <PropertyCard property={p} carousel />
            </div>
          ))}
        </div>

        {transferPath && (
          <p className="mt-6 text-center text-sm text-slate-500">
            Cần thương lượng giá hoặc xem nhà trực tiếp?{' '}
            <Link to={transferPath} className="font-semibold text-emerald-600 hover:underline">
              {transferLabel} →
            </Link>
          </p>
        )}
      </section>
    </div>
  )
}
