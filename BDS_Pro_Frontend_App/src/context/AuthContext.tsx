import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';
import { UserProfile } from '../types';

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<{ success: boolean; message?: string }>;
  register: (payload: {
    name: string;
    email: string;
    pass: string;
    phone: string;
    role?: string;
  }) => Promise<{ success: boolean; message?: string }>;
  updateProfile: (payload: {
    name?: string;
    phone?: string;
  }) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  quickLogin: (role: 'buyer' | 'agent') => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const AUTH_USER_KEY = '@bds_pro_user';
const AUTH_TOKEN_KEY = '@bds_pro_token';

function unwrap<T = any>(res: any): T {
  return (res?.data?.data ?? res?.data ?? res) as T;
}

function toUserProfile(apiUser: any): UserProfile {
  return {
    id: apiUser?.id || '',
    name: apiUser?.name || 'Người dùng BDS Pro',
    email: apiUser?.email || '',
    phone: apiUser?.phone || '',
    role: apiUser?.role || 'buyer',
    avatar: apiUser?.avatar || '',
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Khởi động: Đọc token từ bộ nhớ đệm và đồng bộ hồ sơ mới nhất (avatar, tên, SĐT) từ Backend
  useEffect(() => {
    const loadSavedAuth = async () => {
      try {
        const savedToken = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
        const savedUserStr = await AsyncStorage.getItem(AUTH_USER_KEY);
        if (savedToken && savedUserStr) {
          const parsedUser = JSON.parse(savedUserStr);
          setUser(parsedUser);
          setToken(savedToken);
          api.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;

          if (!savedToken.startsWith('mock_jwt_token_')) {
            try {
              const meRes = await api.get('/users/me');
              const fresh = unwrap(meRes);
              if (fresh?.id) {
                const synced = toUserProfile(fresh);
                setUser(synced);
                await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(synced));
              }
            } catch {
              // Giữ cache nếu đang offline
            }
          }
        }
      } catch {
        // Bỏ qua lỗi đọc cache
      } finally {
        setIsLoading(false);
      }
    };
    loadSavedAuth();
  }, []);

  // Đăng nhập thật vào Backend (đồng bộ 100% tài khoản User & Agent với bản Web)
  const login = async (email: string, pass: string) => {
    try {
      const res = await api.post('/auth/login', { email: email.trim(), password: pass });
      const data = unwrap(res);
      const accessToken: string | undefined = data?.accessToken;
      const apiUser = data?.user;

      if (!accessToken || !apiUser) {
        return { success: false, message: 'Phản hồi máy chủ không hợp lệ.' };
      }

      const profile = toUserProfile(apiUser);
      setUser(profile);
      setToken(accessToken);
      api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;

      await AsyncStorage.setItem(AUTH_TOKEN_KEY, accessToken);
      await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(profile));

      return { success: true };
    } catch (e: any) {
      const msg = e.response?.data?.message || e.message || 'Email hoặc mật khẩu không chính xác!';
      return {
        success: false,
        message: Array.isArray(msg) ? msg.join('; ') : msg,
      };
    }
  };

  // Đăng ký tài khoản mới
  const register = async (payload: {
    name: string;
    email: string;
    pass: string;
    phone: string;
    role?: string;
  }) => {
    try {
      const res = await api.post('/auth/register', {
        name: payload.name.trim(),
        email: payload.email.trim(),
        password: payload.pass,
        phone: payload.phone.trim(),
        role: payload.role === 'agent' ? 'agent' : 'buyer',
      });
      const data = unwrap(res);
      const accessToken: string | undefined = data?.accessToken;
      const apiUser = data?.user;

      if (accessToken && apiUser) {
        const profile = toUserProfile(apiUser);
        setUser(profile);
        setToken(accessToken);
        api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
        await AsyncStorage.setItem(AUTH_TOKEN_KEY, accessToken);
        await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(profile));
      }
      return { success: true };
    } catch (e: any) {
      const msg = e.response?.data?.message || 'Đăng ký không thành công. Email có thể đã tồn tại!';
      return {
        success: false,
        message: Array.isArray(msg) ? msg.join('; ') : msg,
      };
    }
  };

  // Cập nhật thông tin cá nhân đồng bộ MySQL
  const updateProfile = async (payload: { name?: string; phone?: string }) => {
    try {
      const res = await api.patch('/users/me', payload);
      const fresh = unwrap(res);
      const updated: UserProfile = {
        ...(user || { id: '', name: '', email: '', role: 'buyer' }),
        ...toUserProfile(fresh),
      };
      setUser(updated);
      await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
      return { success: true };
    } catch (e: any) {
      const msg = e.response?.data?.message || 'Không thể cập nhật thông tin cá nhân.';
      return { success: false, message: Array.isArray(msg) ? msg.join('; ') : msg };
    }
  };

  // Đăng xuất
  const logout = async () => {
    setUser(null);
    setToken(null);
    delete api.defaults.headers.common['Authorization'];
    await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
    await AsyncStorage.removeItem(AUTH_USER_KEY);
  };

  // Đăng nhập nhanh cho Demo (ưu tiên gọi đăng nhập tài khoản thật trước, fallback nếu offline)
  const quickLogin = async (role: 'buyer' | 'agent') => {
    const candidates =
      role === 'agent'
        ? [
            { email: 'vanbao@bdspro.vn', pass: '123456' },
            { email: 'vanbao@bdspro.vn', pass: 'Agent@123' },
            { email: 'vanbao@bdspro.vn', pass: 'Password@123' },
          ]
        : [
            { email: 'minhanh@gmail.com', pass: '123456' },
            { email: 'minhanh@gmail.com', pass: 'Buyer@123' },
            { email: 'buyer@bdspro.vn', pass: '123456' },
          ];

    for (const c of candidates) {
      const attempt = await login(c.email, c.pass);
      if (attempt.success) return;
    }

    // Fallback chế độ xem trước khi không kết nối được máy chủ
    const fallbackUsers: Record<'buyer' | 'agent', UserProfile> = {
      buyer: {
        id: 'u-buyer',
        name: 'Nguyễn Minh Anh',
        email: 'minhanh@gmail.com',
        phone: '0901234567',
        role: 'buyer',
        avatar: '',
      },
      agent: {
        id: 'u-agent',
        name: 'Trần Văn Bảo',
        email: 'vanbao@bdspro.vn',
        phone: '0332536815',
        role: 'agent',
        avatar: '',
      },
    };

    const targetUser = fallbackUsers[role];
    setUser(targetUser);
    setToken('mock_jwt_token_' + role);
    await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(targetUser));
    await AsyncStorage.setItem(AUTH_TOKEN_KEY, 'mock_jwt_token_' + role);
  };

  return (
    <AuthContext.Provider
      value={{ user, token, isLoading, login, register, updateProfile, logout, quickLogin }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
