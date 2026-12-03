import type { Locale, OrderStatus, PaymentMethod } from '@shedevr/shared';

/** Тексты бота для клиента (uz — по умолчанию). */
const uz = {
  welcome: (name: string, cafe: string) =>
    `Assalomu alaykum, ${name}! 👋\n\n<b>${cafe}</b> — lavash, burger, hot-dog va pitsa.\n\n` +
    `Buyurtma berish uchun «🍔 Menyu» tugmasini bosing — yetkazib beramiz yoki o'zingiz olib ketasiz.`,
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

const ru: typeof uz = {
  welcome: (name, cafe) =>
    `Здравствуйте, ${name}! 👋\n\n<b>${cafe}</b> — лаваш, бургеры, хот-доги и пицца.\n\n` +
    `Чтобы сделать заказ, нажмите «🍔 Меню» — привезём или заберёте сами.`,
  btnMenu: '🍔 Меню',
  btnOrders: '📦 Мои заказы',
  btnContacts: '📞 Контакты',
  btnTrack: '📍 Отследить заказ',
  menuButton: 'Меню',
  ordersText: 'История и статус ваших заказов — по кнопке ниже:',
  contacts: (address, phone, hours) =>
    `📍 <b>Адрес:</b> ${address}` +
    (phone ? `\n📞 <b>Телефон:</b> ${phone}` : '') +
    (hours ? `\n🕐 <b>Часы работы:</b> ${hours}` : ''),
  phoneSaved: (phone) => `✅ Номер сохранён: ${phone}`,
  phoneNotUz: 'Принимаются только номера Узбекистана (+998).',
  orderCreated: (n) => `✅ <b>Заказ №${n} принят!</b>`,
  orderWaitConfirm: 'Оператор скоро подтвердит заказ.',
  total: 'Итого',
  deliveryFee: 'Доставка',
  free: 'бесплатно',
  delivery: '🚗 Доставка',
  pickup: '🏃 Самовывоз',
  payment: 'Оплата',
  pay: { cash: 'Наличные', card_transfer: 'Перевод на карту' },
  cardHint: (num, holder) => `💳 Карта: <code>${num}</code>\n${holder}\nПереведите оплату — оператор проверит.`,
  status: {
    new: 'Новый',
    preparing: '👨‍🍳 Ваш заказ готовится',
    ready: '✅ Ваш заказ готов',
    delivering: '🚗 Курьер в пути',
    completed: '🎉 Заказ выполнен. Приятного аппетита!',
    cancelled: '❌ Заказ отменён',
  },
};

export const botTexts = (locale: Locale) => (locale === 'ru' ? ru : uz);
