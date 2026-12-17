import { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  Lock,
  Printer,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { transactionService, type DepositResponse } from '@/services/transaction.service';
import { formatPrice } from '@/utils/format';
import type { Property } from '@/types';
import { CLIENT_ROUTES } from '@/config/routes';

interface DepositModalProps {
  property: Property;
  onClose: () => void;
  onSuccess?: (res: DepositResponse) => void;
}

export function DepositModal({ property, onClose, onSuccess }: DepositModalProps) {
  const navigate = useNavigate();
  const { user } = useAuth();

  const isRent = property.transactionType === 'rent';
  const defaultAmount = isRent ? 5_000_000 : 50_000_000;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [depositAmount, setDepositAmount] = useState<number>(defaultAmount);
  const [customAmountStr, setCustomAmountStr] = useState<string>('');
  const [buyerName, setBuyerName] = useState<string>(user?.name || '');
  const [buyerPhone, setBuyerPhone] = useState<string>(user?.phone || '');
  const [buyerIdCard, setBuyerIdCard] = useState<string>('079201008899');
  const [note, setNote] = useState<string>('Cam kết giữ chỗ trong 7 ngày để thẩm định pháp lý & công chứng');
  const [agreeTerms, setAgreeTerms] = useState<boolean>(true);

  // Payment method: 'bank' (VietQR), 'vnpay', 'momo'
  const [paymentMethod, setPaymentMethod] = useState<'bank' | 'vnpay' | 'momo'>('bank');
  const PAYMENT_TIMEOUT_SECONDS = 5 * 60; // 5 phút tự động hủy nếu chưa chuyển khoản
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [isPaymentVerified, setIsPaymentVerified] = useState<boolean>(false);
  const [isAlreadyDeposited, setIsAlreadyDeposited] = useState<boolean>(property.status === 'sold');
  const [secondsLeft, setSecondsLeft] = useState<number>(PAYMENT_TIMEOUT_SECONDS);
  const [isExpired, setIsExpired] = useState<boolean>(false);
  const [sessionNonce, setSessionNonce] = useState<number>(0);
  const [depositResult, setDepositResult] = useState<DepositResponse | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Escrow Bank Details for VietQR (Tài khoản nhận cọc ký quỹ)
  const ESCROW_BANK = {
    bankName: 'VPBank (Ngân hàng TMCP Việt Nam Thịnh Vượng)',
    accountNumber: '0332536815',
    accountName: 'CAO VAN BAO',
    transferContent: `BDSCOC ${property.id.slice(-6).toUpperCase()}`,
  };

  const vietQrUrl = `https://img.vietqr.io/image/vpbank-0332536815-compact.png?amount=${depositAmount}&addInfo=${encodeURIComponent(
    ESCROW_BANK.transferContent,
  )}&accountName=${encodeURIComponent(ESCROW_BANK.accountName)}`;

  // MoMo Wallet Details
  const MOMO_WALLET = {
    phone: '0332536815',
    accountName: 'Cao Văn Bảo',
    transferContent: `BDSCOC ${property.id.slice(-6).toUpperCase()}`,
  };

  const momoQrData = `2|99|0332536815|CAO VAN BAO||0|0|${depositAmount}|${MOMO_WALLET.transferContent}|transfer_myqr`;
  const momoQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(momoQrData)}`;
  const momoDeepLink = `momo://?action=transfer&phone=0332536815&amount=${depositAmount}&note=${encodeURIComponent(
    MOMO_WALLET.transferContent,
  )}`;

  // Kiểm tra BĐS đã có khách hàng khác đặt cọc hay chưa ngay khi mở modal
  useEffect(() => {
    let mounted = true;
    transactionService
      .checkPaymentStatus(property.id)
      .then((res) => {
        if (mounted && (res?.alreadyDeposited || property.status === 'sold')) {
          setIsAlreadyDeposited(true);
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [property.id, property.status]);

  const formatCountdown = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Đếm ngược 5 phút & tự động lắng nghe trạng thái thanh toán từ SePay Webhook (Polling 2.5s)
  useEffect(() => {
    if (step !== 2) return;

    let isMounted = true;
    setIsPaymentVerified(false);
    setIsExpired(false);
    setSecondsLeft(PAYMENT_TIMEOUT_SECONDS);

    const step2OpenedAt = Date.now();
    const expiresAt = step2OpenedAt + PAYMENT_TIMEOUT_SECONDS * 1000;

    let pollInterval: ReturnType<typeof setInterval> | null = null;

    const countdownInterval = setInterval(() => {
      if (!isMounted) return;
      const remaining = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        clearInterval(countdownInterval);
        if (pollInterval) clearInterval(pollInterval);
        setIsExpired(true);
      }
    }, 1000);

    pollInterval = setInterval(async () => {
      if (Date.now() >= expiresAt) {
        if (pollInterval) clearInterval(pollInterval);
        return;
      }
      try {
        const res = await transactionService.checkPaymentStatus(property.id, step2OpenedAt);
        if (res?.expired && isMounted) {
          clearInterval(countdownInterval);
          if (pollInterval) clearInterval(pollInterval);
          setSecondsLeft(0);
          setIsExpired(true);
          return;
        }
        if (res?.isPaid && isMounted) {
          clearInterval(countdownInterval);
          if (pollInterval) clearInterval(pollInterval);
          setIsPaymentVerified(true);
          if (res.amount && Number(res.amount) > 0) {
            setDepositAmount(Number(res.amount));
          }
          const autoResult: DepositResponse = {
            success: true,
            message: 'Tự động xác thực thanh toán thành công qua SePay Gateway!',
            receiptId: res.receiptId || `REC_SEPAY_${Date.now()}`,
            transaction: res.transaction,
            deal: res.transaction?.deal,
            property: {
              id: property.id,
              title: property.title,
              price: property.price,
              address: property.address,
              image: property.images?.[0] || (property as any).media?.[0]?.url || null,
            },
          };
          setDepositResult(autoResult);
          setStep(3);
          if (onSuccess) onSuccess(autoResult);
        }
      } catch (err) {
        // bỏ qua lỗi gián đoạn mạng khi polling
      }
    }, 2500);

    return () => {
      isMounted = false;
      clearInterval(countdownInterval);
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [step, property.id, property, onSuccess, sessionNonce]);

  const handleSimulatePayment = async () => {
    try {
      setIsSimulating(true);
      await transactionService.simulateSepayPayment(property.id, depositAmount);
    } catch (err: any) {
      console.error('Lỗi khi giả lập SePay:', err);
      alert('Không thể kích hoạt giả lập SePay: ' + (err.response?.data?.message || err.message));
    } finally {
      setIsSimulating(false);
    }
  };

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleConfirmPayment = async () => {
    if (!agreeTerms) {
      alert('Vui lòng đồng ý với điều khoản ký quỹ đặt cọc an toàn!');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await transactionService.createDeposit({
        propertyId: property.id,
        agentId: property.ownerId,
        amount: depositAmount,
        method: paymentMethod,
        buyerName: buyerName.trim() || user?.name || 'Khách hàng',
        buyerPhone: buyerPhone.trim() || user?.phone || '0901234567',
        note: `${note} (CMND/CCCD: ${buyerIdCard})`,
      });

      const normalizedResult: DepositResponse = {
        success: true,
        message: res?.message || 'Đặt cọc giữ chỗ thành công qua tài khoản ký quỹ sàn BDS Pro',
        receiptId: res?.receiptId || res?.transaction?.receiptId || `REC_${Date.now()}`,
        transaction: res?.transaction || null,
        deal: res?.deal || null,
        property: res?.property || {
          id: property.id,
          title: property.title,
          price: property.price,
          address: property.address,
          image: property.images?.[0] || (property as any).media?.[0]?.url || null,
        },
      };

      setDepositResult(normalizedResult);
      setStep(3);
      if (onSuccess) onSuccess(normalizedResult);
    } catch (err: any) {
      console.error('Lỗi khi đặt cọc:', err);
      alert(err?.response?.data?.message || err?.message || 'Có lỗi xảy ra khi tạo giao dịch đặt cọc. Vui lòng thử lại!');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrintReceipt = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Biên lai đặt cọc ký quỹ - BDS Pro</title>
          <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 40px; color: #1e293b; }
            .header { text-align: center; border-bottom: 2px solid #059669; padding-bottom: 20px; }
            .logo { font-size: 26px; font-weight: 800; color: #059669; letter-spacing: -0.5px; }
            .title { font-size: 20px; font-weight: 700; margin-top: 10px; text-transform: uppercase; }
            .receipt-no { color: #64748b; font-size: 13px; margin-top: 4px; }
            .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin: 24px 0; }
            .row { display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 14px; }
            .label { color: #64748b; font-weight: 500; }
            .value { font-weight: 700; color: #0f172a; text-align: right; }
            .stamp { text-align: right; margin-top: 40px; }
            .stamp-badge { display: inline-block; border: 3px double #059669; color: #059669; padding: 8px 16px; border-radius: 8px; font-weight: 800; text-transform: uppercase; transform: rotate(-5deg); }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="logo">BDS PRO — HỆ THỐNG GIAO DỊCH BẤT ĐỘNG SẢN</div>
            <div class="title">BIÊN LAI XÁC NHẬN KÝ QUỸ ĐẶT CỌC GIỮ CHỖ (ESCROW)</div>
            <div class="receipt-no">Mã biên nhận: ${depositResult?.receiptId || 'REC_' + Date.now()}</div>
          </div>
          <div class="box">
            <div class="row"><span class="label">Bất động sản:</span><span class="value">${property.title}</span></div>
            <div class="row"><span class="label">Địa chỉ:</span><span class="value">${property.address}, ${property.district}, ${property.city}</span></div>
            <div class="row"><span class="label">Hình thức giao dịch:</span><span class="value">${isRent ? 'Cho thuê căn hộ' : 'Mua bán nhà đất'}</span></div>
            <div class="row"><span class="label">Tổng giá trị niêm yết:</span><span class="value">${formatPrice(property.price, property.transactionType)}</span></div>
            <hr style="border: none; border-top: 1px dashed #cbd5e1; margin: 16px 0;" />
            <div class="row"><span class="label">Họ tên người đặt cọc:</span><span class="value">${buyerName}</span></div>
            <div class="row"><span class="label">Số điện thoại liên hệ:</span><span class="value">${buyerPhone}</span></div>
            <div class="row"><span class="label">Số CCCD / CMND:</span><span class="value">${buyerIdCard}</span></div>
            <div class="row"><span class="label">Số tiền ký quỹ đặt cọc:</span><span class="value" style="font-size: 18px; color: #059669;">${depositAmount.toLocaleString('vi-VN')} VNĐ</span></div>
            <div class="row"><span class="label">Phương thức thanh toán:</span><span class="value">${paymentMethod === 'bank' ? 'Chuyển khoản VietQR' : paymentMethod === 'momo' ? 'Ví điện tử MoMo' : 'Cổng VNPay'}</span></div>
            <div class="row"><span class="label">Tài khoản thụ hưởng Escrow:</span><span class="value">${paymentMethod === 'momo' ? 'Ví MoMo: 0332536815 (CAO VĂN BẢO)' : 'VPBank: 0332536815 (CAO VĂN BẢO)'}</span></div>
            <div class="row"><span class="label">Tình trạng ký quỹ:</span><span class="value" style="color: #059669;">Đã nạp vào tài khoản Escrow sàn BDS Pro</span></div>
            <div class="row"><span class="label">Thời gian xác nhận:</span><span class="value">${new Date().toLocaleString('vi-VN')}</span></div>
          </div>
          <div class="stamp">
            <div class="stamp-badge">✓ ĐÃ KÝ QUỸ BẢO ĐẢM 100%<br/><span style="font-size: 10px;">BDS PRO ESCROW VERIFIED</span></div>
            <p style="margin-top: 8px; font-size: 13px; font-weight: bold; color: #334155;">ĐẠI DIỆN SÀN GIAO DỊCH BDS PRO</p>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl max-h-[96vh] flex flex-col overflow-hidden rounded-3xl bg-white shadow-2xl border border-slate-100">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-emerald-600 to-teal-700 px-5 py-3 text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur-md">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold">Đặt cọc an toàn &amp; Ký quỹ Escrow</h2>
              <p className="text-[11px] text-emerald-100">
                {step === 1 && 'Bước 1/3: Thỏa thuận & Chọn mức tiền cọc'}
                {step === 2 && 'Bước 2/3: Chọn cổng thanh toán & Quét mã'}
                {step === 3 && 'Bước 3/3: Biên lai xác nhận ký quỹ thành công'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-white/80 hover:bg-white/20 hover:text-white transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* ──────── STEP 1: CHỌN MỨC TIỀN CỌC & THÔNG TIN ──────── */}
          {step === 1 && (
            <div className="space-y-3.5">
              {/* Property Card Summary */}
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                <img
                  src={property.images?.[0] || 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800'}
                  alt={property.title}
                  className="h-16 w-20 rounded-xl object-cover shrink-0 shadow-xs"
                />
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {isRent ? 'Căn hộ cho thuê' : 'Bất động sản mua bán'}
                  </span>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate mt-0.5">{property.title}</h4>
                  <p className="text-[11px] text-slate-500 truncate">
                    📍 {property.address}, {property.district}, {property.city}
                  </p>
                  <p className="text-xs sm:text-sm font-extrabold text-emerald-700 mt-0.5">
                    Giá niêm yết: {formatPrice(property.price, property.transactionType)}
                  </p>
                </div>
              </div>

              {/* Deposit Presets */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  1. Chọn số tiền đặt cọc giữ chỗ
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(isRent ? [5_000_000, 10_000_000, 15_000_000] : [50_000_000, 100_000_000, 200_000_000]).map(
                    (amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setDepositAmount(amt);
                          setCustomAmountStr('');
                        }}
                        className={`rounded-xl border p-2 text-center transition cursor-pointer ${
                          depositAmount === amt && !customAmountStr
                            ? 'border-emerald-600 bg-emerald-50/80 text-emerald-900 ring-2 ring-emerald-500/30 font-bold'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-semibold'
                        }`}
                      >
                        <p className="text-xs sm:text-sm">{(amt / 1_000_000).toLocaleString('vi-VN')} triệu</p>
                        <p className="text-[10px] text-slate-500">
                          {isRent ? `${amt / 5_000_000} tháng cọc` : 'Cọc mua nhà'}
                        </p>
                      </button>
                    ),
                  )}
                </div>

                {/* Custom Amount input */}
                <div className="mt-2">
                  <input
                    type="number"
                    value={customAmountStr}
                    placeholder="Hoặc tự nhập số tiền cọc tùy chỉnh (VNĐ)..."
                    onChange={(e) => {
                      setCustomAmountStr(e.target.value);
                      const n = parseInt(e.target.value, 10);
                      if (!isNaN(n) && n > 0) setDepositAmount(n);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white"
                  />
                </div>
              </div>

              {/* Buyer Contact Information */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  2. Thông tin pháp lý người đặt cọc
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500">Họ và tên</span>
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      className="mt-0.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500">Số điện thoại</span>
                    <input
                      type="text"
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      placeholder="0901234567"
                      className="mt-0.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500">Số CCCD / CMND</span>
                    <input
                      type="text"
                      value={buyerIdCard}
                      onChange={(e) => setBuyerIdCard(e.target.value)}
                      placeholder="079201008899"
                      className="mt-0.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Note / Terms */}
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Thỏa thuận / Ghi chú đặt cọc</span>
                <textarea
                  rows={1}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-0.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              {/* Escrow Guarantee Box */}
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-emerald-800 font-bold text-xs">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Cơ chế bảo vệ tiền cọc trung gian (BDS Pro Escrow)</span>
                </div>
                <p className="text-[11px] text-emerald-700 leading-snug">
                  Tiền cọc được lưu trữ an toàn trong tài khoản ký quỹ của Sàn và chỉ giải ngân khi hai bên ký hợp đồng chính thức.
                </p>
                <label className="flex items-center gap-2 pt-0.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-[11px] font-semibold text-slate-800">
                    Tôi đã đọc và đồng ý với điều khoản ký quỹ đặt cọc an toàn
                  </span>
                </label>
              </div>

              {/* Already Deposited Warning */}
              {isAlreadyDeposited && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Bất động sản này đã có khách đặt cọc thành công!</p>
                    <p className="text-[11px] text-rose-700 mt-0.5">
                      Hệ thống tự động khóa đặt cọc để tránh trùng lặp giao dịch. Vui lòng chọn bất động sản khác.
                    </p>
                  </div>
                </div>
              )}

              {/* Action Button */}
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={isAlreadyDeposited || !agreeTerms || depositAmount <= 0}
                className={`w-full rounded-xl py-2.5 text-sm font-bold text-white transition ${
                  isAlreadyDeposited
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                    : 'bg-gradient-to-r from-emerald-600 to-teal-600 shadow-md shadow-emerald-600/20 hover:from-emerald-700 hover:to-teal-700 cursor-pointer'
                } disabled:opacity-70`}
              >
                {isAlreadyDeposited
                  ? 'Bất động sản đã được đặt cọc — Không thể tiếp tục'
                  : `Tiến hành thanh toán (${depositAmount.toLocaleString('vi-VN')} đ) →`}
              </button>
            </div>
          )}

          {/* ──────── STEP 2: CHỌN CỔNG THANH TOÁN & QUÉT MÃ ──────── */}
          {step === 2 && (
            <div className="space-y-3">
              {/* Method Switcher (1 gọn hàng) */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('bank')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 transition cursor-pointer ${
                    paymentMethod === 'bank'
                      ? 'border-emerald-600 bg-emerald-50/80 text-emerald-800 ring-2 ring-emerald-500/20 font-bold'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <QrCode className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span className="text-xs whitespace-nowrap">VietQR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('vnpay')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 transition cursor-pointer ${
                    paymentMethod === 'vnpay'
                      ? 'border-sky-600 bg-sky-50 text-sky-800 ring-2 ring-sky-500/20 font-bold'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <CreditCard className="h-4 w-4 text-sky-600 shrink-0" />
                  <span className="text-xs whitespace-nowrap">VNPay</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('momo')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 transition cursor-pointer ${
                    paymentMethod === 'momo'
                      ? 'border-pink-600 bg-pink-50 text-pink-800 ring-2 ring-pink-500/20 font-bold'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Smartphone className="h-4 w-4 text-pink-600 shrink-0" />
                  <span className="text-xs whitespace-nowrap">Ví MoMo</span>
                </button>
              </div>

              {/* PAYMENT VIEW: VIETQR */}
              {paymentMethod === 'bank' && (
                <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    {/* QR Code Column */}
                    <div className="relative flex flex-col items-center justify-center rounded-xl bg-white p-3 shadow-xs border border-slate-100 overflow-hidden">
                      <img
                        src={vietQrUrl}
                        alt="Mã VietQR đặt cọc BDS Pro"
                        className={`h-40 w-40 object-contain rounded-lg transition ${
                          isExpired ? 'blur-sm opacity-30 grayscale' : ''
                        }`}
                      />
                      {isExpired && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/70 px-3 text-center">
                          <AlertTriangle className="h-7 w-7 text-rose-600 mb-1" />
                          <p className="text-xs font-extrabold text-rose-700">Mã QR đã hết hạn</p>
                          <p className="text-[10px] text-slate-600 mt-0.5">Giao dịch đã tự hủy sau 5 phút</p>
                        </div>
                      )}
                      <p className="mt-1.5 text-center text-[11px] font-medium text-slate-500">
                        {isExpired ? 'Vui lòng tạo lại giao dịch mới' : 'Quét mã bằng App Ngân hàng bất kỳ'}
                      </p>
                    </div>

                    {/* Bank Info Details Column */}
                    <div className="space-y-2 text-xs">
                      <div className="rounded-xl bg-white px-3 py-2 border border-slate-100">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Ngân hàng thụ hưởng</span>
                        <p className="font-bold text-slate-800 text-xs">{ESCROW_BANK.bankName}</p>
                      </div>

                      <div className="rounded-xl bg-white px-3 py-2 border border-slate-100 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400">Số tài khoản Ký quỹ</span>
                          <p className="font-mono text-sm font-extrabold text-emerald-700">
                            {ESCROW_BANK.accountNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(ESCROW_BANK.accountNumber, 'acc')}
                          className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-emerald-100 hover:text-emerald-700 transition cursor-pointer"
                          title="Sao chép STK"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="rounded-xl bg-white px-3 py-2 border border-slate-100 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400">Số tiền đặt cọc</span>
                          <p className="text-sm font-extrabold text-slate-900">
                            {depositAmount.toLocaleString('vi-VN')} VNĐ
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(depositAmount.toString(), 'amt')}
                          className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-emerald-100 hover:text-emerald-700 transition cursor-pointer"
                          title="Sao chép số tiền"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="rounded-xl bg-white px-3 py-2 border border-slate-100 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400">Nội dung chuyển khoản</span>
                          <p className="font-mono font-bold text-indigo-700">{ESCROW_BANK.transferContent}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(ESCROW_BANK.transferContent, 'content')}
                          className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-emerald-100 hover:text-emerald-700 transition cursor-pointer"
                          title="Sao chép nội dung"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {copiedField && (
                        <p className="text-center text-[11px] font-bold text-emerald-600">✓ Đã sao chép!</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* PAYMENT VIEW: MOMO PAY */}
              {paymentMethod === 'momo' && (
                <div className="rounded-2xl border border-pink-200/90 bg-gradient-to-b from-pink-50/80 to-white p-3.5 shadow-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    {/* QR Code Column */}
                    <div className="flex flex-col items-center justify-center rounded-xl bg-white p-3 shadow-xs border border-pink-100">
                      <div className="relative">
                        <img
                          src={momoQrUrl}
                          alt="Mã MoMo QR đặt cọc BDS Pro"
                          className="h-40 w-40 object-contain rounded-lg"
                        />
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="h-8 w-8 rounded-lg bg-white shadow-md p-1 flex items-center justify-center border border-pink-100">
                            <span className="text-[9px] font-black text-[#a50064]">momo</span>
                          </div>
                        </div>
                      </div>
                      <p className="mt-1.5 text-center text-[11px] font-medium text-slate-500">
                        Mở App MoMo quét mã QR thanh toán
                      </p>
                    </div>

                    {/* MoMo Info Details Column */}
                    <div className="space-y-2 text-xs">
                      <div className="rounded-xl bg-white px-3 py-2 border border-pink-100/80 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400">SĐT Ví MoMo ({MOMO_WALLET.accountName})</span>
                          <p className="font-mono text-sm font-extrabold text-[#a50064]">
                            {MOMO_WALLET.phone}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(MOMO_WALLET.phone, 'momo_phone')}
                          className="rounded-lg bg-pink-50 p-1.5 text-[#a50064] hover:bg-pink-100 transition cursor-pointer"
                          title="Sao chép SĐT MoMo"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="rounded-xl bg-white px-3 py-2 border border-pink-100/80 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400">Số tiền đặt cọc</span>
                          <p className="text-sm font-extrabold text-slate-900">
                            {depositAmount.toLocaleString('vi-VN')} VNĐ
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(depositAmount.toString(), 'momo_amt')}
                          className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-pink-100 hover:text-[#a50064] transition cursor-pointer"
                          title="Sao chép số tiền"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="rounded-xl bg-white px-3 py-2 border border-pink-100/80 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400">Lời nhắn chuyển tiền</span>
                          <p className="font-mono font-bold text-[#a50064]">{MOMO_WALLET.transferContent}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(MOMO_WALLET.transferContent, 'momo_msg')}
                          className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-pink-100 hover:text-[#a50064] transition cursor-pointer"
                          title="Sao chép lời nhắn"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <a
                        href={momoDeepLink}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-pink-100 py-2 text-xs font-bold text-[#a50064] hover:bg-pink-200 transition"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        <span>Mở trực tiếp trên App MoMo</span>
                      </a>

                      {copiedField && (
                        <p className="text-center text-[11px] font-bold text-[#a50064]">✓ Đã sao chép!</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* PAYMENT VIEW: VNPAY SANDBOX */}
              {paymentMethod === 'vnpay' && (
                <div className="rounded-2xl border border-sky-200/90 bg-gradient-to-b from-sky-50/80 to-white p-5 text-center space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-md">
                    <CreditCard className="h-6 w-6" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-slate-900 text-sm">Cổng thanh toán điện tử VNPay</h4>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                      Hỗ trợ thẻ ATM nội địa (Vietcombank, BIDV, Agribank, Vietinbank...) và thẻ quốc tế Visa / MasterCard.
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3 border border-sky-100 max-w-sm mx-auto">
                    <span className="text-xs text-slate-500">Số tiền đặt cọc giữ chỗ:</span>
                    <p className="text-lg font-black text-sky-700 mt-0.5">
                      {depositAmount.toLocaleString('vi-VN')} VNĐ
                    </p>
                  </div>
                </div>
              )}

              {/* Realtime Auto-Detection Notice (SePay Webhook) + 5-min Countdown */}
              <div
                className={`flex flex-col sm:flex-row items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                  isExpired
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-emerald-50/90 border-emerald-200/90 text-emerald-900'
                }`}
              >
                <div className="flex items-center gap-2">
                  {isExpired ? (
                    <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                  ) : (
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                    </span>
                  )}
                  <div>
                    <p className="font-bold flex flex-wrap items-center gap-1.5 text-xs">
                      <span>{isExpired ? 'Giao dịch đã tự động hủy' : 'SePay Webhook tự động'}</span>
                      {!isExpired && (
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                            secondsLeft <= 60
                              ? 'bg-rose-100 text-rose-700 animate-pulse'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          <span>Còn {formatCountdown(secondsLeft)}</span>
                        </span>
                      )}
                    </p>
                    <p className={`text-[11px] ${isExpired ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {isExpired
                        ? 'Quá 5 phút chưa nhận được chuyển khoản. Vui lòng tạo lại giao dịch mới.'
                        : 'Tự động xác nhận trong 1–3 giây khi nhận tiền (tự hủy sau 5 phút nếu chưa chuyển).'}
                    </p>
                  </div>
                </div>

                {/* Simulate Button for Demo */}
                {!isExpired && (
                  <button
                    type="button"
                    onClick={handleSimulatePayment}
                    disabled={isSimulating || isExpired}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-1.5 font-bold text-emerald-700 border border-emerald-300 shadow-xs hover:bg-emerald-100 hover:text-emerald-900 transition cursor-pointer text-[11px] whitespace-nowrap disabled:opacity-50"
                    title="Nhấn để giả lập biến động số dư SePay tự động phát hiện cọc"
                  >
                    {isSimulating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    )}
                    <span>Test nhận tiền tự động (Demo)</span>
                  </button>
                )}
              </div>

              {/* Navigation Buttons */}
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  disabled={isSubmitting}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  ← Quay lại
                </button>
                {isExpired ? (
                  <button
                    type="button"
                    onClick={() => setSessionNonce((n) => n + 1)}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-rose-600/20 hover:bg-rose-700 transition cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Tạo lại phiên chuyển khoản mới (5 phút)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleConfirmPayment}
                    disabled={!isPaymentVerified || isSubmitting}
                    title={
                      isPaymentVerified
                        ? 'Đã nhận tiền, xem biên lai'
                        : 'Nút tự động xác nhận khi SePay báo tiền đã vào tài khoản ký quỹ'
                    }
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs sm:text-sm font-bold transition ${
                      !isPaymentVerified
                        ? 'bg-slate-200 text-slate-500 cursor-not-allowed shadow-none'
                        : paymentMethod === 'momo'
                        ? 'bg-gradient-to-r from-[#a50064] to-[#d82d8b] text-white shadow-md shadow-pink-600/20 hover:opacity-95 cursor-pointer'
                        : paymentMethod === 'vnpay'
                        ? 'bg-gradient-to-r from-sky-600 to-blue-700 text-white shadow-md shadow-sky-600/20 hover:opacity-95 cursor-pointer'
                        : 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/20 hover:from-emerald-700 hover:to-teal-700 cursor-pointer'
                    } disabled:opacity-80`}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-white" />
                        <span>Đang xác nhận giao dịch...</span>
                      </>
                    ) : !isPaymentVerified ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                        <span>Đang chờ SePay tự động xác nhận ({formatCountdown(secondsLeft)})...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Đã xác nhận chuyển tiền ký quỹ</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ──────── STEP 3: BIÊN LAI XÁC NHẬN KÝ QUỸ THÀNH CÔNG ──────── */}
          {step === 3 && (
            <div className="space-y-4 text-center py-1 animate-in zoom-in-95 duration-200">
              {/* Green Stamp Icon */}
              <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 shadow-inner">
                <ShieldCheck className="h-8 w-8" />
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white text-[10px] font-bold ring-2 ring-white">
                  ✓
                </span>
              </div>

              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Ký quỹ đặt cọc thành công!</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mã biên lai giao dịch:{' '}
                  <strong className="font-mono text-emerald-700">
                    #{depositResult?.receiptId || `REC_${Date.now()}`}
                  </strong>
                </p>
              </div>

              {/* Summary Details Ticket */}
              <div className="rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/50 p-4 text-left text-xs space-y-2">
                <div className="flex justify-between items-center border-b border-emerald-100 pb-2">
                  <span className="text-slate-500">Căn hộ đặt cọc:</span>
                  <span className="font-bold text-slate-900 truncate max-w-[280px]">{property.title}</span>
                </div>
                <div className="flex justify-between items-center border-b border-emerald-100 pb-2">
                  <span className="text-slate-500">Người đặt cọc:</span>
                  <span className="font-bold text-slate-900">
                    {buyerName || user?.name || 'Khách hàng'} ({buyerPhone || user?.phone || '—'})
                  </span>
                </div>
                <div className="flex justify-between items-center border-b border-emerald-100 pb-2">
                  <span className="text-slate-500">Số tiền ký quỹ:</span>
                  <span className="text-sm font-extrabold text-emerald-800">
                    {depositAmount.toLocaleString('vi-VN')} VNĐ
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Tình trạng bảo vệ tiền:</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    <Lock className="h-3 w-3" /> Đang giữ qua Escrow
                  </span>
                </div>
              </div>

              {/* Action Buttons: Print PDF & Navigate */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  <Printer className="h-4 w-4 text-emerald-600" />
                  <span>In biên lai / Hợp đồng cọc</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(CLIENT_ROUTES.deals);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition cursor-pointer"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Xem trong Giao dịch của tôi</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
