import type { AppointmentStatus, UserRole } from '@/types'
import type { AiPropertyDraft } from '@/services/aiChat.service'

export type ChatMessageType = 'text' | 'image' | 'booking'

export interface BookingInvitePayload {
  propertyId: string
  propertyTitle: string
  propertyImage: string
  date: string
  time: string
  status: AppointmentStatus
  tourType?: 'in_person' | 'video'
}

export interface ChatMessage {
  id: string
  senderId: string
  content: string
  time: string
  isOwn: boolean
  type: ChatMessageType
  imageUrl?: string
  booking?: BookingInvitePayload
  read?: boolean
}

export interface ChatThread {
  id: string
  participantName: string
  participantAvatar: string
  participantRole: UserRole
  propertyId?: string
  propertyTitle?: string
  propertyThumbnail?: string
  lastMessage: string
  lastMessageTime: string
  unread: number
  online: boolean
}

export interface AiChatMessage {
  id: string
  role: 'bot' | 'user'
  content?: string
  /** Property IDs suggested inline in bot response */
  propertyIds?: string[]
  /** Bản nháp tin đăng do AI tạo cho Môi giới */
  draftProperty?: AiPropertyDraft | null
}

export const AI_QUICK_PROMPTS = [
  'Tìm căn hộ gần tôi dưới 2,5 tỷ',
  'Hiển thị BĐS có sổ hồng',
  'So sánh 2 căn hộ giá tốt nhất',
  'Tư vấn vay mua nhà trả góp',
] as const

export const BROKER_AI_QUICK_PROMPTS = [
  'Đăng bán căn hộ 2PN 75m² tại Bình Thạnh giá 4,8 tỷ sổ hồng',
  'Đăng cho thuê nhà phố 3PN Quận 7 giá 25 triệu/tháng',
  'Gợi ý định giá bán căn hộ khu vực Thủ Đức',
  'Tìm căn hộ dưới 3 tỷ có sổ hồng',
] as const
