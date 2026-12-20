/* 요기조기 서비스 워커 — 1220pu: 문의 알림(웹 푸시) 전용. 캐시·fetch 가로채기 없음 */
const INBOX = "https://yogijogi.kr/host.html?tab=inbox";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { try { d = { body: e.data.text() }; } catch (__) {} }
  const title = d.title || "새 문의가 왔어요";
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || "요기조기에서 확인해 보세요.",
    icon: "/assets/apple-touch-icon.png", badge: "/assets/favicon-32.png",
    tag: d.tag || "yj-inquiry", renotify: true, lang: "ko",
    data: { url: d.url || INBOX }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  let url = (e.notification.data && e.notification.data.url) || INBOX;
  if (!/^https:\/\/yogijogi\.kr\//.test(url)) url = INBOX;
  e.waitUntil(self.clients.openWindow(url));
});
