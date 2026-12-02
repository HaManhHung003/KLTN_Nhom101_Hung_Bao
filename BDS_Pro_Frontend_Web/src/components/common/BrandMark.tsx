import { useId } from 'react'

export interface BrandMarkProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  className?: string
  title?: string
}

const SIZE_CLASSES: Record<NonNullable<BrandMarkProps['size']>, string> = {
  xs: 'h-7 w-7',
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
  xl: 'h-14 w-14',
}

/**
 * Biểu tượng vuông chính thức của hệ thống BDS Pro.
 * Kết hợp mái nhà kiến trúc, tòa tháp hiện đại và điểm nhấn kim cương vàng.
 */
export function BrandMark({ size = 'md', className = '', title = 'BDS Pro' }: BrandMarkProps) {
  const uid = useId().replace(/:/g, '')
  const bgId = `bds-bg-${uid}`
  const sheenId = `bds-sheen-${uid}`
  const goldId = `bds-gold-${uid}`

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label={title}
      className={`shrink-0 drop-shadow-sm ${SIZE_CLASSES[size]} ${className}`}
    >
      <defs>
        <linearGradient id={bgId} x1="4" y1="2" x2="60" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="52%" stopColor="#059669" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
        <linearGradient id={sheenId} x1="32" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={goldId} x1="28" y1="17" x2="36" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      {/* Rounded Square Badge */}
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} />
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${sheenId})`} />
      <rect x="3" y="3" width="58" height="58" rx="15" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="1.5" />

      {/* Architectural Pitched Roof */}
      <path
        d="M12.5 28.5L32 13L51.5 28.5"
        stroke="#FFFFFF"
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Golden Diamond Accent */}
      <path d="M32 18.2L34.6 20.8L32 23.4L29.4 20.8L32 18.2Z" fill={`url(#${goldId})`} />

      {/* Primary Tower */}
      <rect x="20" y="27" width="11.5" height="23" rx="2" fill="#FFFFFF" />
      <rect x="22.3" y="30.5" width="2.8" height="3.2" rx="0.7" fill="#059669" />
      <rect x="26.4" y="30.5" width="2.8" height="3.2" rx="0.7" fill="#059669" />
      <rect x="22.3" y="36" width="2.8" height="3.2" rx="0.7" fill="#059669" />
      <rect x="26.4" y="36" width="2.8" height="3.2" rx="0.7" fill="#059669" />
      <rect x="24" y="42.5" width="3.5" height="7.5" rx="1.1" fill="#FBBF24" />

      {/* Secondary Tower */}
      <rect x="33.5" y="32" width="10.5" height="18" rx="2" fill="#A7F3D0" />
      <rect x="35.7" y="35.3" width="2.4" height="2.8" rx="0.6" fill="#047857" />
      <rect x="39.4" y="35.3" width="2.4" height="2.8" rx="0.6" fill="#047857" />
      <rect x="35.7" y="40.3" width="2.4" height="2.8" rx="0.6" fill="#047857" />
      <rect x="39.4" y="40.3" width="2.4" height="2.8" rx="0.6" fill="#047857" />

      {/* Foundation Line */}
      <path d="M15.5 49.5H48.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  )
}
