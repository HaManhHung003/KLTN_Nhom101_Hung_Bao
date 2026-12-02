import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CheckCheck,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Send,
  Shield,
} from 'lucide-react';
import {
  chatService,
  chatReadService,
  type ChatMessageItem,
  type ConversationItem,
} from '@/services/chat.service';
import { authStorage } from '@/services/auth.service';
import { uploadService } from '@/services/upload.service';
import { formatPrice } from '@/utils/format';

interface RealtimeChatBoxProps {
  initialConversationId?: string;
  embedded?: boolean;
}

export function RealtimeChatBox({ initialConversationId, embedded = false }: RealtimeChatBoxProps) {
  const currentUser = authStorage.getUser();
  const currentUserId = currentUser?.id || '';

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>(initialConversationId || '');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [, setTick] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const pollingRef = useRef<any>(null);

  // Sync with global chat read/unread events
  useEffect(() => {
    const handleUpdated = () => setTick((t) => t + 1);
    window.addEventListener('bdspro_chat_updated', handleUpdated);
    return () => window.removeEventListener('bdspro_chat_updated', handleUpdated);
  }, []);

  // Scroll strictly inside the message container without jumping the browser window/page
  const scrollToBottom = (smooth = true) => {
    const el = messagesContainerRef.current;
    if (!el) return;
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  };

  const handleMessagesScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const threshold = 120;
    isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
  };

  // 1. Fetch conversations
  const fetchConversations = async (silent = false) => {
    if (!silent && conversations.length === 0) setLoadingConvs(true);
    try {
      const list = await chatService.getConversations();
      setConversations((prev) => {
        if (
          prev.length === list.length &&
          prev.every((c, i) => c.id === list[i]?.id && c.lastMessageAt === list[i]?.lastMessageAt)
        ) {
          return prev;
        }
        return list;
      });

      // If no active conversation yet and list has items
      if (!activeConvId && list.length > 0) {
        const firstId = initialConversationId || list[0].id;
        setActiveConvId(firstId);
        const firstConv = list.find((c) => c.id === firstId);
        chatReadService.markAsRead(firstId, currentUserId, firstConv?.lastMessageAt);
      }
    } catch {
      // Ignored
    } finally {
      if (!silent) setLoadingConvs(false);
    }
  };

  // 2. Fetch messages for active conversation
  const fetchMessages = async (convId: string, silent = false) => {
    if (!convId) return;
    if (!silent && messages.length === 0) setLoadingMessages(true);
    try {
      const msgs = await chatService.getMessages(convId);
      let hasChanges = false;
      setMessages((prev) => {
        if (
          prev.length === msgs.length &&
          prev[prev.length - 1]?.id === msgs[msgs.length - 1]?.id &&
          prev[0]?.id === msgs[0]?.id
        ) {
          return prev;
        }
        hasChanges = true;
        return msgs;
      });

      // Mark this conversation as read
      const currentConv = conversations.find((c) => c.id === convId);
      chatReadService.markAsRead(convId, currentUserId, currentConv?.lastMessageAt);

      if (!silent) {
        setTimeout(() => scrollToBottom(false), 30);
      } else if (hasChanges && isNearBottomRef.current) {
        setTimeout(() => scrollToBottom(true), 30);
      }
    } catch {
      // Ignored
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  };

  // Initial load & sync with prop
  useEffect(() => {
    if (initialConversationId) {
      setActiveConvId(initialConversationId);
    }
    fetchConversations();
  }, [initialConversationId]);

  // When active conversation changes
  useEffect(() => {
    if (activeConvId) {
      fetchMessages(activeConvId);
      const cur = conversations.find((c) => c.id === activeConvId);
      chatReadService.markAsRead(activeConvId, currentUserId, cur?.lastMessageAt);
    }
  }, [activeConvId]);

  // Polling every 3.5s for real-time updates
  useEffect(() => {
    pollingRef.current = setInterval(() => {
      fetchConversations(true);
      if (activeConvId) {
        fetchMessages(activeConvId, true);
      }
    }, 3500);

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [activeConvId]);

  // Handle send message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || !activeConvId || sending || uploadingMedia) return;

    const textToSend = inputText.trim();
    setInputText('');
    setSending(true);

    try {
      const newMsg = await chatService.sendMessage(activeConvId, textToSend);
      setMessages((prev) => [...prev, newMsg]);
      isNearBottomRef.current = true;
      setTimeout(() => scrollToBottom(true), 30);

      // Refresh conversations list to update lastMessage
      fetchConversations(true);
    } catch (err: any) {
      alert(err.message || 'Không thể gửi tin nhắn');
      setInputText(textToSend);
    } finally {
      setSending(false);
    }
  };

  // Handle media file upload (image / video / doc)
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeConvId) return;

    setUploadingMedia(true);
    try {
      let mediaUrl = '';
      try {
        const res = await uploadService.uploadSingleImage(file, 'bdspro/chat');
        mediaUrl = res.url;
      } catch {
        // Fallback to FileReader data URL
        mediaUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
      }

      if (mediaUrl) {
        let content = '';
        if (file.type.startsWith('video/')) {
          content = `[VIDEO]:${mediaUrl}`;
        } else if (file.type.startsWith('image/')) {
          content = `[IMAGE]:${mediaUrl}`;
        } else {
          content = `[FILE]:${file.name}|${mediaUrl}`;
        }

        const newMsg = await chatService.sendMessage(activeConvId, content);
        setMessages((prev) => [...prev, newMsg]);
        isNearBottomRef.current = true;
        setTimeout(() => scrollToBottom(true), 30);
        fetchConversations(true);
      }
    } catch (err: any) {
      alert('Không thể gửi tệp: ' + (err.message || 'Lỗi không xác định'));
    } finally {
      setUploadingMedia(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Handle image paste from clipboard (Ctrl+V)
  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile();
        if (file && activeConvId) {
          e.preventDefault();
          setUploadingMedia(true);
          try {
            let mediaUrl = '';
            try {
              const res = await uploadService.uploadSingleImage(file, 'bdspro/chat');
              mediaUrl = res.url;
            } catch {
              mediaUrl = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result as string);
                reader.readAsDataURL(file);
              });
            }
            if (mediaUrl) {
              const content = `[IMAGE]:${mediaUrl}`;
              const newMsg = await chatService.sendMessage(activeConvId, content);
              setMessages((prev) => [...prev, newMsg]);
              isNearBottomRef.current = true;
              setTimeout(() => scrollToBottom(true), 30);
              fetchConversations(true);
            }
          } finally {
            setUploadingMedia(false);
          }
          break;
        }
      }
    }
  };

  // Handle quick reply suggestions
  const handleQuickSend = (text: string) => {
    setInputText(text);
  };

  // Format last message preview in list
  const formatLastMessagePreview = (lastMsg: string | null) => {
    if (!lastMsg) return 'Bắt đầu cuộc trò chuyện...';
    if (lastMsg.startsWith('[IMAGE]:') || /\.(jpeg|jpg|gif|png|webp)(\?.*)?$/i.test(lastMsg)) {
      return '📷 [Hình ảnh]';
    }
    if (lastMsg.startsWith('[VIDEO]:') || /\.(mp4|mov|webm)(\?.*)?$/i.test(lastMsg)) {
      return '🎥 [Video]';
    }
    if (lastMsg.startsWith('[FILE]:')) {
      return '📎 [Tệp đính kèm]';
    }
    return lastMsg;
  };

  // Render message bubble content (Image / Video / File / Text)
  const renderMessageContent = (content: string, isOwn: boolean) => {
    if (content.startsWith('[IMAGE]:')) {
      const url = content.replace('[IMAGE]:', '');
      return (
        <div className="space-y-1">
          <img
            src={url}
            alt="Hình ảnh đính kèm"
            onClick={() => window.open(url, '_blank')}
            className="max-h-72 w-auto max-w-full rounded-xl object-cover cursor-pointer hover:opacity-95 transition shadow-xs"
          />
          <p className="text-[10px] text-slate-400 italic">Nhấp để xem ảnh đầy đủ</p>
        </div>
      );
    }

    if (content.startsWith('[VIDEO]:')) {
      const url = content.replace('[VIDEO]:', '');
      return (
        <div className="max-w-xs sm:max-w-md rounded-xl overflow-hidden bg-black/10">
          <video
            src={url}
            controls
            className="w-full max-h-72 rounded-xl"
            preload="metadata"
          />
        </div>
      );
    }

    if (content.startsWith('[FILE]:')) {
      const raw = content.replace('[FILE]:', '');
      const [fileName, fileUrl] = raw.split('|');
      return (
        <a
          href={fileUrl || '#'}
          target="_blank"
          rel="noreferrer"
          className={`flex items-center gap-2 p-2.5 rounded-xl border transition ${
            isOwn ? 'bg-white/10 border-white/20 text-white' : 'bg-slate-100 border-slate-200 text-slate-800'
          }`}
        >
          <FileText className="h-5 w-5 shrink-0 text-brand-500" />
          <span className="text-xs font-semibold underline truncate">{fileName || 'Tệp đính kèm'}</span>
        </a>
      );
    }

    // Check if it's a raw image URL
    if (/\.(jpeg|jpg|gif|png|webp)(\?.*)?$/i.test(content) || (content.includes('cloudinary.com') && content.includes('/image/'))) {
      return (
        <div className="space-y-1">
          <img
            src={content}
            alt="Hình ảnh đính kèm"
            onClick={() => window.open(content, '_blank')}
            className="max-h-72 w-auto max-w-full rounded-xl object-cover cursor-pointer hover:opacity-95 transition shadow-xs"
          />
        </div>
      );
    }

    return <p className="whitespace-pre-wrap break-words">{content}</p>;
  };

  const activeConv = conversations.find((c) => c.id === activeConvId);
  const otherParticipant = activeConv
    ? chatService.getOtherParticipant(activeConv, currentUserId)
    : null;

  // Filtered conversations by search query
  const filteredConversations = conversations.filter((c) => {
    const other = chatService.getOtherParticipant(c, currentUserId);
    const matchName = other.name?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchProp = c.property?.title?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchName || matchProp;
  });

  return (
    <div
      className={`overflow-hidden rounded-2xl md:rounded-3xl border border-slate-200 bg-white shadow-sm ${
        embedded ? 'flex-1 h-full min-h-0' : 'h-[calc(100vh-8.5rem)] min-h-[500px]'
      } flex flex-col md:flex-row`}
    >
      {/* ── LEFT PANE: CONVERSATION LIST ── */}
      <div
        className={`w-full md:w-80 lg:w-96 border-r border-slate-100 flex flex-col bg-slate-50/50 shrink-0 ${
          activeConvId ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Search header */}
        <div className="p-4 border-b border-slate-100 bg-white">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-brand-600" />
              Tin nhắn ({conversations.length})
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => chatReadService.markAllAsRead(conversations, currentUserId)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600 transition"
                title="Đánh dấu tất cả đã đọc"
              >
                <CheckCheck className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => fetchConversations()}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                title="Làm mới danh sách"
              >
                <RefreshCw className={`h-4 w-4 ${loadingConvs ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm theo tên hoặc BĐS..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-brand-500 focus:bg-white transition"
            />
          </div>
        </div>

        {/* Conversation list scroll area */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {loadingConvs && conversations.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              <RefreshCw className="mx-auto h-5 w-5 animate-spin text-brand-600 mb-2" />
              Đang nạp cuộc trò chuyện...
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="py-12 px-6 text-center text-xs text-slate-400">
              <MessageCircle className="mx-auto h-10 w-10 text-slate-300 mb-2" />
              <p className="font-semibold text-slate-600">Chưa có cuộc trò chuyện nào</p>
              <p className="mt-1">
                Khi khách hàng hoặc môi giới liên hệ, hội thoại sẽ tự động xuất hiện tại đây.
              </p>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const other = chatService.getOtherParticipant(conv, currentUserId);
              const isSelected = conv.id === activeConvId;
              const isUnread = !isSelected && chatReadService.isUnread(conv, currentUserId);

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    setActiveConvId(conv.id);
                    chatReadService.markAsRead(conv.id, currentUserId, conv.lastMessageAt);
                  }}
                  className={`w-full text-left p-4 transition flex items-start gap-3 hover:bg-slate-100/80 ${
                    isSelected ? 'bg-brand-50/70 border-l-4 border-brand-600' : 'bg-white'
                  }`}
                >
                  {/* Avatar */}
                  <div className="relative shrink-0">
                    <img
                      src={
                        other.avatar ||
                        `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(other.name || 'User')}`
                      }
                      alt=""
                      className="h-11 w-11 rounded-full object-cover border border-slate-200 bg-white"
                    />
                    <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                  </div>

                  {/* Info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p
                        className={`text-sm truncate flex items-center gap-1 ${
                          isUnread ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'
                        }`}
                      >
                        {other.name || 'Người dùng'}
                        {other.role === 'agent' && (
                          <span title="Môi giới xác minh" className="inline-flex">
                            <Shield className="h-3.5 w-3.5 text-brand-600 shrink-0" />
                          </span>
                        )}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[11px] ${
                            isUnread ? 'font-bold text-rose-600' : 'text-slate-400'
                          }`}
                        >
                          {conv.lastMessageAt
                            ? new Date(conv.lastMessageAt).toLocaleTimeString('vi-VN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : ''}
                        </span>
                        {isUnread && (
                          <span
                            className="h-2.5 w-2.5 rounded-full bg-rose-500 shrink-0 ring-2 ring-white shadow-xs"
                            title="Tin nhắn mới chưa đọc"
                          />
                        )}
                      </div>
                    </div>

                    {/* Associated Property tag if any */}
                    {conv.property && (
                      <p className="mt-0.5 text-[11px] font-medium text-brand-700 truncate flex items-center gap-1">
                        <Building2 className="h-3 w-3 shrink-0" />
                        {conv.property.title}
                      </p>
                    )}

                    {/* Last message preview */}
                    <p
                      className={`mt-1 text-xs truncate ${
                        isUnread ? 'font-bold text-slate-900' : 'text-slate-500'
                      }`}
                    >
                      {formatLastMessagePreview(conv.lastMessage)}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* ── RIGHT PANE: ACTIVE CHAT PANE ── */}
      {activeConv && otherParticipant ? (
        <div className={`flex-1 flex flex-col h-full bg-slate-50/30 ${!activeConvId ? 'hidden md:flex' : 'flex'}`}>
          {/* Active Conversation Header */}
          <div className="p-3 md:p-4 border-b border-slate-200 bg-white flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2 md:gap-3 min-w-0">
              {/* Back button on mobile */}
              <button
                type="button"
                onClick={() => setActiveConvId('')}
                className="md:hidden rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition shrink-0"
                title="Quay lại danh sách"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="relative shrink-0">
                <img
                  src={
                    otherParticipant.avatar ||
                    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(otherParticipant.name || 'User')}`
                  }
                  alt=""
                  className="h-11 w-11 rounded-full object-cover border border-slate-200"
                />
                <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-sm truncate">{otherParticipant.name}</h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      otherParticipant.role === 'agent'
                        ? 'bg-brand-50 text-brand-700 border border-brand-200'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {otherParticipant.role === 'agent' ? 'Môi giới' : 'Khách hàng'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 truncate flex items-center gap-2">
                  <span>{otherParticipant.email}</span>
                  {otherParticipant.phone && (
                    <>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {otherParticipant.phone}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Link to view property if attached */}
            {activeConv.property && (
              <Link
                to={`/client/property/${activeConv.property.id}`}
                target="_blank"
                rel="noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition shadow-2xs shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Xem bài đăng BĐS
              </Link>
            )}
          </div>

          {/* Associated Property Mini Banner */}
          {activeConv.property && (
            <div className="bg-emerald-50/60 border-b border-emerald-100/80 px-4 py-2.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span className="font-medium text-emerald-900 truncate">
                  Đang trao đổi về: <strong>{activeConv.property.title}</strong>
                </span>
                <span className="text-emerald-700 font-bold hidden sm:inline">
                  ({formatPrice(activeConv.property.price, activeConv.property.transactionType as any)})
                </span>
              </div>
              <Link
                to={`/client/property/${activeConv.property.id}`}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-700 font-bold hover:underline shrink-0 ml-2"
              >
                Chi tiết ➔
              </Link>
            </div>
          )}

          {/* Messages Scroll Area */}
          <div
            ref={messagesContainerRef}
            onScroll={handleMessagesScroll}
            className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4"
          >
            {loadingMessages ? (
              <div className="py-12 text-center text-xs text-slate-400">
                <RefreshCw className="mx-auto h-5 w-5 animate-spin text-brand-600 mb-2" />
                Đang nạp tin nhắn...
              </div>
            ) : messages.length === 0 ? (
              <div className="py-16 text-center text-slate-400">
                <MessageCircle className="mx-auto h-12 w-12 text-slate-300 mb-2" />
                <p className="font-semibold text-slate-600 text-sm">Chưa có tin nhắn trong cuộc trò chuyện này</p>
                <p className="text-xs text-slate-400 mt-1">Hãy gửi lời chào để bắt đầu kết nối!</p>
              </div>
            ) : (
              messages.map((msg) => {
                const isOwn = msg.senderId === currentUserId;

                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2.5 ${isOwn ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isOwn && (
                      <img
                        src={
                          msg.sender?.avatar ||
                          otherParticipant.avatar ||
                          `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(msg.sender?.name || 'User')}`
                        }
                        alt=""
                        className="h-7 w-7 rounded-full object-cover border border-slate-200 bg-white shrink-0 mb-1"
                      />
                    )}

                    <div className={`max-w-[80%] md:max-w-[70%] space-y-1`}>
                      <div
                        className={`rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                          isOwn
                            ? 'bg-brand-600 text-white rounded-br-xs'
                            : 'bg-white text-slate-900 border border-slate-200/80 rounded-bl-xs'
                        }`}
                      >
                        {renderMessageContent(msg.content, isOwn)}
                      </div>
                      <p
                        className={`text-[10px] text-slate-400 px-1 ${
                          isOwn ? 'text-right' : 'text-left'
                        }`}
                      >
                        {new Date(msg.createdAt).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Quick suggestions pills */}
          <div className="px-4 py-2 bg-white/80 border-t border-slate-100 flex items-center gap-2 overflow-x-auto text-xs no-scrollbar">
            <span className="text-slate-400 text-[11px] shrink-0 font-medium">Gợi ý:</span>
            <button
              type="button"
              onClick={() => handleQuickSend('Bất động sản này hiện tại còn trống không ạ?')}
              className="rounded-full bg-slate-100 px-3 py-1 text-slate-600 hover:bg-brand-50 hover:text-brand-700 transition shrink-0"
            >
              Căn này còn không ạ?
            </button>
            <button
              type="button"
              onClick={() => handleQuickSend('Cho tôi hỏi thêm về tình trạng pháp lý và sổ hồng/sổ đỏ?')}
              className="rounded-full bg-slate-100 px-3 py-1 text-slate-600 hover:bg-brand-50 hover:text-brand-700 transition shrink-0"
            >
              Hỏi pháp lý / sổ
            </button>
            <button
              type="button"
              onClick={() => handleQuickSend('Tôi có thể hẹn lịch xem nhà trực tiếp vào cuối tuần này được không?')}
              className="rounded-full bg-slate-100 px-3 py-1 text-slate-600 hover:bg-brand-50 hover:text-brand-700 transition shrink-0"
            >
              Hẹn lịch xem nhà
            </button>
          </div>

          {/* Input & Send Form with Image / Video / Attachment support */}
          <form
            onSubmit={handleSendMessage}
            className="p-3 md:p-4 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelect}
              accept="image/*,video/*"
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingMedia || sending}
              className="inline-flex items-center justify-center h-11 w-11 rounded-2xl border border-slate-200 text-slate-500 hover:text-brand-600 hover:bg-brand-50 hover:border-brand-200 disabled:opacity-50 transition shrink-0 cursor-pointer shadow-xs"
              title="Gửi hình ảnh hoặc video"
            >
              {uploadingMedia ? (
                <RefreshCw className="h-5 w-5 animate-spin text-brand-600" />
              ) : (
                <ImageIcon className="h-5 w-5" />
              )}
            </button>

            <input
              type="text"
              placeholder={uploadingMedia ? "Đang tải ảnh/video lên..." : "Nhập tin nhắn (hoặc dán ảnh Ctrl+V)..."}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onPaste={handlePaste}
              disabled={uploadingMedia}
              className="flex-1 rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100 transition"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || sending || uploadingMedia}
              className="inline-flex items-center justify-center h-11 w-11 rounded-2xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm transition shrink-0 cursor-pointer"
              title="Gửi tin nhắn (Enter)"
            >
              {sending ? <RefreshCw className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
            </button>
          </form>
        </div>
      ) : (
        /* Empty State when no conversation is selected */
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50/40">
          <MessageCircle className="h-16 w-16 text-slate-300 mb-3" />
          <h3 className="text-lg font-bold text-slate-800">Chọn cuộc trò chuyện để bắt đầu nhắn tin</h3>
          <p className="mt-1 text-sm text-slate-500 max-w-sm">
            Kết nối trực tiếp giữa khách hàng và môi giới, trao đổi thông tin bất động sản minh bạch và nhanh chóng.
          </p>
        </div>
      )}
    </div>
  );
}
