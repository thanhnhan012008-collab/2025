# Hướng dẫn bật thông báo đẩy (push) ra điện thoại

Web đã được thêm sẵn phần **nhận** thông báo đẩy (nút "🔔 Bật thông báo
trên điện thoại" trong tab **Thông báo**). Bạn cần làm thêm vài bước dưới
đây để phần **gửi** hoạt động — vì gửi push bắt buộc phải chạy từ máy chủ
(Cloud Function), không thể làm chỉ bằng code trong trình duyệt.

## Có các file trong gói này

| File | Copy vào đâu |
|---|---|
| `index.html` | Đè lên file `index.html` bạn đang host (đã có nút bật thông báo + thẻ PWA) |
| `firebase-messaging-sw.js` | Để **cùng thư mục gốc** với `index.html` |
| `manifest.json` | Để **cùng thư mục gốc** với `index.html` |
| `icons/` (4 file .png) | Để thành thư mục con `icons/` cùng cấp `index.html` |
| `functions/index.js` + `functions/package.json` | Vào project Cloud Functions của bạn (xem Bước 4) |

Sau khi copy đúng vị trí, cấu trúc thư mục host phải như sau:
```
/ (thư mục gốc web)
├── index.html
├── firebase-messaging-sw.js
├── manifest.json
├── favicon.png              (file cũ của bạn, giữ nguyên)
└── icons/
    ├── icon-192.png
    ├── icon-512.png
    ├── icon-512-maskable.png
    └── apple-touch-icon.png
```

## Bước 1 — Bật Cloud Messaging + lấy VAPID key

1. Vào [Firebase Console](https://console.firebase.google.com) → chọn project `quanlythuenhav2`.
2. **Project settings** (biểu tượng ⚙️) → tab **Cloud Messaging**.
3. Cuộn xuống mục **Web configuration** → bấm **Generate key pair**.
4. Copy chuỗi vừa tạo (bắt đầu bằng chữ `B`, khá dài).
5. Mở `index.html`, tìm dòng:
   ```js
   const PUSH_VAPID_KEY = "";
   ```
   dán key vào giữa hai dấu ngoặc kép.

## Bước 2 — Cập nhật luật Firestore (Firestore Rules)

Vào **Build → Firestore Database → Rules**, thêm đoạn sau vào bên trong
`match /databases/{database}/documents { ... }` (đặt cạnh các `match` khác,
ví dụ ngay sau khối `match /notifications/{notifId} { ... }`):

```js
match /pushTokens/{uid} {
  allow read: if isAdmin() || isSelf(uid);
  allow write: if isSelf(uid);
}
```

Bấm **Publish**. (Đoạn này cũng đã được thêm sẵn vào phần luật mẫu hiển thị
trong banner "Cần cấu hình Firebase" ở `index.html`, để bạn đối chiếu.)

## Bước 3 — Tải `firebase-messaging-sw.js` lên cùng chỗ với `index.html`

File này **phải** nằm ở thư mục gốc của tên miền (ví dụ nếu trang là
`https://ten-mien-cua-ban.com/index.html` thì service worker phải ở
`https://ten-mien-cua-ban.com/firebase-messaging-sw.js`, không được để
trong thư mục con) — trình duyệt yêu cầu vậy để nó có quyền nhận thông báo
cho toàn bộ trang.

- Nếu dùng **Firebase Hosting**: copy file vào thư mục `public/` (cùng cấp
  `index.html`) rồi `firebase deploy --only hosting`.
- Nếu dùng dịch vụ host tĩnh khác (Netlify, GitHub Pages…): upload file vào
  đúng thư mục gốc tương tự.

## Bước 4 — Deploy Cloud Function gửi push

Nếu trang web của bạn **đã có** Cloud Functions từ trước (web có nhắc tới
việc gửi email khi đăng thông báo, nên nhiều khả năng là có):

1. Mở file `functions/index.js` hiện có trong project của bạn.
2. Dán toàn bộ nội dung 2 hàm `exports.pushOnAnnouncement` và
   `exports.pushOnUserNotice` từ file `functions/index.js` đính kèm vào
   cuối file hiện có (không xoá code cũ, chỉ thêm vào).
3. Chạy `npm install firebase-admin firebase-functions --save` trong thư
   mục `functions/` để chắc chắn có đủ thư viện.
4. Deploy: `firebase deploy --only functions`.

Nếu **chưa từng có** Cloud Functions:

```bash
npm install -g firebase-tools     # nếu chưa có CLI
firebase login
firebase init functions           # chọn project quanlythuenhav2, ngôn ngữ JavaScript
```
Sau đó thay `functions/index.js` và `functions/package.json` vừa tạo bằng
2 file đính kèm trong gói này, rồi:
```bash
firebase deploy --only functions
```

> **Lưu ý:** Cloud Functions bắt buộc project ở gói **Blaze** (trả theo mức
> dùng) mới deploy được, kể cả khi lượng dùng thực tế vẫn nằm trong hạn mức
> miễn phí hằng tháng (thường vẫn là 0đ với quy mô một nhà trọ vài người).
> Vào **Project settings → Usage and billing** để nâng cấp nếu cần.

## Bước 5 — Thử nghiệm

1. Mở lại `index.html` (bản đã cập nhật) trên điện thoại, đăng nhập.
2. Vào tab **Thông báo** → bấm **"🔔 Bật thông báo trên điện thoại"** →
   chấp nhận quyền thông báo khi trình duyệt hỏi.
3. Tắt hẳn trình duyệt (hoặc chuyển sang app khác).
4. Nhờ admin đăng 1 thông báo mới (hoặc tự tạo một thanh toán để nhận
   thông báo xác nhận) — sau vài giây điện thoại sẽ hiện thông báo đẩy dù
   web đã đóng.

## Lưu ý riêng cho iPhone (iOS Safari)

iOS chỉ hỗ trợ web push từ **iOS 16.4** trở lên, và **bắt buộc** người
dùng phải **"Thêm vào Màn hình chính"** (Share → Add to Home Screen) rồi mở
web **từ icon đó** (không phải từ Safari thường) thì nút bật thông báo mới
hoạt động được. Trên Android (Chrome) thì không cần bước này, mở web bình
thường là bật được.

## Trang giờ đã là PWA thật (cài được như app)

Đã thêm `manifest.json` + bộ icon hình ngôi nhà (cùng tông xanh với logo
trên header) + service worker có cache app shell. Nhờ vậy:

- **Android/Chrome/Edge**: sau khi mở web, trình duyệt sẽ tự gợi ý "Cài đặt
  ứng dụng" (hoặc vào menu ⋮ → Cài đặt ứng dụng). Cài xong sẽ có icon riêng
  ngoài màn hình, mở lên không còn thanh địa chỉ trình duyệt, giống app thật.
- **iPhone/Safari**: dùng Share → **"Thêm vào Màn hình chính"** — lúc này sẽ
  dùng icon mới (hình nhà) thay vì favicon cũ, và mở full màn hình.
- Trang vẫn mở lại được (phần khung giao diện) ngay cả khi mất mạng tạm
  thời; riêng dữ liệu thuê nhà/tin nhắn vẫn cần mạng để tải mới.
