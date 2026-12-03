import type { OrderStatus, PaymentMethod } from '@shedevr/shared';

/** Тексты бота для клиента (только узбекский). */
export const t = {
  welcome: (name: string, cafe: string) =>
    `Assalomu alaykum, ${name}! 👋\n\n<b>${cafe}</b> — pitsa, lavash, donar, burger va KFC.\n📍 Mirbozor\n\n` +
    `Buyurtma berish uchun «🍔 Menyu» tugmasini bosing. Mirbozor ichida yetkazib berish bepul, yoki o'zingiz olib ketasiz.`,
  btnMenu: '🍔 Menyu',
  btnOrders: '📦 Buyurtmalarim',
  btnContacts: '📞 Aloqa',
  btnTrack: '📍 Buyurtmani kuzatish',
  menuButton: 'Menyu',
  ordersText: "Buyurtmalaringiz tarixi va holati — quyidagi tugmada:",
  contacts: (address: string, phone: string | null, hours: string | null) =>
    `📍 <b>Manzil:</b> ${address}` +
    (phone ? `\n📞 <b>Telefon:</b> ${phone}` : '') +
    (hours ? `\n🕐 <b>Ish vaqti:</b> ${hours}` : ''),
  phoneSaved: (phone: string) => `✅ Raqamingiz saqlandi: ${phone}`,
  phoneNotUz: "Faqat O'zbekiston raqamlari (+998) qabul qilinadi.",
  orderCreated: (n: number) => `✅ <b>Buyurtma №${n} qabul qilindi!</b>`,
  orderWaitConfirm: 'Operator tez orada buyurtmani tasdiqlaydi.',
  total: 'Jami',
  deliveryFee: 'Yetkazib berish',
  free: 'bepul',
  negotiable: "kelishiladi (operator qo'ng'iroq qiladi)",
  delivery: '🚗 Yetkazib berish',
  pickup: "🏃 Olib ketish",
  payment: "To'lov",
  pay: { cash: 'Naqd', card_transfer: 'Karta orqali' } satisfies Record<PaymentMethod, string>,
  cardHint: (num: string, holder: string) =>
    `💳 Karta: <code>${num}</code>\n${holder}\nTo'lovni o'tkazing — operator tekshiradi.`,
  status: {
    new: 'Yangi',
    preparing: '👨‍🍳 Buyurtmangiz tayyorlanmoqda',
    ready: '✅ Buyurtmangiz tayyor',
    delivering: "🚗 Kuryer yo'lda",
    completed: '🎉 Buyurtma yakunlandi. Yoqimli ishtaha!',
    cancelled: '❌ Buyurtma bekor qilindi',
  } satisfies Record<OrderStatus, string>,
};
