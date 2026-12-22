import { api } from './api';
import type { DealStatus, PaymentMethod, PaymentStatus, TransactionType } from '@/types';

export type EscrowActionType =
  | 'payout'
  | 'refund'
  | 'forfeit_to_agent'
  | 'agent_breach_refund';

export type DepositCancelRequestType =
  | 'buyer_cancel'
  | 'buyer_dispute_agent'
  | 'agent_cancel'
  | 'agent_report_buyer';

export interface DepositPayload {
  propertyId: string;
  agentId?: string;
  amount: number;
  method?: 'vnpay' | 'momo' | 'bank' | 'bank_transfer';
  buyerName?: string;
  buyerPhone?: string;
  note?: string;
}

export interface DepositResponse {
  success: boolean;
  message: string;
  receiptId: string;
  transaction: any;
  deal: any;
  property: {
    id: string;
    title: string;
    price: number;
    address: string;
    image: string | null;
  };
}

export interface LiveDeal {
  id: string;
  propertyId: string;
  buyerId: string;
  agentId: string;
  transactionType: TransactionType;
  dealStatus: DealStatus;
  price: number;
  depositAmount: number;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  property?: {
    id: string;
    title: string;
    price: number;
    area: number;
    address: string;
    district: string;
    city: string;
    media?: Array<{ url: string }>;
  };
  buyer?: {
    id: string;
    name: string;
    email: string;
    phone: string;
  };
  agent?: {
    id: string;
    name: string;
    email: string;
    phone: string;
  };
}

export interface LiveTransaction {
  id: string;
  propertyId: string;
  buyerId: string;
  agentId?: string | null;
  buyerName?: string | null;
  buyerPhone?: string | null;
  amount: number;
  method: PaymentMethod | string;
  status: PaymentStatus;
  receiptId?: string | null;
  note?: string | null;
  createdAt: string;
  property?: {
    id: string;
    title: string;
    address: string;
    district?: string;
    city?: string;
    media?: Array<{ url: string }>;
  };
  buyer?: {
    id: string;
    name: string;
    email: string;
    phone: string;
  };
  agent?: {
    id: string;
    name: string;
    email: string;
    phone: string;
  };
}

export const transactionService = {
  /** Đặt cọc giữ chỗ qua tài khoản ký quỹ sàn BDS Pro (Escrow) */
  async createDeposit(payload: DepositPayload): Promise<DepositResponse> {
    const res: any = await api.post('/transactions/deposit', payload);
    return res?.data ?? res;
  },

  /** Khởi tạo thông tin & mã QR đặt cọc qua Ví MoMo */
  async createMomoPayment(payload: DepositPayload) {
    const res: any = await api.post('/transactions/momo/create', payload);
    return res?.data ?? res;
  },

  /** Lấy danh sách thương vụ của người dùng hiện tại */
  async getMyDeals(params?: { status?: string; page?: number; limit?: number }) {
    const res: any = await api.get('/transactions/deals', { params });
    return res?.data ?? res;
  },

  /** Cập nhật trạng thái thương vụ (đặt cọc -> đang xử lý -> hoàn tất) */
  async updateDealStatus(id: string, dealStatus: DealStatus) {
    const res: any = await api.patch(`/transactions/deals/${id}/status`, { dealStatus });
    return res?.data ?? res;
  },

  /** Lấy lịch sử giao dịch thanh toán / đặt cọc của tôi */
  async getMyPayments(): Promise<LiveTransaction[]> {
    const res: any = await api.get('/transactions/payments');
    return Array.isArray(res) ? res : res?.data || [];
  },

  /** Admin: Lấy toàn bộ giao dịch đặt cọc & thanh toán trên sàn */
  async getAdminPayments(): Promise<LiveTransaction[]> {
    const res: any = await api.get('/transactions/admin/all');
    return Array.isArray(res) ? res : res?.data || [];
  },

  /** Gửi yêu cầu hủy cọc / khiếu nại tranh chấp Escrow (Khách hoặc Môi giới) */
  async requestCancelDeposit(
    dealId: string,
    cancelType: DepositCancelRequestType,
    reason: string,
  ) {
    const res: any = await api.post(`/transactions/deals/${dealId}/cancel-request`, {
      cancelType,
      reason,
    });
    return res?.data ?? res;
  },

  /** Admin: Xử lý ký quỹ Escrow (giải ngân thành công, khách bỏ cọc, hoàn cọc, hoặc môi giới vi phạm hủy bán) */
  async handleEscrowAction(id: string, action: EscrowActionType, reason?: string) {
    const res: any = await api.patch(`/transactions/admin/${id}/escrow-action`, { action, reason });
    return res?.data ?? res;
  },

  /** Kiểm tra trạng thái thanh toán tự động qua SePay Webhook (Polling) */
  async checkPaymentStatus(propertyId: string, since?: number) {
    const res: any = await api.get(`/transactions/status/${propertyId}`, {
      params: since ? { since } : undefined,
    });
    return res?.data ?? res;
  },

  /** Giả lập nhận tiền SePay IPN thành công (Dành cho Test / Demo KLTN) */
  async simulateSepayPayment(propertyId: string, amount?: number) {
    const res: any = await api.post('/transactions/sepay/simulate', { propertyId, amount });
    return res?.data ?? res;
  },
};

