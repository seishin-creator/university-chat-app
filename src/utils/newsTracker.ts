// src/utils/newsTracker.ts
import newsListRaw from '@/data/news.json';

export type NewsItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  date: string | null;
  target: string;
  rank: 'A' | 'B';
  tags: string;
  prefixes?: string[];
  expiryDate?: string | null;
};

let usedNewsIds: Set<string> = new Set();

// 現在日（00:00で丸め）
const today = new Date();
today.setHours(0, 0, 0, 0);

// 日付文字列 → Date型
function parseDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? null : parsed;
}

// 有効期限チェック
function isExpired(news: NewsItem): boolean {
  const expiry = parseDate(news.expiryDate);
  const result = expiry !== null && expiry < today;
  if (result) {
    console.log(`⛔ ニュース期限切れ: ${news.id}（期限: ${news.expiryDate}）`);
  }
  return result;
}

// ✅ 初期化（例：Aランク発話済みIDなどをセット）
export function initNewsTracker(initialUsedIds: string[] = []) {
  usedNewsIds = new Set(initialUsedIds);
  console.log('✅ usedNewsIds 初期化:', [...usedNewsIds]);
}

// ✅ 状態を完全リセット
export function resetUsedNews() {
  usedNewsIds.clear();
  console.log('♻️ usedNewsIds リセット');
}

// ✅ 発話済みに追加
export function markNewsAsUsed(id: string) {
  usedNewsIds.add(id);
  console.log('📝 使用済みニュースに追加:', id);
}

// ✅ 初期ニュースをランダムに取得（Aランクのみ対象、使用済みに含める）
export function getInitialNews(): NewsItem | null {
  const now = new Date();
  const unused = newsListRaw.filter((n: NewsItem) => {
    return (
      n.rank === 'A' &&
      !usedNewsIds.has(n.id) &&
      !isExpired(n)
    );
  });

  if (unused.length === 0) {
    console.warn('📭 初期表示ニュースなし');
    return null;
  }

  const initialNews = unused[Math.floor(Math.random() * unused.length)];

  if (initialNews?.id && initialNews.rank === 'A') {
    markNewsAsUsed(initialNews.id);
  }

  return initialNews;
}

// ✅ ランク指定で次のニュースを取得（未使用・未期限切れのみ）
export function getNextNews(rank: 'A' | 'B' | 'both'): NewsItem | null {
  console.log(`🔍 getNextNews 呼び出し（rank: ${rank}）`);
  const candidates = newsListRaw.filter((news: NewsItem) => {
    return rank === 'both'
      ? (news.rank === 'A' || news.rank === 'B')
      : news.rank === rank;
  });

  console.log(`📥 候補数（rank: ${rank}）:`, candidates.length);

  const filtered = candidates.filter((news) => {
    const isUsed = usedNewsIds.has(news.id);
    const expired = isExpired(news);
    if (isUsed) console.log(`🚫 使用済みニュース除外: ${news.id}`);
    return !isUsed && !expired;
  });

  console.log(`✅ フィルタ後の候補数:`, filtered.length);

  if (filtered.length === 0) {
    console.log('⚠️ 該当ニュースなし（取得失敗）');
    return null;
  }

  const selected = filtered[Math.floor(Math.random() * filtered.length)];
  console.log('🎯 選ばれたニュース:', selected.id);
  markNewsAsUsed(selected.id);
  return selected;
}
