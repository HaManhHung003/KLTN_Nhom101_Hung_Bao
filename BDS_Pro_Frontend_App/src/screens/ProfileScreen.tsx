import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Image,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { LoginModal } from './LoginModal';
import { AppointmentsScreen } from './AppointmentsScreen';
import { PostPropertyModal } from '../components/PostPropertyModal';
import { Property } from '../types';

interface ProfileScreenProps {
  onNavigateToDeals?: () => void;
  onNavigateToFavorites?: () => void;
  onPropertyCreated?: (newProp: Property) => void;
}

export function ProfileScreen({
  onNavigateToDeals,
  onNavigateToFavorites,
  onPropertyCreated,
}: ProfileScreenProps) {
  const { user, logout, updateProfile } = useAuth();
  const isAgent = user?.role === 'agent' || user?.role === 'admin';

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showAppointments, setShowAppointments] = useState(false);
  const [showPostProperty, setShowPostProperty] = useState(false);

  // Edit profile modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const openEditProfile = () => {
    setEditName(user?.name || '');
    setEditPhone(user?.phone || '');
    setShowEditModal(true);
  };

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('Thông báo', 'Họ và tên không được để trống.');
      return;
    }
    setSavingProfile(true);
    const res = await updateProfile({
      name: editName.trim(),
      phone: editPhone.trim(),
    });
    setSavingProfile(false);
    if (res.success) {
      setShowEditModal(false);
      Alert.alert('Thành công', 'Đã cập nhật thông tin cá nhân đồng bộ với hệ thống!');
    } else {
      Alert.alert('Lỗi', res.message || 'Không thể cập nhật thông tin.');
    }
  };

  const handleLogout = () => {
    Alert.alert('Xác nhận đăng xuất', 'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản này?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Đăng xuất',
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  const getRoleLabel = (role?: string) => {
    if (role === 'agent') return 'Môi giới BĐS';
    if (role === 'admin') return 'Quản trị viên';
    return 'Khách hàng (Người mua/thuê)';
  };

  if (showAppointments) {
    return <AppointmentsScreen onBack={() => setShowAppointments(false)} />;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scroll}>
      {/* Profile Header */}
      {user ? (
        <View style={styles.profileCard}>
          <View style={styles.avatarWrap}>
            {user.avatar ? (
              <Image source={{ uri: user.avatar }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarText}>
                {user.name.split(' ').slice(-1)[0]?.substring(0, 2).toUpperCase() || 'KH'}
              </Text>
            )}
          </View>

          <Text style={styles.userName}>{user.name}</Text>
          <Text style={styles.userEmail}>{user.email}</Text>

          <View style={styles.roleBadge}>
            <Ionicons name="shield-checkmark" size={14} color="#059669" />
            <Text style={styles.roleText}>{getRoleLabel(user.role)}</Text>
          </View>

          {!!user.phone && (
            <View style={styles.phoneBox}>
              <Ionicons name="call" size={14} color="#64748b" />
              <Text style={styles.phoneText}>{user.phone}</Text>
            </View>
          )}

          <TouchableOpacity style={styles.editProfileBtn} onPress={openEditProfile}>
            <Ionicons name="create-outline" size={15} color="#059669" />
            <Text style={styles.editProfileText}>Chỉnh sửa thông tin cá nhân</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.notLoggedCard}>
          <Ionicons name="person-circle-outline" size={64} color="#cbd5e1" />
          <Text style={styles.notLoggedTitle}>Chưa đăng nhập</Text>
          <Text style={styles.notLoggedSub}>
            Đăng nhập bằng tài khoản Khách hàng hoặc Môi giới để đồng bộ dữ liệu với Web
          </Text>
          <TouchableOpacity style={styles.loginNowBtn} onPress={() => setShowLoginModal(true)}>
            <Text style={styles.loginNowBtnText}>Đăng nhập ngay</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Account Settings Menu */}
      <View style={styles.menuSection}>
        <Text style={styles.menuSectionTitle}>Tài khoản & Hoạt động</Text>

        <TouchableOpacity style={styles.menuItem} onPress={() => setShowAppointments(true)}>
          <View style={[styles.menuIconWrap, { backgroundColor: '#f0fdf4' }]}>
            <Ionicons name="calendar" size={20} color="#059669" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.menuItemTitle}>Lịch hẹn xem nhà của tôi</Text>
            <Text style={styles.menuItemSub}>Xem các cuộc hẹn xem căn hộ đã đặt</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
        </TouchableOpacity>

        {isAgent && (
          <TouchableOpacity style={styles.menuItem} onPress={() => setShowPostProperty(true)}>
            <View style={[styles.menuIconWrap, { backgroundColor: '#ecfdf5' }]}>
              <Ionicons name="add-circle" size={20} color="#059669" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuItemTitle}>Đăng tin BĐS mới</Text>
              <Text style={styles.menuItemSub}>Dành cho Môi giới đăng bán / cho thuê</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.menuItem} onPress={onNavigateToDeals}>
          <View style={[styles.menuIconWrap, { backgroundColor: '#ecfdf5' }]}>
            <Ionicons name="shield-checkmark" size={20} color="#059669" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.menuItemTitle}>Thương vụ & Ký quỹ cọc</Text>
            <Text style={styles.menuItemSub}>Lịch sử đặt cọc giữ chỗ và phiếu thu điện tử</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={onNavigateToFavorites}>
          <View style={[styles.menuIconWrap, { backgroundColor: '#fef2f2' }]}>
            <Ionicons name="heart" size={20} color="#ef4444" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.menuItemTitle}>Bất động sản đã lưu</Text>
            <Text style={styles.menuItemSub}>Danh sách các căn hộ bạn quan tâm</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.menuItem} onPress={() => setShowLoginModal(true)}>
          <View style={[styles.menuIconWrap, { backgroundColor: '#eff6ff' }]}>
            <Ionicons name="swap-horizontal" size={20} color="#0284c7" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.menuItemTitle}>Chuyển đổi tài khoản</Text>
            <Text style={styles.menuItemSub}>Đăng nhập tài khoản Khách hàng hoặc Môi giới khác</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
        </TouchableOpacity>
      </View>

      {/* Logout Button */}
      {user && (
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color="#ef4444" />
          <Text style={styles.logoutBtnText}>Đăng xuất khỏi tài khoản</Text>
        </TouchableOpacity>
      )}

      {/* Version footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>BDS Pro Mobile App · Phiên bản 1.0.0</Text>
        <Text style={styles.footerText}>Khóa luận Tốt nghiệp — Nhóm 101 (Hưng & Bảo)</Text>
      </View>

      {/* Edit Profile Modal */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Chỉnh sửa thông tin cá nhân</Text>

            <Text style={styles.inputLabel}>Họ và tên</Text>
            <TextInput
              style={styles.input}
              value={editName}
              onChangeText={setEditName}
              placeholder="Nhập họ và tên"
            />

            <Text style={styles.inputLabel}>Số điện thoại</Text>
            <TextInput
              style={styles.input}
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="Nhập số điện thoại"
              keyboardType="phone-pad"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowEditModal(false)}
                disabled={savingProfile}
              >
                <Text style={styles.cancelBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveProfile}
                disabled={savingProfile}
              >
                {savingProfile ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.saveBtnText}>Lưu thay đổi</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Login Modal */}
      <LoginModal visible={showLoginModal} onClose={() => setShowLoginModal(false)} />

      {/* Post Property Modal */}
      <PostPropertyModal
        visible={showPostProperty}
        onClose={() => setShowPostProperty(false)}
        onSuccess={(newProp) => {
          if (onPropertyCreated) onPropertyCreated(newProp);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scroll: {
    padding: 16,
    paddingBottom: 90,
  },
  profileCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 18,
  },
  avatarWrap: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 12,
  },
  avatarImg: {
    width: 76,
    height: 76,
    borderRadius: 38,
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 26,
    fontWeight: '900',
  },
  userName: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0f172a',
  },
  userEmail: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    marginTop: 10,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  phoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  phoneText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '600',
  },
  editProfileBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#a7f3d0',
    backgroundColor: '#f0fdf4',
  },
  editProfileText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  notLoggedCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 18,
  },
  notLoggedTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 8,
  },
  notLoggedSub: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  loginNowBtn: {
    marginTop: 16,
    backgroundColor: '#059669',
    paddingHorizontal: 24,
    paddingVertical: 11,
    borderRadius: 14,
  },
  loginNowBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  menuSection: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 16,
  },
  menuSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#64748b',
    textTransform: 'uppercase',
    marginBottom: 8,
    marginLeft: 6,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  menuIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  menuItemSub: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fef2f2',
    borderRadius: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  logoutBtnText: {
    color: '#dc2626',
    fontSize: 14,
    fontWeight: '800',
  },
  footer: {
    alignItems: 'center',
    marginTop: 22,
    gap: 2,
  },
  footerText: {
    fontSize: 11,
    color: '#94a3b8',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 20,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#059669',
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
});
