import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Property } from '../types';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatPrice } from '../utils/format';

interface AiChatbotModalProps {
  visible: boolean;
  onClose: () => void;
  properties: Property[];
  onSelectProperty: (property: Property) => void;
}

interface AiDraft {
  title: string;
  description: string;
  type: 'apartment' | 'house' | 'land' | 'villa' | 'office';
  transactionType: 'sale' | 'rent';
  price: number;
  area: number;
  bedrooms: number;
  bathrooms: number;
  legalStatus: string;
  address: string;
  district: string;
  city: string;
  latitude: number;
  longitude: number;
}

interface Message {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  recommendedProperty?: Property;
  draftProperty?: AiDraft | null;
  draftPublished?: boolean;
}

export function AiChatbotModal({
  visible,
  onClose,
  properties,
  onSelectProperty,
}: AiChatbotModalProps) {
  const { user } = useAuth();
  const isAgent = user?.role === 'agent' || user?.role === 'admin';

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'm1',
      sender: 'ai',
      text: isAgent
        ? 'Xin chào Môi giới! Tôi là Trợ lý AI BDS Pro.\nTôi có thể tra cứu dữ liệu BĐS thật và hỗ trợ bạn soạn & đăng tin tự động (VD: "Đăng bán căn hộ 2PN 75m² Bình Thạnh 4,8 tỷ sổ hồng").'
        : 'Xin chào! Tôi là Trợ lý ảo AI BDS Pro.\nTôi có thể tìm kiếm & so sánh BĐS thật từ hệ thống, tư vấn pháp lý sổ hồng, đặt cọc Escrow và tính khoản vay ngân hàng cho bạn!',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [publishingMsgId, setPublishingMsgId] = useState<string | null>(null);

  const quickPrompts = isAgent
    ? [
        {
          label: '📝 Đăng căn hộ 2PN Bình Thạnh 4,8 tỷ',
          query: 'Đăng bán căn hộ 2PN 75m² tại Bình Thạnh giá 4,8 tỷ sổ hồng',
        },
        { label: '📊 Định giá căn hộ Thủ Đức', query: 'Gợi ý định giá bán căn hộ khu vực Thủ Đức' },
        { label: '📍 Tìm căn dưới 3 tỷ', query: 'Tìm căn hộ dưới 3 tỷ có sổ hồng' },
      ]
    : [
        { label: '📍 Tìm căn dưới 3 tỷ', query: 'Tìm căn hộ dưới 3 tỷ có sổ hồng' },
        { label: '⚖️ So sánh 2 căn tốt nhất', query: 'So sánh 2 căn hộ giá tốt nhất trên hệ thống' },
        { label: '💰 Tính vay mua nhà', query: 'Tư vấn gói vay ngân hàng mua nhà 3 tỷ' },
      ];

  const handlePublishDraft = async (msgId: string, draft: AiDraft) => {
    setPublishingMsgId(msgId);
    try {
      await api.post('/properties', {
        title: draft.title,
        description: draft.description,
        type: draft.type,
        transactionType: draft.transactionType,
        price: Number(draft.price) || 3000000000,
        area: Number(draft.area) || 60,
        legalStatus: draft.legalStatus || 'so_hong',
        address: draft.address || `${draft.district}, ${draft.city}`,
        district: draft.district || 'Quận 1',
        city: draft.city || 'TP. Hồ Chí Minh',
        latitude: Number(draft.latitude) || 10.7769,
        longitude: Number(draft.longitude) || 106.7009,
        bedrooms: Number(draft.bedrooms) || 2,
        bathrooms: Number(draft.bathrooms) || 2,
        images: [
          'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80',
        ],
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, draftPublished: true } : m)),
      );
      Alert.alert('Thành công', 'Tin đăng AI đã được gửi kiểm duyệt thành công!');
    } catch (e: any) {
      const msg = e.response?.data?.message || 'Không thể đăng tin. Vui lòng đăng nhập tài khoản Môi giới thật.';
      Alert.alert('Lỗi', Array.isArray(msg) ? msg.join('; ') : msg);
    } finally {
      setPublishingMsgId(null);
    }
  };

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend || inputText).trim();
    if (!query || isTyping) return;

    const userMsg: Message = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text: query,
    };

    const history = messages
      .filter((m) => m.id !== 'm1')
      .slice(-6)
      .map((m) => ({
        role: m.sender === 'ai' ? 'model' : 'user',
        content: m.text,
      }));

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsTyping(true);

    try {
      const res = await api.post('/ai/chat', { message: query, history });
      const data = res.data?.data ?? res.data;
      const matchedList: Property[] = Array.isArray(data?.matchedProperties)
        ? data.matchedProperties
        : [];

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: data?.reply || 'Tôi đã xử lý yêu cầu của bạn.',
          recommendedProperty: matchedList[0],
          draftProperty: data?.draftProperty ?? null,
        },
      ]);
    } catch {
      // Fallback nhẹ nếu offline
      const matchedProp = properties.find((p) => p.price <= 3000000000) || properties[0];
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: matchedProp
            ? `Hiện chưa kết nối được máy chủ AI. Bạn có thể tham khảo BĐS nổi bật: ${matchedProp.title} (${formatPrice(matchedProp.price, matchedProp.transactionType)}).`
            : 'Hiện chưa kết nối được máy chủ AI. Vui lòng thử lại sau ít phút.',
          recommendedProperty: matchedProp,
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.botAvatar}>
                <Ionicons name="sparkles" size={18} color="#ffffff" />
              </View>
              <View>
                <Text style={styles.headerTitle}>Trợ lý Ảo AI BDS Pro</Text>
                <Text style={styles.headerSub}>Kết nối Gemini AI & Dữ liệu thật</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color="#64748b" />
            </TouchableOpacity>
          </View>

          {/* Messages */}
          <ScrollView style={styles.messagesWrap} contentContainerStyle={styles.messagesContent}>
            {messages.map((m) => (
              <View
                key={m.id}
                style={[styles.msgRow, m.sender === 'user' ? styles.msgRowUser : styles.msgRowAi]}
              >
                <View
                  style={[
                    styles.bubble,
                    m.sender === 'user' ? styles.bubbleUser : styles.bubbleAi,
                  ]}
                >
                  <Text
                    style={[
                      styles.bubbleText,
                      m.sender === 'user' ? styles.bubbleTextUser : styles.bubbleTextAi,
                    ]}
                  >
                    {m.text.replace(/\*\*/g, '')}
                  </Text>
                </View>

                {m.recommendedProperty && (
                  <TouchableOpacity
                    style={styles.propCard}
                    onPress={() => {
                      onClose();
                      onSelectProperty(m.recommendedProperty!);
                    }}
                  >
                    <Text style={styles.propTitle} numberOfLines={2}>
                      {m.recommendedProperty.title}
                    </Text>
                    <Text style={styles.propPrice}>
                      {formatPrice(
                        m.recommendedProperty.price,
                        m.recommendedProperty.transactionType,
                      )}{' '}
                      · {m.recommendedProperty.area} m²
                    </Text>
                    <Text style={styles.propAction}>Xem chi tiết →</Text>
                  </TouchableOpacity>
                )}

                {m.draftProperty && (
                  <View style={styles.draftCard}>
                    <Text style={styles.draftHeader}>📝 Bản nháp tin đăng AI</Text>
                    <Text style={styles.draftTitle}>{m.draftProperty.title}</Text>
                    <Text style={styles.draftMeta}>
                      {formatPrice(m.draftProperty.price, m.draftProperty.transactionType)} ·{' '}
                      {m.draftProperty.area} m² · {m.draftProperty.district}
                    </Text>
                    {m.draftPublished ? (
                      <View style={styles.draftDone}>
                        <Ionicons name="checkmark-circle" size={16} color="#059669" />
                        <Text style={styles.draftDoneText}>Đã gửi kiểm duyệt thành công!</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.draftBtn}
                        onPress={() => handlePublishDraft(m.id, m.draftProperty!)}
                        disabled={publishingMsgId === m.id}
                      >
                        {publishingMsgId === m.id ? (
                          <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                          <Text style={styles.draftBtnText}>Xác nhận đăng tin</Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            ))}

            {isTyping && (
              <View style={styles.typingRow}>
                <ActivityIndicator size="small" color="#059669" />
                <Text style={styles.typingText}>AI đang phân tích dữ liệu thật...</Text>
              </View>
            )}
          </ScrollView>

          {/* Quick prompts */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.quickRow}
            contentContainerStyle={styles.quickContent}
          >
            {quickPrompts.map((q) => (
              <TouchableOpacity
                key={q.label}
                style={styles.quickChip}
                onPress={() => handleSend(q.query)}
              >
                <Text style={styles.quickChipText}>{q.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Input */}
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              placeholder={
                isAgent
                  ? 'Hỏi AI hoặc gõ "Đăng bán căn hộ..."'
                  : 'Hỏi AI về BĐS, giá, pháp lý, vay vốn...'
              }
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={() => handleSend()}
            />
            <TouchableOpacity
              style={[styles.sendBtn, (!inputText.trim() || isTyping) && { opacity: 0.4 }]}
              onPress={() => handleSend()}
              disabled={!inputText.trim() || isTyping}
            >
              <Ionicons name="send" size={18} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    height: '86%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  botAvatar: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 11,
    color: '#059669',
    fontWeight: '600',
  },
  closeBtn: {
    padding: 4,
  },
  messagesWrap: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  messagesContent: {
    padding: 16,
    gap: 12,
  },
  msgRow: {
    maxWidth: '88%',
  },
  msgRowUser: {
    alignSelf: 'flex-end',
  },
  msgRowAi: {
    alignSelf: 'flex-start',
  },
  bubble: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleUser: {
    backgroundColor: '#059669',
    borderBottomRightRadius: 4,
  },
  bubbleAi: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  bubbleTextUser: {
    color: '#ffffff',
  },
  bubbleTextAi: {
    color: '#1e293b',
  },
  propCard: {
    marginTop: 8,
    backgroundColor: '#ecfdf5',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  propTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  propPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
    marginTop: 4,
  },
  propAction: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#047857',
    marginTop: 6,
  },
  draftCard: {
    marginTop: 8,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#6ee7b7',
  },
  draftHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
    marginBottom: 4,
  },
  draftTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  draftMeta: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
  },
  draftBtn: {
    marginTop: 10,
    backgroundColor: '#059669',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  draftBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  draftDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  draftDoneText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  typingText: {
    fontSize: 12,
    color: '#64748b',
    fontStyle: 'italic',
  },
  quickRow: {
    maxHeight: 46,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    backgroundColor: '#ffffff',
  },
  quickContent: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  quickChip: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  input: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0f172a',
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
