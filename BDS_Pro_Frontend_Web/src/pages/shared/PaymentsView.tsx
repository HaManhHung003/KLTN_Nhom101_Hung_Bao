import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Gavel,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { transactions as mockTransactions } from '@/data/mockData';
import { transactionService, type EscrowActionType } from '@/services/transaction.service';
import type { UserRole } from '@/types';

const methodLabels: Record<string, string> = {
  vnpay: 'VNPay Sandbox',
  momo: 'Ví MoMo',
  bank: 'Chuyển khoản VietQR',
  bank_transfer: 'Chuyển khoản Ngân hàng',
};

const statusConfig: Record<string, { label: string; class: string }> = {
  pending: { label: 'Chờ giải ngân', class: 'bg-amber-100 text-amber-800 border-amber-200' },
  completed: { label: 'Đã ký quỹ Escrow', class: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  failed: { label: 'Thất bại / Hết hạn', class: 'bg-red-100 text-red-800 border-red-200' },
  refunded: { label: 'Đã hoàn cọc 100%', class: 'bg-blue-100 text-blue-800 border-blue-200' },
  disputed: { label: '⚠️ Đang khiếu nại / Hủy cọc', class: 'bg-orange-100 text-orange-800 border-orange-300' },
};

interface PaymentsViewProps {
  role: UserRole;
}

export function PaymentsView({ role }: PaymentsViewProps) {
  const titles = {
    buyer: {
      title: 'Đặt cọc & Biên lai ký quỹ',
      desc: 'Theo dõi tiền cọc đang được sàn BDS Pro bảo vệ qua tài khoản Escrow',
    },
    agent: {
      title: 'Giao dịch nhận cọc từ Khách',
      desc: 'Danh sách các căn hộ khách đã thanh toán tiền giữ chỗ qua sàn',
    },
    admin: {
      title: 'Giám sát Ký quỹ Escrow & Phân xử Tranh chấp',
      desc: 'Kiểm soát dòng tiền đặt cọc trung gian, xử lý khách bỏ cọc hoặc môi giới hủy bán theo Điều 328 BLDS 2015',
    },
  };
  const t = titles[role];

  const [liveList, setLiveList] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Admin Escrow Resolution Modal state
  const [selectedTx, setSelectedTx] = useState<any | null>(null);
  const [selectedAction, setSelectedAction] = useState<EscrowActionType>('payout');
  const [adminReason, setAdminReason] = useState<string>('');
  const [submittingAction, setSubmittingAction] = useState<boolean>(false);

  const fetchPayments = () => {
    setLoading(true);
    const apiCall =
      role === 'admin' ? transactionService.getAdminPayments() : transactionService.getMyPayments();

    apiCall
      .then((data: any) => {
        const rawItems = Array.isArray(data) ? data : data?.data || [];
        const formatted = rawItems.map((tx: any) => ({
          id: tx.id,
          propertyId: tx.propertyId,
          propertyTitle: tx.property?.title || 'Căn hộ BĐS',
          propertyImage:
            tx.property?.media?.[0]?.url ||
            tx.property?.images?.[0] ||
            'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800',
          buyerName: tx.buyerName || tx.buyer?.name || 'Khách hàng',
          agentName: tx.agent?.name || 'Môi giới đại diện',
          amount: Number(tx.amount || 0),
          method: tx.method || 'bank',
          status: tx.status || 'completed',
          receiptId: tx.receiptId || `REC_${Date.now()}`,
          note: tx.note,
          createdAt: tx.createdAt ? new Date(tx.createdAt).toLocaleString('vi-VN') : 'Vừa xong',
          isMock: false,
        }));

        const merged = [...formatted];
        const existingIds = new Set(formatted.map((f: any) => f.id));
        mockTransactions.forEach((m: any) => {
          if (!existingIds.has(m.id)) merged.push({ ...m, isMock: true });
        });

        setLiveList(merged);
      })
      .catch((err) => {
        console.error('Lỗi khi tải lịch sử thanh toán:', err);
        setLiveList(mockTransactions.map((m: any) => ({ ...m, isMock: true })));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchPayments();
  }, [role]);

  const openResolutionModal = (tx: any) => {
    setSelectedTx(tx);
    const note = String(tx.note || '');
    // Gợi ý sẵn phương án phù hợp nhất dựa trên nội dung khiếu nại
    if (note.includes('[MÔI GIỚI THÔNG BÁO KHÔNG BÁN NỮA') || note.includes('[KHÁCH KHIẾU NẠI MÔI GIỚI')) {
      setSelectedAction('agent_breach_refund');
    } else if (note.includes('[KHÁCH ĐỔI Ý HỦY MUA') || note.includes('[MÔI GIỚI BÁO CÁO KHÁCH BỎ CỌC')) {
      setSelectedAction('forfeit_to_agent');
    } else {
      setSelectedAction('payout');
    }
    setAdminReason('');
  };

  const handleSubmitEscrowResolution = async () => {
    if (!selectedTx) return;

    const defaultReasonMap: Record<EscrowActionType, string> = {
      payout: 'Hai bên đã ký hợp đồng công chứng và bàn giao thành công',
      forfeit_to_agent: 'Khách hàng đơn phương hủy mua — giải ngân bồi thường cọc cho bên bán theo Điều 328 BLDS 2015',
      refund: 'Hai bên thỏa thuận hủy giao dịch — hoàn trả 100% tiền cọc cho khách hàng',
      agent_breach_refund: 'Môi giới/Chủ nhà đơn phương hủy bán — hoàn 100% cọc cho khách, tạm gỡ tin đăng & cảnh cáo vi phạm',
    };

    try {
      setSubmittingAction(true);
      await transactionService.handleEscrowAction(
        selectedTx.id,
        selectedAction,
        adminReason.trim() || defaultReasonMap[selectedAction],
      );
      setSelectedTx(null);
      setAdminReason('');
      fetchPayments();
      alert('Đã thực thi quyết định phân xử Escrow và gửi thông báo tới cả Khách hàng & Môi giới!');
    } catch (err: any) {
      alert(err?.message || 'Có lỗi xảy ra khi xử lý Escrow');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handlePrint = (tx: any) => {
    const note = String(tx.note || '');
    const isAgentBreach = tx.status === 'refunded' && note.includes('[ESCROW_AGENT_BREACH]');
    const isForfeit = note.includes('[ESCROW_FORFEIT_RESOLVED]');

    const stampHtml = isAgentBreach
      ? `<div style="margin-top: 24px; padding: 14px; border: 2px dashed #dc2626; color: #b91c1c; font-weight: bold;">
           BIÊN BẢN XÁC NHẬN VI PHẠM BÊN BÁN (ĐIỀU 328 BLDS 2015)<br/>
           Sàn đã hoàn cọc 100% cho Khách hàng và tạm gỡ tin đăng vi phạm. Biên bản này là căn cứ pháp lý để Bên mua yêu cầu Bên bán bồi thường phạt cọc.
         </div>`
      : isForfeit
      ? `<div style="margin-top: 24px; padding: 14px; border: 2px dashed #d97706; color: #b45309; font-weight: bold;">
           BIÊN BẢN BỒI THƯỜNG BỎ CỌC (ĐIỀU 328 BLDS 2015)<br/>
           Khoản tiền cọc đã được giải ngân bồi thường cho Bên bán do Bên mua đơn phương chấm dứt giao dịch.
         </div>`
      : tx.status === 'refunded'
      ? `<div style="margin-top: 24px; padding: 14px; border: 2px dashed #2563eb; color: #1d4ed8; font-weight: bold;">
           ✓ ĐÃ HOÀN TRẢ 100% TIỀN CỌC ESCROW VỀ CHO KHÁCH HÀNG
         </div>`
      : `<div style="margin-top: 24px; padding: 14px; border: 2px dashed #059669; color: #059669; font-weight: bold;">
           ✓ TIỀN ĐANG ĐƯỢC BẢO VỆ QUA TÀI KHOẢN ESCROW BDS PRO
         </div>`;

    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`
      <html>
        <head><title>Biên lai - ${tx.receiptId}</title></head>
        <body style="font-family: sans-serif; padding: 40px; color: #1e293b;">
          <h2 style="color: #059669; border-bottom: 2px solid #059669; padding-bottom: 10px;">BDS PRO — BIÊN LAI &amp; BIÊN BẢN KÝ QUỸ ĐẶT CỌC</h2>
          <p>Mã biên lai: <strong>#${tx.receiptId}</strong></p>
          <p>BĐS: <strong>${tx.propertyTitle}</strong></p>
          <p>Người nộp tiền: <strong>${tx.buyerName}</strong></p>
          <p>Môi giới phụ trách: <strong>${tx.agentName}</strong></p>
          <p>Số tiền ký quỹ: <strong style="font-size: 18px; color: #059669;">${tx.amount.toLocaleString('vi-VN')} VNĐ</strong></p>
          <p>Phương thức: <strong>${methodLabels[tx.method] || tx.method}</strong></p>
          <p>Thời gian: ${tx.createdAt}</p>
          ${tx.note ? `<p>Ghi chú / Lịch sử xử lý: <em>${tx.note}</em></p>` : ''}
          ${stampHtml}
        </body>
      </html>
    `);
    w.document.close();
    w.focus();
    w.print();
  };

  const getDisplayStatus = (tx: any) => {
    const note = String(tx.note || '');
    if (tx.status === 'completed' && note.includes('[ESCROW_FORFEIT_RESOLVED]')) {
      return {
        label: 'Bồi thường bỏ cọc (Điều 328)',
        class: 'bg-amber-100 text-amber-800 border-amber-300',
      };
    }
    if (tx.status === 'completed' && note.includes('[ESCROW_PAYOUT]')) {
      return {
        label: 'Đã giải ngân thành công',
        class: 'bg-teal-100 text-teal-800 border-teal-200',
      };
    }
    if (tx.status === 'refunded' && note.includes('[ESCROW_AGENT_BREACH]')) {
      return {
        label: 'Hoàn cọc 100% (Môi giới hủy bán)',
        class: 'bg-rose-100 text-rose-800 border-rose-200',
      };
    }
    return statusConfig[tx.status] || statusConfig.completed;
  };

  const completedCount = liveList.filter((x: any) => x.status === 'completed').length;
  const disputedCount = liveList.filter((x: any) => x.status === 'disputed').length;
  const pendingCount = liveList.filter((x: any) => x.status === 'pending').length;
  const refundedCount = liveList.filter((x: any) => x.status === 'refunded').length;

  const filteredList = useMemo(() => {
    if (filterStatus === 'all') return liveList;
    return liveList.filter((x: any) => x.status === filterStatus);
  }, [liveList, filterStatus]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader title={t.title} description={t.desc} />
        <button
          type="button"
          onClick={fetchPayments}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Đã Ký quỹ Escrow</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{completedCount}</p>
          <p className="text-xs text-emerald-700 font-medium">Bảo vệ an toàn 100%</p>
        </div>

        <div className="rounded-3xl border border-orange-200 bg-orange-50/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-orange-700">Khiếu nại / Hủy cọc</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <ShieldAlert className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-orange-900">{disputedCount}</p>
          <p className="text-xs text-orange-700 font-medium">Đang đóng băng chờ phân xử</p>
        </div>

        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Chờ thanh toán</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <CreditCard className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{pendingCount}</p>
          <p className="text-xs text-slate-500">Đang chờ xác thực</p>
        </div>

        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Đã hoàn cọc</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <RotateCcw className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{refundedCount}</p>
          <p className="text-xs text-slate-500">Hoàn tiền an toàn cho khách</p>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: `Tất cả (${liveList.length})` },
          { id: 'disputed', label: `⚠️ Cần phân xử (${disputedCount})` },
          { id: 'completed', label: `Đã ký quỹ (${completedCount})` },
          { id: 'refunded', label: `Đã hoàn cọc (${refundedCount})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterStatus(tab.id)}
            className={`rounded-2xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
              filterStatus === tab.id
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Transactions List */}
      <div className="space-y-3">
        {filteredList.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
            Chưa có giao dịch thanh toán / đặt cọc nào trong mục này.
          </div>
        ) : (
          filteredList.map((tx: any) => {
            const st = getDisplayStatus(tx);
            const note = String(tx.note || '');
            const alreadySettled =
              tx.status === 'refunded' ||
              tx.status === 'failed' ||
              note.includes('[ESCROW_PAYOUT]') ||
              note.includes('[ESCROW_FORFEIT_RESOLVED]');
            const canAdminResolve = role === 'admin' && !tx.isMock && !alreadySettled;

            return (
              <div
                key={tx.id}
                className={`flex flex-col gap-4 rounded-3xl border bg-white p-4 sm:p-5 shadow-xs transition sm:flex-row sm:items-center ${
                  tx.status === 'disputed'
                    ? 'border-orange-300 bg-orange-50/20'
                    : 'border-slate-200/90 hover:border-emerald-300 hover:shadow-md'
                }`}
              >
                <img
                  src={tx.propertyImage}
                  alt=""
                  className="h-24 w-full shrink-0 rounded-2xl object-cover sm:h-20 sm:w-28 shadow-xs"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm sm:text-base">{tx.propertyTitle}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {role === 'buyer' && `Môi giới: ${tx.agentName}`}
                        {role === 'agent' && `Khách hàng: ${tx.buyerName}`}
                        {role === 'admin' && `Khách: ${tx.buyerName} → Môi giới: ${tx.agentName}`}
                      </p>
                    </div>
                    <span className={`inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold border ${st.class}`}>
                      {st.label}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className="font-extrabold text-emerald-700 text-sm">
                      {tx.amount.toLocaleString('vi-VN')} đ
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-600">
                      {methodLabels[tx.method] || tx.method}
                    </span>
                    <span className="text-slate-400">{tx.createdAt}</span>
                    {tx.receiptId && (
                      <span className="font-mono font-bold text-slate-700">#{tx.receiptId}</span>
                    )}
                  </div>

                  {tx.note && (
                    <p
                      className={`mt-1.5 text-[11px] rounded-xl px-2.5 py-1.5 ${
                        tx.status === 'disputed'
                          ? 'bg-orange-100/70 text-orange-900 font-medium'
                          : 'text-slate-500 bg-slate-50'
                      }`}
                    >
                      {tx.note}
                    </p>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {tx.receiptId && (
                    <button
                      type="button"
                      onClick={() => handlePrint(tx)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5 text-emerald-600" />
                      <span>In biên bản</span>
                    </button>
                  )}

                  {/* Admin Escrow Resolution Button */}
                  {canAdminResolve && (
                    <button
                      type="button"
                      onClick={() => openResolutionModal(tx)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer ${
                        tx.status === 'disputed'
                          ? 'bg-orange-600 hover:bg-orange-700'
                          : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      <Gavel className="h-3.5 w-3.5" />
                      <span>{tx.status === 'disputed' ? 'Phân xử tranh chấp' : 'Xử lý Escrow'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ──────── ADMIN ESCROW RESOLUTION MODAL (4 PHƯƠNG ÁN) ──────── */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/70 sticky top-0">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Gavel className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    Phân xử Ký quỹ Escrow (Admin Sàn BDS Pro)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Mã biên lai #{selectedTx.receiptId} · Số tiền: {selectedTx.amount.toLocaleString('vi-VN')} VNĐ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Transaction Info */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs space-y-1">
                <p className="font-bold text-slate-900">{selectedTx.propertyTitle}</p>
                <p className="text-slate-600">
                  Khách hàng: <strong>{selectedTx.buyerName}</strong> → Môi giới: <strong>{selectedTx.agentName}</strong>
                </p>
                {selectedTx.note && (
                  <p className="text-orange-800 bg-orange-50 border border-orange-200 rounded-xl p-2 mt-1.5">
                    <strong>Hồ sơ / Khiếu nại hiện tại:</strong> {selectedTx.note}
                  </p>
                )}
              </div>

              {/* 4 Resolution Choices */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Chọn quyết định xử lý dòng tiền &amp; tin đăng:
                </p>

                {/* Option 1: Payout (Success) */}
                <label
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition ${
                    selectedAction === 'payout'
                      ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="escrowAction"
                    checked={selectedAction === 'payout'}
                    onChange={() => setSelectedAction('payout')}
                    className="mt-1 accent-emerald-600"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-emerald-900 flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      1. Giao dịch thành công — Giải ngân cho Môi giới
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      Hai bên đã ký hợp đồng công chứng. Giải ngân cọc cho bên bán &amp; đánh dấu BĐS đã bán (`sold`).
                    </p>
                  </div>
                </label>

                {/* Option 2: Buyer Forfeit (Situation 1) */}
                <label
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition ${
                    selectedAction === 'forfeit_to_agent'
                      ? 'border-amber-600 bg-amber-50/70 ring-2 ring-amber-500/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="escrowAction"
                    checked={selectedAction === 'forfeit_to_agent'}
                    onChange={() => setSelectedAction('forfeit_to_agent')}
                    className="mt-1 accent-amber-600"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-amber-900 flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      2. Khách hàng bỏ cọc (Lỗi bên mua — Điều 328 BLDS)
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      Giải ngân tiền cọc <strong>bồi thường cho bên bán</strong>, hủy thương vụ và{' '}
                      <strong className="text-emerald-700">mở lại tin đăng BĐS (active)</strong> để bán cho khách khác.
                    </p>
                  </div>
                </label>

                {/* Option 3: Mutual Refund */}
                <label
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition ${
                    selectedAction === 'refund'
                      ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="escrowAction"
                    checked={selectedAction === 'refund'}
                    onChange={() => setSelectedAction('refund')}
                    className="mt-1 accent-blue-600"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-blue-900 flex items-center gap-1">
                      <RotateCcw className="h-3.5 w-3.5 text-blue-600" />
                      3. Hoàn cọc 100% cho Khách (Hai bên thỏa thuận / Lỗi khách quan)
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      Hoàn trả toàn bộ tiền cọc về cho Khách hàng, hủy thương vụ và mở lại tin đăng bình thường.
                    </p>
                  </div>
                </label>

                {/* Option 4: Agent Breach (Situation 2) */}
                <label
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 cursor-pointer transition ${
                    selectedAction === 'agent_breach_refund'
                      ? 'border-rose-600 bg-rose-50/70 ring-2 ring-rose-500/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="escrowAction"
                    checked={selectedAction === 'agent_breach_refund'}
                    onChange={() => setSelectedAction('agent_breach_refund')}
                    className="mt-1 accent-rose-600"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-rose-900 flex items-center gap-1">
                      <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                      4. Môi giới / Chủ nhà hủy bán (Lỗi bên bán — Điều 328 BLDS)
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      <strong>Hoàn cọc 100% từ quỹ Escrow về cho Khách</strong>,{' '}
                      <strong className="text-rose-700">tạm gỡ tin đăng vi phạm</strong>, gửi cảnh cáo môi giới &amp;
                      lập biên bản làm căn cứ yêu cầu phạt cọc gấp đôi.
                    </p>
                  </div>
                </label>
              </div>

              {/* Admin Resolution Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Kết luận / Lý do phân xử của Admin (lưu vào biên bản):
                </label>
                <textarea
                  rows={2}
                  value={adminReason}
                  onChange={(e) => setAdminReason(e.target.value)}
                  placeholder="Nhập ghi chú kết luận của quản trị viên (không bắt buộc — sẽ dùng mẫu chuẩn nếu để trống)..."
                  className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTx(null)}
                  disabled={submittingAction}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  onClick={handleSubmitEscrowResolution}
                  disabled={submittingAction}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50"
                >
                  {submittingAction ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Đang thực thi...</span>
                    </>
                  ) : (
                    <>
                      <Gavel className="h-3.5 w-3.5" />
                      <span>Xác nhận quyết định phân xử</span>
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
