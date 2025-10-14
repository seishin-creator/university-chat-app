import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

// 購読情報を保存するデモ用のJSONファイルパス
const SUBSCRIPTIONS_FILE = path.join(process.cwd(), 'src/data', 'subscriptions.json');

export async function POST(req: Request) {
    try {
        const subscription = await req.json();

        // 既存の購読情報を読み込み
        let subscriptions = [];
        if (fs.existsSync(SUBSCRIPTIONS_FILE)) {
            const fileContent = fs.readFileSync(SUBSCRIPTIONS_FILE, 'utf-8');
            subscriptions = JSON.parse(fileContent);
        }

        // 重複チェック（デモ用。実際はIDなどで管理）
        if (!subscriptions.some((s: any) => s.endpoint === subscription.endpoint)) {
            subscriptions.push(subscription);
            fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(subscriptions, null, 2));
            console.log('✅ New subscription saved.');
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Failed to register subscription:', error);
        return NextResponse.json({ error: 'Failed to register subscription' }, { status: 500 });
    }
}