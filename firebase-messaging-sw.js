/* ==========================================================================
   SERVICE WORKER — dùng cho 2 việc:
   1) Nhận thông báo đẩy (push) khi web KHÔNG mở / chạy nền (Firebase Cloud
      Messaging).
   2) Cache app shell để trang mở được (icon, khung giao diện) cả khi mất
      mạng, và để trình duyệt cho phép "Cài đặt app" (điều kiện PWA).

   File này PHẢI được để CÙNG THƯ MỤC GỐC nơi index.html được host (ví dụ:
   cùng cấp với index.html trên Firebase Hosting / GitHub Pages…), và giữ
   nguyên tên "firebase-messaging-sw.js". Nếu để trong thư mục con, trình
   duyệt sẽ không cho phép nó nhận thông báo/kiểm soát cho toàn bộ site.

   Không cần sửa gì trong file này, trừ khi bạn đổi firebaseConfig trong
   index.html — lúc đó nhớ copy lại đúng y hệt giá trị mới vào đây.
   ========================================================================== */
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyDPdlML4jP7_QohUuoFnpdCT1foCRgl-kI",
  authDomain: "quanlythuenhav2.firebaseapp.com",
  projectId: "quanlythuenhav2",
  storageBucket: "quanlythuenhav2.firebasestorage.app",
  messagingSenderId: "336620514399",
  appId: "1:336620514399:web:39b88c706fd7ca346bbfea",
  measurementId: "G-7LQKZFP7FG"
});

const messaging = firebase.messaging();

/* Cloud Function gửi push kèm cả "notification" (tiêu đề/nội dung hiển thị)
   lẫn "data" (đường dẫn muốn mở khi bấm vào) — xem functions/index.js. */
messaging.onBackgroundMessage((payload) => {
  const title = (payload.notification && payload.notification.title)
    || (payload.data && payload.data.title) || 'Quản lý thuê nhà';
  const body = (payload.notification && payload.notification.body)
    || (payload.data && payload.data.body) || '';
  self.registration.showNotification(title, {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: (payload.data && payload.data.url) || '/' }
  });
});

// Bấm vào thông báo -> mở lại tab web đang có sẵn, hoặc mở tab mới nếu chưa có.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.indexOf(self.location.origin) === 0 && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});

/* --------------------------------------------------------------------------
   CACHE APP SHELL (cho offline + điều kiện cài đặt PWA)
   Chỉ cache đúng vài file "vỏ" tĩnh của trang. KHÔNG cache dữ liệu Firestore/
   Storage — dữ liệu thuê nhà luôn cần mạng để đọc mới nhất, cache dữ liệu đó
   dễ khiến người dùng thấy số liệu cũ/sai.
   -------------------------------------------------------------------------- */
const CACHE_VERSION = 'v2';
const CACHE_NAME = 'quanlythuenha-shell-' + CACHE_VERSION;
const SHELL_FILES = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(SHELL_FILES.map((url) => cache.add(url).catch(() => {})))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name.startsWith('quanlythuenha-shell-') && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Chỉ can thiệp file tĩnh cùng gốc site — bỏ qua hoàn toàn các gọi tới
  // Firestore/Storage/Auth (googleapis, gstatic…) để dữ liệu luôn lấy mới,
  // không bao giờ bị cache "làm giả".
  if (url.origin !== self.location.origin) return;

  // Bỏ qua các endpoint nội bộ của Firebase Hosting (như /__/auth/handler, /__/firebase/init.json...)
  if (url.pathname.startsWith('/__/')) return;

  if (req.mode === 'navigate'){
    // Ưu tiên mạng để luôn có bản mới nhất; mất mạng thì dùng bản cache.
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
        return res;
      }).catch(() => caches.match('/index.html'))
    );
    return;
  }

  if (SHELL_FILES.includes(url.pathname)){
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req))
    );
  }
});
