/**
 * وحدة فحص سريعة لبصمة السلة ومفتاح منع التكرار (F2/F3).
 * Run: npx tsx scripts/test-checkout-fingerprint.ts
 * لا قاعدة بيانات، لا شبكة، لا أسرار — دوال نقية فقط.
 */
import assert from "node:assert";

// getOrderIdempotencyKey يتطلب سياق متصفح شكلياً؛ الاشتقاق نفسه لا يخزّن شيئاً.
(globalThis as unknown as { window: unknown }).window = {};

import {
  cartFingerprint,
  getOrderIdempotencyKey,
} from "../src/lib/checkout-draft";

const user = "user-1";
const cart = [
  { id: "a-1", productId: "p1", quantity: 2, color: "أحمر" },
  { id: "b-2", productId: "p2", quantity: 1 },
];

// نفس السلة بترتيب مختلف ⇒ نفس البصمة والمفتاح (ثبات عبر التبويبات).
assert.strictEqual(
  cartFingerprint(user, [...cart].reverse()),
  cartFingerprint(user, cart),
  "ترتيب العناصر لا يغيّر البصمة",
);

// نفس المدخلات ⇒ نفس المفتاح دائماً، وبصيغة 32 حرفاً سداسياً يقبلها الخادم.
const key1 = getOrderIdempotencyKey(user, cart);
const key2 = getOrderIdempotencyKey(user, [...cart].reverse());
assert.strictEqual(key1, key2, "نفس السلة تعطي نفس المفتاح");
assert.match(key1, /^[a-f0-9]{32}$/, "المفتاح 32 حرفاً سداسياً");

// تغيّر الكمية/اللون/المستخدم يغيّر المفتاح (طلب جديد مختلف فعلاً).
assert.notStrictEqual(
  getOrderIdempotencyKey(user, [{ ...cart[0], quantity: 3 }, cart[1]]),
  key1,
  "تغيّر الكمية يغيّر المفتاح",
);
assert.notStrictEqual(
  getOrderIdempotencyKey(user, [{ ...cart[0], color: "أزرق" }, cart[1]]),
  key1,
  "تغيّر اللون يغيّر المفتاح",
);
assert.notStrictEqual(
  getOrderIdempotencyKey("user-2", cart),
  key1,
  "مستخدم آخر يعطي مفتاحاً آخر",
);

// إضافة نفس المنتج لاحقاً بمعرّف عنصر جديد لا تعيد المفتاح القديم.
assert.notStrictEqual(
  getOrderIdempotencyKey(user, [{ ...cart[0], id: "a-99" }, cart[1]]),
  key1,
  "معرّف عنصر جديد يغيّر المفتاح",
);

console.log("RESULT: checkout fingerprint checks passed");
