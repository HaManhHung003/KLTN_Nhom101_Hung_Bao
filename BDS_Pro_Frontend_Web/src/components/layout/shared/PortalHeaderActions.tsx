import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Calendar,
  ChevronDown,
  Heart,
  KeyRound,
  LogIn,
  ShoppingBag,
  User as UserIcon,
  UserCheck,
} from 'lucide-react';
import { LogoutButton } from '@/components/common/LogoutButton';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_ROUTES, BROKER_ROUTES, CLIENT_ROUTES } from '@/config/routes';
import { HeaderChatDropdown } from '@/components/chat/HeaderChatDropdown';

export function PortalHeaderActions({ hideRoleBadge = false }: { hideRoleBadge?: boolean } = {}) {
  const { user, actorRole } = useAuth();
  const [openNotif, setOpenNotif] = useState(false);
  const [openProfileMenu, setOpenProfileMenu] = useState(false);

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Khách
        </span>
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 shadow-sm"
        >
          <LogIn className="h-4 w-4 text-slate-500" />
          <span>Đăng nhập</span>
        </Link>
        <Link
          to="/register"
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-700 shadow-sm"
        >
          <UserIcon className="h-4 w-4" />
          <span>Đăng ký</span>
        </Link>
      </div>
    );
  }

  const roleLabelMap: Record<string, string> = {
    guest: 'Khách',
    user: '👤 Khách hàng (User)',
    host: '🏠 Môi giới/Chủ nhà (Host)',
    admin: '🛡️ Quản trị (Admin)',
  };

  const portalRouteMap: Record<string, string> = {
    user: CLIENT_ROUTES.home,
    host: BROKER_ROUTES.dashboard,
    admin: ADMIN_ROUTES.dashboard,
  };

  const profileRouteMap: Record<string, string> = {
    user: CLIENT_ROUTES.profile,
    host: BROKER_ROUTES.profile,
    admin: ADMIN_ROUTES.profile,
  };

  const currentProfileRoute = profileRouteMap[actorRole] || CLIENT_ROUTES.profile;

  const userAvatar =
    user.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name || 'User')}`;

  return (
    <div className="flex shrink-0 items-center gap-1 sm:gap-3">
      {/* Target Portal Link */}
      {!hideRoleBadge && actorRole !== 'guest' && (
        <Link
          to={portalRouteMap[actorRole] || CLIENT_ROUTES.home}
          className="hidden md:inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition"
        >
          <span>{roleLabelMap[actorRole]}</span>
        </Link>
      )}

      {/* Broker Chat Dropdown */}
      <HeaderChatDropdown />

      {/* Notifications */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setOpenNotif((v) => !v);
            setOpenProfileMenu(false);
          }}
          className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 sm:p-2.5 transition"
          title="Thông báo"
        >
          <Bell className="h-5 w-5" />
        </button>

        {openNotif && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpenNotif(false)} />
            <div className="absolute right-0 z-50 mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-slate-200 bg-white shadow-xl p-4 animate-in fade-in zoom-in-95 duration-150">
              <p className="font-semibold text-slate-900 text-sm">Thông báo</p>
              <p className="mt-1 text-xs text-slate-500">Chưa có thông báo mới nào.</p>
            </div>
          </>
        )}
      </div>

      {/* Profile Avatar Dropdown Menu */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setOpenProfileMenu((v) => !v);
            setOpenNotif(false);
          }}
          className="flex items-center gap-2 border-l border-slate-200 pl-2 sm:pl-3 py-1 rounded-xl hover:bg-slate-100/70 transition cursor-pointer text-left group"
          title="Nhấp để xem và chỉnh sửa thông tin cá nhân"
        >
          <div className="relative shrink-0">
            <img
              src={userAvatar}
              alt={user.name}
              className="h-8 w-8 rounded-full ring-2 ring-brand-100 object-cover group-hover:ring-brand-400 transition"
            />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
          </div>
          <div className="hidden sm:block">
            <p className="max-w-[120px] truncate text-sm font-semibold text-slate-900 group-hover:text-brand-600 transition">
              {user.name}
            </p>
            <p className="text-[10px] uppercase font-bold text-brand-600">
              {user.role === 'buyer' ? 'Khách hàng' : user.role === 'agent' ? 'Môi giới' : 'Quản trị'}
            </p>
          </div>
          <ChevronDown
            className={`hidden sm:block h-3.5 w-3.5 text-slate-400 transition-transform ${
              openProfileMenu ? 'rotate-180 text-brand-600' : 'group-hover:text-slate-600'
            }`}
          />
        </button>

        {openProfileMenu && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpenProfileMenu(false)} />
            <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl animate-in fade-in zoom-in-95 duration-150">
              {/* Header card with user details */}
              <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 border border-slate-100">
                <img
                  src={userAvatar}
                  alt={user.name}
                  className="h-11 w-11 rounded-full object-cover ring-2 ring-brand-200 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">{user.name}</p>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-brand-100/70 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                    {user.role === 'buyer'
                      ? '👤 Khách hàng (User)'
                      : user.role === 'agent'
                      ? '🏠 Môi giới (Host)'
                      : '🛡️ Quản trị viên'}
                  </span>
                </div>
              </div>

              {/* Action List */}
              <div className="mt-2 space-y-1">
                <Link
                  to={currentProfileRoute}
                  onClick={() => setOpenProfileMenu(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-brand-50 hover:text-brand-700 transition group"
                >
                  <UserCheck className="h-4 w-4 text-brand-600 group-hover:scale-110 transition-transform" />
                  <span>Chỉnh sửa thông tin cá nhân</span>
                </Link>

                <Link
                  to={`${currentProfileRoute}#security`}
                  onClick={() => setOpenProfileMenu(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-brand-50 hover:text-brand-700 transition"
                >
                  <KeyRound className="h-4 w-4 text-slate-500" />
                  <span>Đổi mật khẩu &amp; Bảo mật</span>
                </Link>

                {user.role === 'buyer' && (
                  <>
                    <Link
                      to={CLIENT_ROUTES.deals}
                      onClick={() => setOpenProfileMenu(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                    >
                      <ShoppingBag className="h-4 w-4 text-slate-400" />
                      <span>Giao dịch &amp; Đặt cọc</span>
                    </Link>
                    <Link
                      to={CLIENT_ROUTES.saved}
                      onClick={() => setOpenProfileMenu(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                    >
                      <Heart className="h-4 w-4 text-slate-400" />
                      <span>BĐS đã lưu</span>
                    </Link>
                    <Link
                      to={CLIENT_ROUTES.activity}
                      onClick={() => setOpenProfileMenu(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                    >
                      <Calendar className="h-4 w-4 text-slate-400" />
                      <span>Lịch hẹn xem nhà</span>
                    </Link>
                  </>
                )}
              </div>

              <div className="my-1.5 border-t border-slate-100" />

              {/* Logout Option */}
              <div className="px-1">
                <LogoutButton
                  variant="ghost"
                  className="w-full justify-start rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
