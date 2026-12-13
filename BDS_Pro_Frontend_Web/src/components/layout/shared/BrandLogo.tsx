import { Link } from 'react-router-dom'
import { BrandMark } from '@/components/common/BrandMark'

interface BrandLogoProps {
  to: string
  badge?: string
  title?: string
  subtitle?: string
  size?: 'sm' | 'md' | 'lg'
  variant?: 'light' | 'dark'
}

export function BrandLogo({
  to,
  title = 'BDS Pro',
  subtitle,
  size = 'md',
  variant = 'light',
}: BrandLogoProps) {
  const titleCls =
    size === 'sm' ? 'text-base sm:text-lg' : size === 'lg' ? 'text-2xl' : 'text-lg'
  const isDark = variant === 'dark'

  const renderTitle = () => {
    if (title === 'BDS Pro') {
      return (
        <>
          <span className={isDark ? 'text-white' : 'text-slate-900'}>BDS </span>
          <span className={isDark ? 'text-emerald-400' : 'text-brand-600'}>Pro</span>
        </>
      )
    }
    return title
  }

  return (
    <Link to={to} className="group flex shrink-0 items-center gap-2.5">
      <BrandMark
        size={size}
        title={title}
        className="transition-transform duration-200 group-hover:scale-105"
      />
      <div className="min-w-0">
        <p
          className={`truncate font-extrabold tracking-tight leading-tight ${
            isDark ? 'text-white' : 'text-slate-900'
          } ${titleCls}`}
        >
          {renderTitle()}
        </p>
        {subtitle && (
          <p className={`truncate text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {subtitle}
          </p>
        )}
      </div>
    </Link>
  )
}
