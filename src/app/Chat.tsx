'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { getRankedNewsWithPrefix } from '@/utils/getActiveNews';
import { markNewsAsUsed, getNextNews } from '@/utils/newsTracker';

// 🚨 【ステップ3】VAPID公開鍵を定義（実際のキーに置き換えてください）
// このキーは、ステップ1で生成されたPublic Keyを使用します。
const VAPID_PUBLIC_KEY = "BDvSdGPU0jYDEx2K60qD8Kglp2VpBUddlS3GfeoxKpz4jDkUDoB_z2ADB9ku4_rr70eAwQ9jCE8feE8VRjeg8cs"; 

// Base64文字列をUint8Arrayに変換するユーティリティ関数
// (PushManager.subscribeに必要)
function urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
        .replace(/\-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}


const generateOrLoadSessionId = (): string => {
  if (typeof window === 'undefined') return '';
  let sid = localStorage.getItem('sessionId');
  if (!sid) {
    sid = crypto.randomUUID();
    localStorage.setItem('sessionId', sid);
  }
  return sid;
};

type Message = {
  role: 'user' | 'assistant';
  content: string;
};

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [turnCount, setTurnCount] = useState(0);
  const [lastUserInputTime, setLastUserInputTime] = useState<number | null>(null);
  const [bNewsInserted, setBNewsInserted] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sessionIdRef = useRef<string>(crypto.randomUUID());
  const sessionId = useMemo(() => generateOrLoadSessionId(), []);


  // ★★★ 追加: プッシュ通知購読ロジック ★★★
  const subscribeUserToPush = (registration: ServiceWorkerRegistration) => {
      // ユーザーが通知を許可しているか確認
      if (Notification.permission === 'denied') {
          console.warn('Notification permission denied by user.');
          return;
      }
      
      const subscribeOptions = {
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      };

      registration.pushManager.subscribe(subscribeOptions)
          .then(function(pushSubscription) {
              console.log('✅ Push Subscription Successful:', pushSubscription);
              
              // サーバーサイドAPIに購読情報を登録する
              fetch('/api/register-subscription', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(pushSubscription)
              });

          })
          .catch(error => {
              console.error('❌ Push Subscription failed:', error);
          });
  }

  // ★★★ Service Workerの登録と初期メッセージの表示 ★★★
  useEffect(() => {
    // 🚨 【ステップ2.2】Service Workerの登録
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/service-worker.js')
            .then(registration => {
                console.log('✅ Service Worker registered successfully:', registration);
                // 登録成功後、プッシュ購読を開始
                if (VAPID_PUBLIC_KEY !== "BDvSdGPU0jYDEx2K60qD8Kglp2VpBUddlS3GfeoxKpz4jDkUDoB_z2ADB9ku4_rr70eAwQ9jCE8feE8VRjeg8cs") {
                    subscribeUserToPush(registration);
                } else {
                    console.warn("⚠️ VAPID公開鍵が設定されていません。プッシュ通知購読はスキップされます。");
                }
            })
            .catch(error => {
                console.error('❌ Service Worker registration failed:', error);
            });
    }

    if (messages.length === 0) {
      console.log("🧪 初期useEffect実行された");

      const newsList = getRankedNewsWithPrefix('A');
      const initialNews = newsList[Math.floor(Math.random() * newsList.length)];
       
     if (initialNews?.id && initialNews.rank === 'A') {
       markNewsAsUsed(initialNews.id);
      }
    
      console.log("✅ Aランクニュース:", newsList);

      const greeting: Message = {
        role: 'assistant',
        content: 'よう来てくれたな。私は世真大学や。ちょっと変わっとるかもしれんけど、今日は話せてうれしいわ。',
      };

      const one = newsList[Math.floor(Math.random() * newsList.length)];
      const news: Message | null = one
        ? {
            role: 'assistant',
            content: `${one.prefix}${one.body}`,
          }
        : null;

      const askName: Message = {
        role: 'assistant',
        content: 'ところで、あんたのこと、なんて呼んだらええやろか？',
      };

      const initialMessages = [greeting];
      if (news) initialMessages.push(news);
      initialMessages.push(askName);
      setMessages(initialMessages);
    }
  }, []); // 依存配列が空のため、コンポーネントマウント時に一度だけ実行される

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const tooLongSilent = lastUserInputTime && now - lastUserInputTime > 10000;
      const tooManyTurns = turnCount >= 3 && !bNewsInserted;

      if (tooLongSilent || tooManyTurns) {
        insertNewsByRank('both');
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [turnCount, lastUserInputTime, bNewsInserted]);

  const sendMessage = async (newMessageContent?: string) => {
    setBNewsInserted(false);

    const content = newMessageContent ?? input.trim();
    if (!content) return;

    const userMessage: Message = { role: 'user', content };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setTurnCount((prev) => prev + 1);
    setLastUserInputTime(Date.now());
    if (!newMessageContent) setInput('');

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          messages: updatedMessages,
          sessionId: sessionIdRef.current,
        }),
      });

      if (!res.ok) {
        const errorDetails = await res.text();
        console.error("❌ APIエラー:", errorDetails);
        throw new Error('APIエラー');
      }

      const data = await res.json();
      const assistantMessage = data.message ?? 'ごめん、うまく答えられへんかったわ。';
      setMessages([...updatedMessages, { role: 'assistant', content: assistantMessage }]);
      setLastUserInputTime(Date.now());
    } catch (err) {
      console.error("❌ 通信エラー:", err);
      setMessages([...updatedMessages, { role: 'assistant', content: 'エラーが発生しました。' }]);
    }
  };
  
  const insertNewsByRank = (rank: 'A' | 'B' | 'both') => {
    const news = getNextNews(rank); // A or B or both 未使用ニュースを取得
    if (news) {
      const now = new Date();
      const newsDate = news.date ? new Date(news.date) : null;

      // 時制に応じて body または body_past を選択
      const bodyText =
        newsDate && newsDate < now && news.body_past
          ? news.body_past
          : news.body;

      const messageContent = `${news.prefixes?.[0] ?? ''}${bodyText}`;

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: messageContent },
      ]);
      console.log(`🎯 ${news.rank}ランクニュース挿入:`, news.id);
      setTurnCount(0);
      setLastUserInputTime(Date.now());
      setBNewsInserted(true);
    } else {
      console.log(`😶 ${rank}ランクニュースなし`);
      setTurnCount(0);
      setLastUserInputTime(Date.now());
      setBNewsInserted(true);
    }
  };

  return (
    <div
      className="flex flex-col h-screen"
      style={{
        backgroundImage: "url('/school.png')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      <div className="flex flex-col h-full bg-white/80 p-4">
        <div className="flex-1 overflow-y-auto space-y-4 mb-4">
          {messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            return (
              <div key={idx} className={`flex ${isUser ? 'justify-end' : 'justify-start'} items-start gap-2`}>
                {!isUser && (
                  <img
                    src="/sema-icon.png"
                    alt="AI"
                    className="w-8 h-8 rounded-full"
                  />
                )}
                <div
                  className={`p-2 rounded-md max-w-[70%] ${
                    isUser ? 'bg-blue-100 text-right' : 'bg-gray-100 text-left'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            className="flex-1 p-2 border rounded-md"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') sendMessage();
            }}
          />
          <button
            className="bg-blue-500 text-white px-4 py-2 rounded-md"
            onClick={() => sendMessage()}
          >
            送信
          </button>
        </div>
      </div>
    </div>
  );
}