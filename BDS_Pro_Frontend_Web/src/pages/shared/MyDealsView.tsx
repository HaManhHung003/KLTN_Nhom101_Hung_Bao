import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Calendar,
  ChevronRight,
  Gavel,
  HandCoins,
  KeyRound,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { currentUsers, userDeals as mockDeals } from '@/data/mockData';
import { formatPrice, transactionLabels } from '@/utils/format';
import {
  transactionService,
  type DepositCancelRequestType,
} from '@/services/transaction.service';
import { useAuth } from '@/context/AuthContext';
import type { DealStatus, TransactionType, UserRole } from '@/types';
import { CLIENT_ROUTES } from '@/config/routes';

const DEAL_STATUS: Record<DealStatus, { label: string; class: string }> = {
  deposit_paid: { label: 'Đã đặt cọc (Ký quỹ)', class: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  in_progress: { label: 'Đang thẩm định / Ký HĐ', class: 'bg-amber-100 text-amber-800 border-amber-200' },
  completed: { label: 'Giao dịch thành công', class: 'bg-blue-100 text-blue-800 border-blue-200' },
  cancelled: { label: 'Đã hủy / Kết thúc', class: 'bg-slate-100 text-slate-600 border-slate-200' },
};

interface MyDealsViewProps {
  role: Extract<UserRole, 'buyer' | 'agent'>;
  embedded?: boolean;
}

export function MyDealsView({ role, embedded = false }: MyDealsViewProps) {
  const { user } = useAuth();
  const currentUserId = user?.id || (role === 'buyer' ? currentUsers.buyer.id : currentUsers.agent.id);

  const [liveDeals, setLiveDeals] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<string>('all');

  // Cancel / Dispute modal state
  const [cancelModalDeal, setCancelModalDeal] = useState<any | null>(null);
  const [cancelType, setCancelType] = useState<DepositCancelRequestType>(
    role === 'buyer' ? 'buyer_cancel' : 'agent_cancel',
  );
  const [cancelReason, setCancelReason] = useState<string>('');
  const [submittingCancel, setSubmittingCancel] = useState<boolean>(false);

  const clientTabs = [
    { id: 'all', label: 'Tất cả thương vụ' },
    { id: 'rent', label: 'Thuê nhà' },
    { id: 'sale', label: 'Mua bán' },
    { id: 'disputed', label: 'Đang khiếu nại / Hủy cọc' },
  ] as const;

  const brokerTabs = [
    { id: 'all', label: 'Tất cả' },
    { id: 'rent', label: 'Cho thuê' },
    { id: 'sale', label: 'Đã bán' },
    { id: 'active', label: 'Đang giữ cọc' },
    { id: 'disputed', label: 'Đang khiếu nại' },
  ] as const;

  const tabs = role === 'buyer' ? clientTabs : brokerTabs;

  // Fetch live deals from Backend API
  const fetchDeals = () => {
    setLoading(true);
    transactionService
      .getMyDeals({ limit: 50 })
      .then((res) => {
        const rawItems = res?.data || res?.items || (Array.isArray(res) ? res : []);
        const formatted = rawItems.map((d: any) => ({
          id: d.id,
          propertyId: d.propertyId,
          propertyTitle: d.property?.title || 'Căn hộ BĐS',
          propertyImage:
            d.property?.media?.[0]?.url ||
            d.property?.images?.[0] ||
            'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800',
          transactionType: d.transactionType || d.property?.transactionType || 'sale',
          dealStatus: d.dealStatus || 'deposit_paid',
          price: Number(d.price || d.property?.price || 0),
          depositAmount: Number(d.depositAmount || 0),
          address: d.property?.address ? `${d.property.address}, ${d.property.district || ''}` : 'TP. Hồ Chí Minh',
          buyerId: d.buyerId,
          buyerName: d.buyer?.name || 'Khách hàng',
          agentId: d.agentId,
          agentName: d.agent?.name || 'Môi giới phụ trách',
          completedAt: d.completedAt,
          createdAt: d.createdAt,
          latestTransaction: d.latestTransaction || null,
          isMock: false,
        }));

        // Merge with mock deals for rich demonstration if few live deals exist
        const merged = [...formatted];
        const existingIds = new Set(formatted.map((f: any) => f.id));
        mockDeals
          .filter((d) => (role === 'buyer' ? d.buyerId === currentUserId : d.agentId === currentUserId))
          .forEach((m) => {
            if (!existingIds.has(m.id)) merged.push({ ...m, isMock: true });
          });

        setLiveDeals(merged);
      })
      .catch((err) => {
        console.error('Lỗi khi tải thương vụ:', err);
        setLiveDeals(
          mockDeals
            .filter((d) => (role === 'buyer' ? d.buyerId === currentUserId : d.agentId === currentUserId))
            .map((m) => ({ ...m, isMock: true })),
        );
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDeals();
  }, [role, currentUserId]);

  const filtered = useMemo(() => {
    if (activeTab === 'all') return liveDeals;
    if (activeTab === 'active') {
      return liveDeals.filter((d) => d.dealStatus === 'deposit_paid' || d.dealStatus === 'in_progress');
    }
    if (activeTab === 'disputed') {
      return liveDeals.filter((d) => d.latestTransaction?.status === 'disputed');
    }
    return liveDeals.filter((d) => d.transactionType === activeTab);
  }, [liveDeals, activeTab]);

  const stats = useMemo(
    () => ({
      rent: liveDeals.filter((d) => d.transactionType === 'rent').length,
      sale: liveDeals.filter((d) => d.transactionType === 'sale').length,
      depositPaid: liveDeals.filter((d) => d.dealStatus === 'deposit_paid').length,
      completed: liveDeals.filter((d) => d.dealStatus === 'completed').length,
    }),
    [liveDeals],
  );

  const handleUpdateStatus = async (dealId: string, nextStatus: DealStatus) => {
    try {
      await transactionService.updateDealStatus(dealId, nextStatus);
      fetchDeals();
    } catch (err: any) {
      alert(err?.message || 'Không thể cập nhật trạng thái');
    }
  };

  const openCancelModal = (deal: any) => {
    setCancelModalDeal(deal);
    setCancelType(role === 'buyer' ? 'buyer_cancel' : 'agent_cancel');
    setCancelReason('');
  };

  const handleSubmitCancelRequest = async () => {
    if (!cancelModalDeal) return;
    if (!cancelReason.trim()) {
      alert('Vui lòng nhập rõ lý do hủy cọc hoặc nội dung khiếu nại để Admin làm căn cứ xử lý!');
      return;
    }

    try {
      setSubmittingCancel(true);
      const res = await transactionService.requestCancelDeposit(
        cancelModalDeal.id,
        cancelType,
        cancelReason.trim(),
      );
      setCancelModalDeal(null);
      setCancelReason('');
      fetchDeals();
      alert(
        res?.message ||
          'Đã ghi nhận yêu cầu và đóng băng khoản cọc Escrow. Quản trị viên sàn sẽ xác minh và xử lý sớm nhất!',
      );
    } catch (err: any) {
      alert(err?.message || 'Không thể gửi yêu cầu hủy cọc. Vui lòng thử lại!');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const getEscrowResolutionBadge = (deal: any) => {
    const tx = deal.latestTransaction;
    if (!tx) return null;
    const note = String(tx.note || '');
    if (tx.status === 'disputed') {
      return {
        label: '⚠️ Đang khiếu nại / Đóng băng Escrow',
        class: 'bg-orange-100 text-orange-800 border-orange-300',
      };
    }
    if (tx.status === 'refunded' && note.includes('[ESCROW_AGENT_BREACH]')) {
      return {
        label: 'Hoàn cọc 100% (Môi giới vi phạm hủy bán)',
        class: 'bg-blue-100 text-blue-800 border-blue-200',
      };
    }
    if (tx.status === 'refunded') {
      return {
        label: 'Đã hoàn cọc 100%',
        class: 'bg-blue-100 text-blue-800 border-blue-200',
      };
    }
    if (note.includes('[ESCROW_FORFEIT_RESOLVED]')) {
      return {
        label: 'Bồi thường bỏ cọc (Điều 328 BLDS)',
        class: 'bg-amber-100 text-amber-800 border-amber-200',
      };
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {role === 'buyer' ? 'Giao dịch & Đặt cọc của tôi' : 'Quản lý Giao dịch chốt cọc'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {role === 'buyer'
                ? 'Theo dõi BĐS bạn đã ký quỹ đặt cọc giữ chỗ, xử lý hủy cọc hoặc khiếu nại an toàn qua Escrow'
                : 'Danh sách các căn hộ khách đã đặt cọc ký quỹ qua sàn BDS Pro và xử lý phát sinh'}
            </p>
          </div>
          <button
            type="button"
            onClick={fetchDeals}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      )}

      {/* KPI Stats Cards */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Đang giữ cọc</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.depositPaid}</p>
          <p className="text-[11px] text-emerald-700 font-medium">Bảo vệ qua BDS Pro Escrow</p>
        </div>

        <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {role === 'buyer' ? 'Hợp đồng thuê' : 'Cho thuê'}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <KeyRound className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.rent}</p>
          <p className="text-[11px] text-slate-500">Căn hộ &amp; Nhà phố thuê</p>
        </div>

        <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {role === 'buyer' ? 'Mua bán' : 'Đã bán'}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.sale}</p>
          <p className="text-[11px] text-slate-500">BĐS mua bán chuyển nhượng</p>
        </div>

        <div className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Đã hoàn tất</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <HandCoins className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.completed}</p>
          <p className="text-[11px] text-violet-700 font-medium">Bàn giao &amp; Ký HĐ xong</p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-2xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeTab === tab.id
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Deals List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
            Chưa có giao dịch / đặt cọc nào trong mục này.
          </div>
        ) : (
          filtered.map((deal) => {
            const st = DEAL_STATUS[deal.dealStatus as DealStatus] || DEAL_STATUS.deposit_paid;
            const escrowBadge = getEscrowResolutionBadge(deal);
            const detailPath = CLIENT_ROUTES.property(deal.propertyId);
            const isDisputed = deal.latestTransaction?.status === 'disputed';
            const canCancelOrDispute =
              !deal.isMock &&
              (deal.dealStatus === 'deposit_paid' || deal.dealStatus === 'in_progress') &&
              !isDisputed;

            return (
              <div
                key={deal.id}
                className={`group flex flex-col gap-4 rounded-3xl border bg-white p-4 sm:p-5 shadow-xs transition sm:flex-row sm:items-center ${
                  isDisputed
                    ? 'border-orange-300 bg-orange-50/20'
                    : 'border-slate-200/90 hover:border-emerald-300 hover:shadow-md'
                }`}
              >
                <img
                  src={deal.propertyImage}
                  alt=""
                  className="h-28 w-full shrink-0 rounded-2xl object-cover sm:h-24 sm:w-36 shadow-xs"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      {transactionLabels[deal.transactionType as TransactionType] || 'Mua bán'}
                    </span>
                    <span className={`inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold border ${st.class}`}>
                      {st.label}
                    </span>
                    {escrowBadge && (
                      <span
                        className={`inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold border ${escrowBadge.class}`}
                      >
                        {escrowBadge.label}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-1.5 font-bold text-slate-900 group-hover:text-emerald-700 transition">
                    <Link to={detailPath}>{deal.propertyTitle}</Link>
                  </h3>

                  <p className="mt-1 flex items-start gap-1 text-xs text-slate-500 truncate">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    {deal.address}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm">
                    <span className="font-extrabold text-emerald-700">
                      Giá chốt: {formatPrice(deal.price, deal.transactionType)}
                    </span>
                    <span className="font-bold text-slate-800 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200/60">
                      Tiền cọc ký quỹ: {deal.depositAmount.toLocaleString('vi-VN')} đ
                    </span>
                  </div>

                  {deal.latestTransaction?.note &&
                    (isDisputed || deal.dealStatus === 'cancelled') && (
                      <div className="mt-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] text-slate-600">
                        <strong className="text-slate-800">Biên bản Escrow:</strong> {deal.latestTransaction.note}
                      </div>
                    )}

                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {role === 'buyer' ? `Môi giới: ${deal.agentName}` : `Khách mua/thuê: ${deal.buyerName}`}
                    {' · '}
                    <Calendar className="mr-0.5 inline h-3 w-3" />
                    {deal.completedAt
                      ? `Hoàn tất ngày ${new Date(deal.completedAt).toLocaleDateString('vi-VN')}`
                      : `Ngày đặt cọc: ${new Date(deal.createdAt).toLocaleDateString('vi-VN')}`}
                  </p>
                </div>

                {/* Right Action buttons */}
                <div className="flex flex-wrap sm:flex-col items-end gap-2 shrink-0">
                  <Link
                    to={detailPath}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-emerald-100 hover:text-emerald-800 transition"
                  >
                    <span>Xem BĐS</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>

                  {/* Broker Progress buttons */}
                  {role === 'agent' && deal.dealStatus === 'deposit_paid' && !isDisputed && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(deal.id, 'in_progress' as DealStatus)}
                      className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
                    >
                      Bắt đầu thẩm định HĐ
                    </button>
                  )}
                  {role === 'agent' && deal.dealStatus === 'in_progress' && !isDisputed && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(deal.id, 'completed' as DealStatus)}
                      className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 transition cursor-pointer"
                    >
                      Xác nhận hoàn tất
                    </button>
                  )}

                  {/* Cancel / Dispute Escrow Button for BOTH Buyer & Agent */}
                  {canCancelOrDispute && (
                    <button
                      type="button"
                      onClick={() => openCancelModal(deal)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>{role === 'buyer' ? 'Hủy cọc / Khiếu nại' : 'Hủy bán / Báo bỏ cọc'}</span>
                    </button>
                  )}

                  {isDisputed && (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-orange-100 px-3 py-1.5 text-[11px] font-bold text-orange-800">
                      <Gavel className="h-3.5 w-3.5" />
                      <span>Chờ Admin phân xử</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ──────── MODAL YÊU CẦU HỦY CỌC / KHIẾU NẠI ESCROW ──────── */}
      {cancelModalDeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    {role === 'buyer' ? 'Yêu cầu Hủy cọc / Khiếu nại Escrow' : 'Thông báo Hủy bán / Báo cáo bỏ cọc'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Áp dụng cơ chế Ký quỹ Sàn &amp; Điều 328 Bộ luật Dân sự 2015
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalDeal(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Deal Summary */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs">
                <p className="font-bold text-slate-900">{cancelModalDeal.propertyTitle}</p>
                <p className="text-slate-600 mt-1">
                  Tiền cọc đang khóa Escrow:{' '}
                  <strong className="text-emerald-700">
                    {cancelModalDeal.depositAmount.toLocaleString('vi-VN')} VNĐ
                  </strong>
                </p>
              </div>

              {/* Radio Options by Role */}
              <div className="space-y-2.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Chọn đúng tình huống phát sinh:
                </label>

                {role === 'buyer' ? (
                  <>
                    <label
                      className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition ${
                        cancelType === 'buyer_cancel'
                          ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="cancelType"
                        checked={cancelType === 'buyer_cancel'}
                        onChange={() => setCancelType('buyer_cancel')}
                        className="mt-1 accent-amber-600"
                      />
                      <div className="text-xs">
                        <p className="font-bold text-slate-900">
                          1. Tôi đổi ý không tiếp tục mua / thuê BĐS này nữa
                        </p>
                        <p className="text-slate-600 mt-1 leading-relaxed">
                          Theo <strong>Điều 328 BLDS 2015</strong>, bên đặt cọc đơn phương hủy giao dịch sẽ{' '}
                          <span className="text-rose-600 font-bold">mất tiền cọc</span> (Admin sẽ chuyển tiền cọc bồi
                          thường cho bên bán và mở lại tin đăng), trừ khi hai bên có thỏa thuận hoàn cọc khác.
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition ${
                        cancelType === 'buyer_dispute_agent'
                          ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="cancelType"
                        checked={cancelType === 'buyer_dispute_agent'}
                        onChange={() => setCancelType('buyer_dispute_agent')}
                        className="mt-1 accent-rose-600"
                      />
                      <div className="text-xs">
                        <p className="font-bold text-slate-900">
                          2. Môi giới / Chủ nhà không bán nữa hoặc BĐS sai sự thật / lỗi pháp lý
                        </p>
                        <p className="text-slate-600 mt-1 leading-relaxed">
                          Khoản cọc sẽ được <strong>đóng băng ngay lập tức</strong>. Admin xác minh và{' '}
                          <span className="text-emerald-700 font-bold">hoàn lại 100% tiền cọc</span> cho bạn, đồng
                          thời lập biên bản vi phạm đối với bên bán (căn cứ yêu cầu phạt cọc gấp đôi).
                        </p>
                      </div>
                    </label>
                  </>
                ) : (
                  <>
                    <label
                      className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition ${
                        cancelType === 'agent_cancel'
                          ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="cancelType"
                        checked={cancelType === 'agent_cancel'}
                        onChange={() => setCancelType('agent_cancel')}
                        className="mt-1 accent-rose-600"
                      />
                      <div className="text-xs">
                        <p className="font-bold text-slate-900">
                          1. Chủ nhà / Môi giới ngừng bán BĐS này (Hủy giao dịch từ phía bên bán)
                        </p>
                        <p className="text-slate-600 mt-1 leading-relaxed">
                          Sàn sẽ <strong>hoàn trả 100% tiền cọc Escrow cho khách hàng</strong>, tạm gỡ tin đăng vi
                          phạm và ghi nhận cảnh cáo. Theo <strong>Điều 328 BLDS 2015</strong>, bên bán chịu trách
                          nhiệm bồi thường phạt cọc tương đương tiền cọc nếu không có thỏa thuận khác.
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition ${
                        cancelType === 'agent_report_buyer'
                          ? 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="cancelType"
                        checked={cancelType === 'agent_report_buyer'}
                        onChange={() => setCancelType('agent_report_buyer')}
                        className="mt-1 accent-amber-600"
                      />
                      <div className="text-xs">
                        <p className="font-bold text-slate-900">
                          2. Báo cáo Khách hàng bỏ cọc / Quá hạn không tiến hành ký hợp đồng
                        </p>
                        <p className="text-slate-600 mt-1 leading-relaxed">
                          Gửi yêu cầu Admin kiểm tra lịch sử trao đổi để{' '}
                          <span className="text-emerald-700 font-bold">giải ngân tiền cọc bồi thường</span> cho bên
                          bán và mở lại tin đăng BĐS này trên sàn.
                        </p>
                      </div>
                    </label>
                  </>
                )}
              </div>

              {/* Reason Textarea */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Lý do chi tiết / Bằng chứng gửi Admin sàn <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder={
                    role === 'buyer'
                      ? 'VD: Gia đình thay đổi kế hoạch tài chính... hoặc Chủ nhà tự ý tăng giá/từ chối bán sau khi đã nhận cọc...'
                      : 'VD: Chủ nhà thay đổi ý định không bán nữa... hoặc Khách hàng đã quá 7 ngày không đến công chứng...'
                  }
                  className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {/* Footer Buttons */}
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelModalDeal(null)}
                  disabled={submittingCancel}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Đóng lại
                </button>
                <button
                  type="button"
                  onClick={handleSubmitCancelRequest}
                  disabled={submittingCancel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-rose-700 transition cursor-pointer disabled:opacity-50"
                >
                  {submittingCancel ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Đang gửi yêu cầu...</span>
                    </>
                  ) : (
                    <>
                      <Gavel className="h-3.5 w-3.5" />
                      <span>Gửi yêu cầu đóng băng &amp; phân xử</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
