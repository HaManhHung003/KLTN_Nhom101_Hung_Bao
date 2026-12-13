import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Mail,
  Phone,
  Lock,
  User,
  KeyRound,
  CheckCircle2,
  ArrowLeft,
  RefreshCw,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react'
import { authService } from '@/services/auth.service'
import { BrandMark } from '@/components/common/BrandMark'
import { useAuth } from '@/context/AuthContext'
import { CLIENT_ROUTES } from '@/config/routes'

export function RegisterPage() {
  const navigate = useNavigate()
  const { setUser } = useAuth()

  // Form State
  const accountType = 'buyer';
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  // OTP State
  const [step, setStep] = useState<1 | 2 | 3>(1) // 1: Fill Form, 2: Enter OTP, 3: Success
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [timer, setTimer] = useState<number>(60)
  const [canResend, setCanResend] = useState<boolean>(false)

  // Loading & Errors
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [otpError, setOtpError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([])

  // Countdown timer for OTP resend
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>
    if (step === 2 && timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1)
      }, 1000)
    } else if (timer === 0) {
      setCanResend(true)
    }
    return () => clearInterval(interval)
  }, [step, timer])

  // Focus first OTP input when moving to Step 2
  useEffect(() => {
    if (step === 2) {
      setTimeout(() => {
        otpInputRefs.current[0]?.focus()
      }, 100)
    }
  }, [step])

  // Gửi OTP qua API backend (email thật)
  async function handleSendOtp(e?: React.FormEvent) {
    if (e) e.preventDefault()
    setError(null)

    // Validation Step 1
    if (!name.trim()) {
      setError('Vui lòng nhập Họ và tên.')
      return
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Vui lòng nhập Email hợp lệ.')
      return
    }
    if (!phone.trim()) {
      setError('Vui lòng nhập Số điện thoại.')
      return
    }
    if (!password) {
      setError('Vui lòng nhập Mật khẩu.')
      return
    }
    if (password.length < 8 || password.length > 16) {
      setError('Mật khẩu phải từ 8 đến 16 ký tự.')
      return
    }
    if (!/[A-Z]/.test(password)) {
      setError('Mật khẩu phải chứa ít nhất 1 chữ viết hoa (A-Z).')
      return
    }
    if (!/[a-z]/.test(password)) {
      setError('Mật khẩu phải chứa ít nhất 1 chữ viết thường (a-z).')
      return
    }
    if (!/\d/.test(password)) {
      setError('Mật khẩu phải chứa ít nhất 1 chữ số (0-9).')
      return
    }
    if (!/[^a-zA-Z0-9]/.test(password)) {
      setError('Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt (!@#$%^&*...).')
      return
    }
    if (!confirmPassword) {
      setError('Vui lòng nhập lại mật khẩu để xác nhận.')
      return
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu nhập lại không khớp với mật khẩu đã nhập.')
      return
    }

    setLoading(true)

    try {
      // Gọi API backend để sinh và gửi OTP qua email thật
      const res = await authService.sendOtp(email.trim(), name.trim(), phone.trim())
      setSuccessMsg(res.message)
      setOtpDigits(['', '', '', '', '', ''])
      setStep(2)
      setTimer(60)
      setCanResend(false)
      setOtpError(null)
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể gửi OTP. Vui lòng kiểm tra lại email hoặc thử sau.'
      setError(Array.isArray(msg) ? msg.join('; ') : msg)
    } finally {
      setLoading(false)
    }
  }

  // Handle OTP digit input changes
  function handleOtpChange(index: number, value: string) {
    if (!/^\d*$/.test(value)) return // Allow numbers only

    const newOtp = [...otpDigits]
    newOtp[index] = value.slice(-1) // Takes last character entered
    setOtpDigits(newOtp)
    if (otpError) setOtpError(null)

    // Auto-advance focus to next input
    if (value && index < 5) {
      otpInputRefs.current[index + 1]?.focus()
    }
  }

  // Handle backspace key on OTP inputs
  function handleOtpKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus()
    }
  }

  // Handle OTP paste
  function handleOtpPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    e.preventDefault()
    const pastedData = e.clipboardData.getData('text').trim()
    if (/^\d{6}$/.test(pastedData)) {
      const digits = pastedData.split('')
      setOtpDigits(digits)
      otpInputRefs.current[5]?.focus()
    }
  }

  // Gửi lại OTP
  async function handleResendOtp() {
    if (!canResend) return
    setLoading(true)
    setOtpError(null)
    try {
      await authService.sendOtp(email.trim(), name.trim(), phone.trim())
      setOtpDigits(['', '', '', '', '', ''])
      setTimer(60)
      setCanResend(false)
      otpInputRefs.current[0]?.focus()
      setSuccessMsg('Mã OTP mới đã được gửi. Vui lòng kiểm tra hộp thư.')
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể gửi lại OTP.'
      setOtpError(Array.isArray(msg) ? msg.join('; ') : msg)
    } finally {
      setLoading(false)
    }
  }

  // Xác thực OTP và hoàn tất đăng ký qua API backend
  async function handleVerifyAndRegister(e?: React.FormEvent) {
    if (e) e.preventDefault()
    setOtpError(null)

    const enteredOtp = otpDigits.join('')
    if (enteredOtp.length < 6) {
      setOtpError('Vui lòng nhập đủ 6 chữ số mã OTP.')
      return
    }

    setLoading(true)

    try {
      const res = await authService.verifyOtp({
        email: email.trim(),
        otp: enteredOtp,
        name: name.trim(),
        password,
        phone: phone.trim(),
        role: accountType,
      })

      if (res && res.user) {
        setUser(res.user)
      }
      setStep(3) // Chuyển sang màn hình thành công
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Xác thực OTP thất bại. Vui lòng thử lại.'
      setOtpError(Array.isArray(msg) ? msg.join('; ') : msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-50 via-emerald-50/20 to-slate-100 p-4 sm:p-8">
      {/* Nút quay lại trang chủ */}
      <div className="absolute left-6 top-6">
        <Link
          to={CLIENT_ROUTES.home}
          className="inline-flex items-center gap-2 rounded-xl bg-white/80 px-4 py-2 text-sm font-medium text-slate-600 shadow-sm backdrop-blur transition hover:bg-white hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Về trang chủ</span>
        </Link>
      </div>

      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl">
        {/* Header */}
        <div className="text-center">
          <Link to={CLIENT_ROUTES.home} className="group inline-flex items-center justify-center gap-2.5">
            <BrandMark size="xl" className="transition-transform duration-200 group-hover:scale-105" />
            <span className="text-2xl font-extrabold tracking-tight text-slate-900">
              BDS <span className="text-brand-600">Pro</span>
            </span>
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            {step === 1 && 'Tạo tài khoản mới'}
            {step === 2 && 'Xác thực Email OTP'}
            {step === 3 && 'Đăng ký thành công!'}
          </h1>
          <p className="mt-1.5 text-xs text-slate-500">
            {step === 1 && 'Điền thông tin và nhận mã xác thực OTP qua Email'}
            {step === 2 && `Mã xác thực 6 chữ số đã được gửi đến ${email}`}
            {step === 3 && 'Tài khoản của bạn đã được xác thực và sẵn sàng sử dụng'}
          </p>
        </div>

        {/* Wizard Steps Indicator */}
        <div className="mt-5 flex items-center justify-center gap-2">
          <div className={`h-2 flex-1 rounded-full transition-all ${step >= 1 ? 'bg-emerald-600' : 'bg-slate-200'}`} />
          <div className={`h-2 flex-1 rounded-full transition-all ${step >= 2 ? 'bg-emerald-600' : 'bg-slate-200'}`} />
          <div className={`h-2 flex-1 rounded-full transition-all ${step >= 3 ? 'bg-emerald-600' : 'bg-slate-200'}`} />
        </div>

        {/* STEP 1: FILL REGISTRATION FORM */}
        {step === 1 && (
          <div>
            {/* Account Type Notice: Cố định role Khách hàng */}
            <div className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5 text-xs flex items-start gap-3">
              <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                ✓
              </div>
              <div>
                <span className="font-bold text-emerald-950">Đăng ký tài khoản Khách hàng</span>
                <p className="mt-0.5 text-slate-600 text-[11px] leading-relaxed">
                  Dành cho người tìm mua & thuê bất động sản. Nếu bạn là <strong>Môi giới / Chủ BĐS</strong>, tài khoản công tác sẽ do <strong>Quản trị viên (Admin)</strong> xét duyệt và cấp phép.
                </p>
              </div>
            </div>

            {error && (
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form className="mt-5 space-y-4" onSubmit={handleSendOtp}>
              <div>
                <label className="text-xs font-bold text-slate-700">Họ và tên *</label>
                <div className="relative mt-1">
                  <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: Nguyễn Văn A"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Email *</label>
                <div className="relative mt-1">
                  <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Số điện thoại *</label>
                <div className="relative mt-1">
                  <Phone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0901234567"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Mật khẩu *</label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Ví dụ: Matkhau@123 (8-16 ký tự)"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-10 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {/* Password Criteria Checklist */}
                <div className="mt-2 space-y-1.5 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-500 border border-slate-100">
                  <p className="font-semibold text-slate-700">Yêu cầu bảo mật mật khẩu:</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <span className={`flex items-center gap-1 ${password.length >= 8 && password.length <= 16 ? 'text-emerald-600 font-semibold' : ''}`}>
                      {password.length >= 8 && password.length <= 16 ? '✓' : '•'} 8 - 16 ký tự
                    </span>
                    <span className={`flex items-center gap-1 ${/[A-Z]/.test(password) ? 'text-emerald-600 font-semibold' : ''}`}>
                      {/[A-Z]/.test(password) ? '✓' : '•'} Ít nhất 1 chữ hoa
                    </span>
                    <span className={`flex items-center gap-1 ${/[a-z]/.test(password) ? 'text-emerald-600 font-semibold' : ''}`}>
                      {/[a-z]/.test(password) ? '✓' : '•'} Ít nhất 1 chữ thường
                    </span>
                    <span className={`flex items-center gap-1 ${/\d/.test(password) ? 'text-emerald-600 font-semibold' : ''}`}>
                      {/\d/.test(password) ? '✓' : '•'} Ít nhất 1 số
                    </span>
                    <span className={`col-span-2 flex items-center gap-1 ${/[^a-zA-Z0-9]/.test(password) ? 'text-emerald-600 font-semibold' : ''}`}>
                      {/[^a-zA-Z0-9]/.test(password) ? '✓' : '•'} Ít nhất 1 ký tự đặc biệt (!@#$%^...)
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">Nhập lại mật khẩu *</label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu để xác nhận"
                    className={`w-full rounded-xl border py-2.5 pl-10 pr-10 text-sm outline-none focus:ring-2 ${
                      confirmPassword && password !== confirmPassword
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-500/20'
                        : 'border-slate-200 focus:border-emerald-500 focus:ring-emerald-500/20'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {confirmPassword && (
                  <p
                    className={`mt-1.5 text-[11px] font-semibold ${
                      password === confirmPassword ? 'text-emerald-600' : 'text-red-600'
                    }`}
                  >
                    {password === confirmPassword ? '✓ Mật khẩu xác nhận đã khớp' : '✕ Mật khẩu nhập lại chưa khớp'}
                  </p>
                )}
              </div>



              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Gửi mã xác thực OTP qua Email
              </button>
            </form>
          </div>
        )}

        {/* STEP 2: ENTER & VERIFY OTP CODE */}
        {step === 2 && (
          <div className="mt-5 space-y-5">
            {/* Thông báo gửi thành công */}
            {successMsg && (
              <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 text-center">
                <p className="text-xs text-blue-800 font-medium">📧 {successMsg}</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Kiểm tra hộp thư đến và cả thư mục <strong>Spam / Junk</strong> nếu không thấy.
                </p>
              </div>
            )}

            {otpError && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-800">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{otpError}</span>
              </div>
            )}

            {/* 6 Digit Input Boxes */}
            <div className="flex justify-center gap-2 sm:gap-3">
              {otpDigits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => { otpInputRefs.current[index] = el; }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  onPaste={index === 0 ? handleOtpPaste : undefined}
                  className="h-12 w-11 sm:h-14 sm:w-12 rounded-xl border border-slate-200 text-center text-xl font-bold outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 bg-slate-50/50 shadow-sm font-mono"
                />
              ))}
            </div>

            {/* Resend Timer & Actions */}
            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Đổi Email khác
              </button>

              {canResend ? (
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={loading}
                  className="flex items-center gap-1 font-bold text-emerald-600 hover:underline disabled:opacity-50"
                >
                  {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Gửi lại mã OTP
                </button>
              ) : (
                <span className="text-slate-400">
                  Gửi lại mã sau <strong className="font-mono text-slate-700">{timer}s</strong>
                </span>
              )}
            </div>

            {/* Submit Verification */}
            <button
              type="button"
              disabled={loading || otpDigits.join('').length < 6}
              onClick={handleVerifyAndRegister}
              className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition shadow-sm flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Xác nhận & Hoàn tất Đăng ký
            </button>
          </div>
        )}

        {/* STEP 3: SUCCESS SCREEN */}
        {step === 3 && (
          <div className="mt-6 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 border border-emerald-200">
              <CheckCircle2 className="h-10 w-10 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Chúc mừng {name}!</h2>
              <p className="mt-1 text-xs text-slate-500">
                Tài khoản <strong>{email}</strong> (Khách hàng tìm BĐS) đã xác thực thành công.
              </p>
            </div>
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  navigate('/client')
                }}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition shadow-sm"
              >
                Vào trang làm việc ngay →
              </button>
              <Link
                to="/login"
                className="block text-xs font-semibold text-slate-500 hover:text-slate-800 py-1"
              >
                Chuyển tới màn hình Đăng nhập
              </Link>
            </div>
          </div>
        )}

        {/* Footer Link */}
        {step < 3 && (
          <p className="mt-6 text-center text-xs text-slate-500">
            Đã có tài khoản?{' '}
            <Link to="/login" className="font-bold text-emerald-600 hover:underline">
              Đăng nhập ngay
            </Link>
          </p>
        )}
      </div>
    </div>
  )
}
