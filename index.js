/* ==========================================================================
   CLOUD FUNCTIONS — gửi thông báo đẩy (push) ra điện thoại.

   Nếu bạn ĐÃ CÓ project Cloud Functions từ trước (ví dụ dùng để gửi email
   khi đăng thông báo — trang web có nhắc tới việc này), chỉ cần MỞ file
   functions/index.js hiện có của bạn và DÁN các hàm exports.pushOnAnnouncement
   / exports.pushOnUserNotice bên dưới vào cuối file đó (không tạo project mới),
   rồi deploy lại. Nếu chưa có, làm theo README.md đính kèm để khởi tạo mới.

   2 hàm bên dưới tự chạy mỗi khi:
   - Admin đăng thông báo chung (collection 'notifications')
   - Có sự kiện cá nhân (collection 'userNotices', ví dụ: xác nhận thanh
     toán, tin nhắn mới, cảnh báo ngân sách…)
   rồi tìm token thiết bị (lưu ở collection 'pushTokens') của người liên
   quan và gửi push tới điện thoại của họ qua Firebase Cloud Messaging.
   ========================================================================== */
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const admin = require('firebase-admin');

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const messaging = admin.messaging();

/** Gửi push tới danh sách uid, tự dọn các token đã hết hạn/không hợp lệ. */
async function sendPushToUids(uids, { title, body, url }) {
  uids = [...new Set(uids)].filter(Boolean);
  if (!uids.length) return;

  const tokenDocs = await db.getAll(
    ...uids.map((uid) => db.collection('pushTokens').doc(uid))
  );

  const tokens = [];
  const ownerOf = {};
  tokenDocs.forEach((doc) => {
    if (!doc.exists) return;
    (doc.data().tokens || []).forEach((t) => {
      tokens.push(t);
      ownerOf[t] = doc.id;
    });
  });
  if (!tokens.length) return;

  const res = await messaging.sendEachForMulticast({
    tokens,
    notification: { title, body },
    data: { title, body, url: url || '/' },
    webpush: {
      fcmOptions: { link: url || '/' },
      notification: { icon: '/favicon.png' }
    }
  });

  // Token không còn hợp lệ (gỡ app, đổi máy…) -> xoá khỏi Firestore để lần
  // sau khỏi tốn công gửi lại vào chỗ chết.
  const badByUid = {};
  res.responses.forEach((r, i) => {
    if (r.success) return;
    const code = r.error && r.error.code;
    if (code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token') {
      const uid = ownerOf[tokens[i]];
      (badByUid[uid] ||= []).push(tokens[i]);
    }
  });
  await Promise.all(
    Object.entries(badByUid).map(([uid, badTokens]) =>
      db.collection('pushTokens').doc(uid).update({
        tokens: admin.firestore.FieldValue.arrayRemove(...badTokens)
      }).catch(() => {})
    )
  );
}

// Thông báo chung (admin đăng ở tab "Thông báo").
// Đối tượng nhận = đúng popupTargets nếu admin có chọn "chỉ hiện popup cho
// người cụ thể", ngược lại gửi cho tất cả cư dân đã duyệt (status='approved').
exports.pushOnAnnouncement = onDocumentCreated('notifications/{notifId}', async (event) => {
  const n = event.data.data();
  if (!n) return;

  let uids;
  if (Array.isArray(n.popupTargets) && n.popupTargets.length) {
    uids = n.popupTargets;
  } else {
    const snap = await db.collection('userProfiles').where('status', '==', 'approved').get();
    uids = snap.docs.map((d) => d.id);
  }

  await sendPushToUids(uids, {
    title: n.title || 'Thông báo mới',
    body: n.content || '',
    url: '/'
  });
});

// Thông báo cá nhân (tạo bởi pushUserNotice() trong index.html: xác nhận
// thanh toán, tin nhắn mới, xuất chứng từ, cảnh báo ngân sách…).
exports.pushOnUserNotice = onDocumentCreated('userNotices/{noticeId}', async (event) => {
  const notice = event.data.data();
  if (!notice || !notice.uid || !notice.text) return;

  await sendPushToUids([notice.uid], {
    title: 'Quản lý thuê nhà',
    body: notice.text,
    url: '/'
  });
});
