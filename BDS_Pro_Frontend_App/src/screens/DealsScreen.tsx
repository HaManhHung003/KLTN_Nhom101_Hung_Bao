import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Deal } from '../types';
import {
  transactionService,
  DepositCancelRequestType,
} from '../services/transaction.service';
import { useAuth } from '../context/AuthContext';
import { formatPrice } from '../utils/format';

interface DealsScreenProps {
  onSelectPropertyId?: (propertyId: string) => void;
}

export function DealsScreen({ onSelectPropertyId }: DealsScreenProps) {
  const { user } = useAuth();
  const isAgent = user?.role === 'agent';

  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(false);

  // Cancel / Dispute Modal state
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [cancelType, setCancelType] = useState<DepositCancelRequestType>(
    isAgent ? 'agent_cancel' : 'buyer_cancel',
  );
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchDeals = async () => {
    setLoading(true);
    const data = await transactionService.getMyDeals();
    setDeals(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchDeals();
  }, []);

  const openCancelModal = (deal: Deal) => {
    setSelectedDeal(deal);
    setCancelType(isAgent ? 'agent_cancel' : 'buyer_cancel');
    setReason('');
  };

  const handleSubmitCancel = async () => {
    if (!selectedDeal) return;
    if (!reason.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập lý do hủy cọc hoặc nội dung khiếu nại.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await transactionService.requestCancelDeposit(
        selectedDeal.id,
        cancelType,
        reason.trim(),
      );
      setSelectedDeal(null);
      setReason('');
      fetchDeals();
      Alert.alert(
        'Đã ghi nhận yêu cầu',
        res?.message ||
          'Khoản cọc đã được đóng băng an toàn trên tài khoản Escrow. Admin sàn sẽ xác minh và phân xử sớm nhất!',
      );
    } catch (e: any) {
      Alert.alert(
        'Thông báo',
        e?.response?.data?.message || 'Không thể gửi yêu cầu lúc này. Vui lòng thử lại!',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const getBadgeInfo = (item: Deal) => {
    const txStatus = item.latestTransaction?.status;
    const note = String(item.latestTransaction?.note || '');

    if (txStatus === 'disputed') {
      return {
        label: 'ĐANG KHIẾU NẠI / ĐÓNG BĂNG',
        bg: '#ffedd5',
        color: '#c2410c',
        icon: 'warning',
      };
    }
    if (txStatus === 'refunded' && note.includes('[ESCROW_AGENT_BREACH]')) {
      return {
        label: 'HOÀN CỌC 100% (MÔI GIỚI HỦY BÁN)',
        bg: '#fee2e2',
        color: '#b91c1c',
        icon: 'shield-checkmark',
      };
    }
    if (txStatus === 'refunded') {
      return {
        label: 'ĐÃ HOÀN CỌC 100%',
        bg: '#dbeafe',
        color: '#1d4ed8',
        icon: 'refresh-circle',
      };
    }
    if (note.includes('[ESCROW_FORFEIT_RESOLVED]')) {
      return {
        label: 'BỒI THƯỜNG BỎ CỌC (ĐIỀU 328)',
        bg: '#fef3c7',
        color: '#b45309',
        icon: 'alert-circle',
      };
    }
    if (item.dealStatus === 'completed') {
      return {
        label: 'GIAO DỊCH THÀNH CÔNG',
        bg: '#dbeafe',
        color: '#1d4ed8',
        icon: 'checkmark-done-circle',
      };
    }
    if (item.dealStatus === 'cancelled') {
      return {
        label: 'ĐÃ HỦY THƯƠNG VỤ',
        bg: '#f1f5f9',
        color: '#475569',
        icon: 'close-circle',
      };
    }
    return {
      label: 'ĐÃ CỌC KÝ QUỸ (ESCROW)',
      bg: '#ecfdf5',
      color: '#059669',
      icon: 'checkmark-circle',
    };
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Ionicons name="shield-checkmark" size={24} color="#059669" />
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={styles.headerTitle}>Ký quỹ &amp; Thương vụ</Text>
          <Text style={styles.headerSub}>Bảo vệ quyền lợi đặt cọc &amp; phân xử Escrow 100%</Text>
        </View>
      </View>

      <FlatList
        data={deals}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={fetchDeals} colors={['#059669']} />}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const badge = getBadgeInfo(item);
          const isDisputed = item.latestTransaction?.status === 'disputed';
          const canCancel =
            (item.dealStatus === 'deposit_paid' || item.dealStatus === 'in_progress') &&
            !isDisputed &&
            item.id !== 'deal-1';

          return (
            <View style={[styles.dealCard, isDisputed && styles.disputedCard]}>
              <View style={styles.dealHeader}>
                <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                  <Ionicons name={badge.icon as any} size={14} color={badge.color} />
                  <Text style={[styles.statusText, { color: badge.color }]}>{badge.label}</Text>
                </View>
                <Text style={styles.receiptId}>#{item.receiptId || 'REC_888999'}</Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => onSelectPropertyId && onSelectPropertyId(item.propertyId)}
              >
                <Text style={styles.dealTitle} numberOfLines={2}>
                  {item.property?.title || 'Căn hộ Landmark 81 Vinhomes Central Park'}
                </Text>
              </TouchableOpacity>

              <View style={styles.dealDivider} />

              <View style={styles.infoGrid}>
                <View>
                  <Text style={styles.lbl}>Tiền cọc giữ chỗ:</Text>
                  <Text style={styles.depositAmt}>
                    {(item.depositAmount || 50000000).toLocaleString('vi-VN')} VNĐ
                  </Text>
                </View>

                <View>
                  <Text style={styles.lbl}>Tổng giá trị BĐS:</Text>
                  <Text style={styles.priceVal}>{formatPrice(item.price || 6800000000)}</Text>
                </View>
              </View>

              {item.latestTransaction?.note && (isDisputed || item.dealStatus === 'cancelled') && (
                <View style={styles.noteBox}>
                  <Text style={styles.noteText}>{item.latestTransaction.note}</Text>
                </View>
              )}

              <View style={styles.footerRow}>
                <View style={styles.securedTag}>
                  <Ionicons name="lock-closed" size={12} color="#059669" />
                  <Text style={styles.securedText}>Bảo chứng bởi Sàn BDS Pro</Text>
                </View>
                <Text style={styles.dateText}>
                  {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                </Text>
              </View>

              {canCancel && (
                <TouchableOpacity
                  style={styles.cancelActionBtn}
                  onPress={() => openCancelModal(item)}
                >
                  <Ionicons name="alert-circle-outline" size={16} color="#be123c" />
                  <Text style={styles.cancelActionText}>
                    {isAgent ? 'Hủy bán / Báo khách bỏ cọc' : 'Hủy cọc / Khiếu nại Escrow'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Ionicons name="document-text-outline" size={48} color="#cbd5e1" />
            <Text style={styles.emptyText}>Chưa có giao dịch đặt cọc nào</Text>
          </View>
        }
      />

      {/* Modal Hủy cọc / Khiếu nại Escrow */}
      <Modal
        visible={!!selectedDeal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setSelectedDeal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="warning" size={20} color="#dc2626" />
                <Text style={styles.modalTitle}>
                  {isAgent ? 'Hủy bán / Báo bỏ cọc' : 'Hủy cọc / Khiếu nại Escrow'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedDeal(null)}>
                <Ionicons name="close" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              <Text style={styles.modalSub}>
                Áp dụng cơ chế Ký quỹ Sàn &amp; Điều 328 Bộ luật Dân sự 2015:
              </Text>

              {!isAgent ? (
                <>
                  <TouchableOpacity
                    style={[
                      styles.optionCard,
                      cancelType === 'buyer_cancel' && styles.optionCardWarnActive,
                    ]}
                    onPress={() => setCancelType('buyer_cancel')}
                  >
                    <Text style={styles.optionTitle}>
                      1. Tôi đổi ý không mua / thuê nữa
                    </Text>
                    <Text style={styles.optionDesc}>
                      Bên đặt cọc đơn phương hủy sẽ mất tiền cọc (Admin giải ngân bồi thường bên bán &amp; mở lại tin đăng).
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.optionCard,
                      cancelType === 'buyer_dispute_agent' && styles.optionCardDangerActive,
                    ]}
                    onPress={() => setCancelType('buyer_dispute_agent')}
                  >
                    <Text style={styles.optionTitle}>
                      2. Môi giới không bán nữa / BĐS sai sự thật
                    </Text>
                    <Text style={styles.optionDesc}>
                      Đóng băng tiền cọc ngay lập tức. Admin xác minh hoàn 100% cọc &amp; lập biên bản xử lý vi phạm bên bán.
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={[
                      styles.optionCard,
                      cancelType === 'agent_cancel' && styles.optionCardDangerActive,
                    ]}
                    onPress={() => setCancelType('agent_cancel')}
                  >
                    <Text style={styles.optionTitle}>
                      1. Thông báo ngừng bán BĐS này
                    </Text>
                    <Text style={styles.optionDesc}>
                      Sàn hoàn cọc 100% cho khách, tạm gỡ tin đăng &amp; ghi nhận cảnh cáo vi phạm cam kết (Điều 328 BLDS).
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.optionCard,
                      cancelType === 'agent_report_buyer' && styles.optionCardWarnActive,
                    ]}
                    onPress={() => setCancelType('agent_report_buyer')}
                  >
                    <Text style={styles.optionTitle}>
                      2. Báo cáo khách bỏ cọc / quá hạn ký HĐ
                    </Text>
                    <Text style={styles.optionDesc}>
                      Gửi Admin thẩm định để giải ngân tiền cọc bồi thường và mở bán lại tin đăng.
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              <Text style={styles.inputLabel}>Lý do chi tiết / Bằng chứng gửi Admin *</Text>
              <TextInput
                style={styles.textArea}
                multiline
                numberOfLines={3}
                placeholder="Nhập rõ lý do hủy cọc hoặc khiếu nại..."
                value={reason}
                onChangeText={setReason}
              />

              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleSubmitCancel}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.submitBtnText}>Gửi yêu cầu đóng băng &amp; phân xử</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 1,
  },
  listContent: {
    padding: 16,
    paddingBottom: 90,
  },
  dealCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  disputedCard: {
    borderColor: '#fb923c',
    backgroundColor: '#fff7ed',
  },
  dealHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 1,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  receiptId: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
  },
  dealTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
    lineHeight: 21,
    marginBottom: 12,
  },
  dealDivider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginBottom: 12,
  },
  infoGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  lbl: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 2,
  },
  depositAmt: {
    fontSize: 16,
    fontWeight: '900',
    color: '#059669',
  },
  priceVal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
  },
  noteBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  noteText: {
    fontSize: 11,
    color: '#475569',
    lineHeight: 16,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 10,
  },
  securedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  securedText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#059669',
  },
  dateText: {
    fontSize: 11,
    color: '#94a3b8',
  },
  cancelActionBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
  },
  cancelActionText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#be123c',
  },
  emptyWrap: {
    alignItems: 'center',
    paddingTop: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    color: '#64748b',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  modalBody: {
    padding: 20,
    paddingBottom: 36,
    gap: 12,
  },
  modalSub: {
    fontSize: 12,
    color: '#64748b',
  },
  optionCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  optionCardWarnActive: {
    borderColor: '#d97706',
    backgroundColor: '#fffbeb',
  },
  optionCardDangerActive: {
    borderColor: '#e11d48',
    backgroundColor: '#fff1f2',
  },
  optionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
  },
  optionDesc: {
    fontSize: 11,
    color: '#475569',
    lineHeight: 17,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 4,
  },
  textArea: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    padding: 12,
    fontSize: 13,
    color: '#0f172a',
    textAlignVertical: 'top',
    minHeight: 80,
  },
  submitBtn: {
    backgroundColor: '#e11d48',
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 6,
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
});
