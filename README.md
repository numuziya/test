# Spotify Web Player Concept

Apple Music のように「ライブラリ」「検索」「再生中」を大きく見せる、Spotify 再生用のブラウザアプリです。

> 注: Apple Music の UI をそのまま複製するのではなく、余白の広いカード、丸み、半透明のサイドバーなどの雰囲気を参考にしたオリジナル UI です。Spotify の実再生には Spotify Premium アカウントと Spotify Developer Dashboard で発行した Client ID が必要です。

## 使い方

1. Spotify Developer Dashboard でアプリを作成します。
2. Redirect URI に `http://127.0.0.1:5173/` を追加します。
3. ローカルサーバーを起動します。

```bash
npm start
```

4. ブラウザで `http://127.0.0.1:5173/` を開き、Client ID を入力してログインします。

## テスト

```bash
npm test
```
