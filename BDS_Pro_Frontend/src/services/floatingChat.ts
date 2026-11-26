import { authStorage } from '@/services/auth.service';

type Listener = () => void;

export type FloatingChatTab = 'broker' | 'ai';

interface FloatingChatState {
  isOpen: boolean;
  activeTab: FloatingChatTab;
  conversationId: string | null;
}

class FloatingChatManager {
  private state: FloatingChatState = {
    isOpen: false,
    activeTab: 'ai',
    conversationId: null,
  };

  private listeners: Set<Listener> = new Set();

  getState(): FloatingChatState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  open(conversationId?: string) {
    const isLoggedIn = !!authStorage.getUser();
    if (!isLoggedIn) {
      // Khi chưa đăng nhập: Luôn chỉ mở tab trợ lý AI
      this.openAi();
      return;
    }

    this.state = {
      isOpen: true,
      activeTab: conversationId ? 'broker' : this.state.activeTab,
      conversationId: conversationId !== undefined ? conversationId : this.state.conversationId,
    };
    this.notify();
  }

  openAi() {
    this.state = {
      ...this.state,
      isOpen: true,
      activeTab: 'ai',
    };
    this.notify();
  }

  setTab(tab: FloatingChatTab) {
    const isLoggedIn = !!authStorage.getUser();
    if (!isLoggedIn && tab === 'broker') {
      // Khi chưa đăng nhập: Không cho phép chuyển sang tin nhắn môi giới
      this.state = {
        ...this.state,
        activeTab: 'ai',
      };
      this.notify();
      return;
    }

    this.state = {
      ...this.state,
      activeTab: tab,
    };
    this.notify();
  }

  close() {
    this.state = {
      ...this.state,
      isOpen: false,
    };
    this.notify();
  }

  toggle() {
    this.state = {
      ...this.state,
      isOpen: !this.state.isOpen,
    };
    this.notify();
  }
}

export const floatingChat = new FloatingChatManager();

