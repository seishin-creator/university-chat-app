import { NextResponse } from 'next/server';
import webpush from 'web-push';
import fs from 'fs';
import path from 'path';

// ★★★ ステップ1で生成したキーを使用 ★★★
const VAPID_PUBLIC_KEY = "BDvSdGPU0jYDEx2K60qD8Kglp2VpBUddlS3GfeoxKpz4jDkUDoB_z2ADB9ku4_rr70eAwQ9jCE8feE8VRjeg8cs";
const VAPID_PRIVATE_KEY = "9vYNeTAjxgh_4xue5aWsBT1pLfe3Gw4bO0IYfOO2uYE";
// 送信元メールアドレス (Gmailアドレスなど)
const VAPID_SUBJECT = 'mailto:your-email@example.com'; 

webpush.setVapidDetails(
    VAPID_SUBJECT,
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
);

const SUBSCRIPTIONS_FILE = path.join(process.cwd(), 'src/data', 'subscriptions.json');
const NEWS_FILE = path.join(process.cwd(), 'src/data', 'news.json');

export async function POST() {
    try {
        // 購読情報を読み込み
        const subscriptions = JSON.parse(fs.readFileSync(SUBSCRIPTIONS_FILE, 'utf-8'));
        // 最新のニュースを読み込み
        const newsData = JSON.parse(fs.readFileSync(NEWS_FILE, 'utf-8'));
        const latestNews = newsData[0]; // 配列の最初のニュースを使用

        if (!latestNews) {
            return NextResponse.json({ success: false, message: 'No news data found.' });
        }

        // 通知ペイロード (news.jsonの内容を元に作成)
        const payload = JSON.stringify({
            title: `🔔 速報: ${latestNews.category}`,
            body: latestNews.title, // ニュースのタイトルを通知本文に
            url: latestNews.url,
        });

        const pushPromises = subscriptions.map((sub: any) => 
            webpush.sendNotification(sub, payload)
        );

        // プッシュ通知をすべて送信
        await Promise.allSettled(pushPromises);

        console.log(`✅ Sent push notification to ${subscriptions.length} users.`);
        return NextResponse.json({ success: true, count: subscriptions.length });

    } catch (error) {
        console.error('Failed to send push notification:', error);
        return NextResponse.json({ error: 'Failed to send push notification' }, { status: 500 });
    }
}