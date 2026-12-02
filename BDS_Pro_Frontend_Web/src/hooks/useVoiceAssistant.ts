import { useCallback, useEffect, useRef, useState } from 'react';

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/** Làm sạch ký tự Markdown / Emoji trước khi đọc bằng giọng nói */
function cleanTextForSpeech(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/[`#_~>]/g, '')
    .replace(/[•▪▫👉📍💰📋🏦⚖️📊✨📝🎯🔐🤖]/g, '')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function useVoiceAssistant() {
  const isSttSupported = Boolean(getSpeechRecognitionCtor());
  const isTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const finalBufferRef = useRef('');

  const stopSpeaking = useCallback(() => {
    if (!isTtsSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {}
    setIsSpeaking(false);
  }, [isTtsSupported]);

  const speak = useCallback(
    (text: string) => {
      if (!isTtsSupported || !text.trim()) return;
      const cleaned = cleanTextForSpeech(text);
      if (!cleaned) return;

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.lang = 'vi-VN';
        utterance.rate = 1.03;

        const voices = window.speechSynthesis.getVoices();
        const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
        if (viVoice) {
          utterance.voice = viVoice;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [isTtsSupported],
  );

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {}
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    (onFinalTranscript: (transcript: string) => void) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError('Trình duyệt hiện tại chưa hỗ trợ nhận diện giọng nói (hãy dùng Chrome hoặc Edge).');
        return;
      }

      stopSpeaking();
      setVoiceError(null);
      setInterimTranscript('');
      finalBufferRef.current = '';

      try {
        const recognition = new Ctor();
        recognition.lang = 'vi-VN';
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
          setIsListening(true);
        };

        recognition.onresult = (event) => {
          let interim = '';
          let finalChunk = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const piece = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) {
              finalChunk += piece;
            } else {
              interim += piece;
            }
          }
          if (finalChunk) {
            finalBufferRef.current = `${finalBufferRef.current} ${finalChunk}`.trim();
          }
          setInterimTranscript(interim || finalBufferRef.current);
        };

        recognition.onerror = (event) => {
          setIsListening(false);
          if (event.error === 'not-allowed') {
            setVoiceError('Vui lòng cấp quyền Micro trên trình duyệt để nói với AI.');
          } else if (event.error === 'no-speech') {
            setVoiceError('Không nghe thấy giọng nói. Hãy bấm Micro và thử nói lại.');
          } else if (event.error !== 'aborted') {
            setVoiceError(`Lỗi nhận diện giọng nói (${event.error}).`);
          }
        };

        recognition.onend = () => {
          setIsListening(false);
          const finalText = finalBufferRef.current.trim();
          setInterimTranscript('');
          if (finalText) {
            onFinalTranscript(finalText);
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        setIsListening(false);
        setVoiceError('Không thể khởi động Micro. Vui lòng kiểm tra quyền trình duyệt.');
      }
    },
    [stopSpeaking],
  );

  const toggleListening = useCallback(
    (onFinalTranscript: (transcript: string) => void) => {
      if (isListening) {
        stopListening();
      } else {
        startListening(onFinalTranscript);
      }
    },
    [isListening, startListening, stopListening],
  );

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {}
      stopSpeaking();
    };
  }, [stopSpeaking]);

  return {
    isSttSupported,
    isTtsSupported,
    isListening,
    interimTranscript,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    isSpeaking,
    autoSpeak,
    setAutoSpeak,
    startListening,
    stopListening,
    toggleListening,
    speak,
    stopSpeaking,
  };
}
