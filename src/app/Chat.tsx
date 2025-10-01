'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { getRankedNewsWithPrefix } from '@/utils/getActiveNews';
import { markNewsAsUsed, getNextNews } from '@/utils/newsTracker';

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

  useEffect(() => {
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
  }, []);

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

    // ★★★ 修正箇所１：以下のBランクニュース取得・ログ出力処理を削除またはコメントアウト ★★★
    // 理由：ここでニュースが消費（使用済みマーク）されるが、画面には表示されないため。
    //        Bランクニュースの表示は insertRankBNews 関数に責務を統一する。
    /*
    const nextNews = getNextNews('B');
    if (nextNews) {
      console.log('🎯 挿入されたBランクニュース:', nextNews.id, nextNews.body);
    } else {
      console.log('😶 Bランクニュースなし');
    }
    */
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