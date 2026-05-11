# 订阅宝 PWA

这是订阅宝的 Web App 版本，可在 Safari 中添加到 iPhone 主屏幕使用。

## 本地预览

在 `pwa` 目录启动静态服务：

```sh
python3 -m http.server 4173
```

然后打开：

```text
http://127.0.0.1:4173/
```

## iPhone 使用

要在 iPhone 上像普通 App 一样添加到主屏幕，建议部署到 HTTPS 地址，例如 GitHub Pages、Cloudflare Pages 或自己的 HTTPS 服务器。

在 iPhone Safari 打开部署后的地址，然后点：

```text
分享 -> 添加到主屏幕
```

数据保存在当前浏览器本地，不会上传到服务器。

## 提醒说明

纯本地 PWA 可以在打开应用时检查近期扣费。系统级后台通知在 iOS 上通常需要添加到主屏幕、用户授权通知，并配合 Web Push 服务端。
