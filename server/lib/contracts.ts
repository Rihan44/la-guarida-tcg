import { z } from 'zod';

const clean = (n: number) =>
  z
    .string()
    .trim()
    .max(n)
    .regex(/^[^\p{Cc}<>]*$/u);
const required = (n: number) => clean(n).min(1);
const cents = z.int().min(0).max(99_999_999);
const sku = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/);
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{2,40}$/);
const version = z.int().nonnegative();
const items = z
  .array(z.strictObject({ sku, qty: z.int().min(1).max(100) }))
  .min(1)
  .max(50)
  .refine((rows) => new Set(rows.map((i) => i.sku)).size === rows.length);

const address = z.strictObject({
  name: required(120),
  line1: required(160),
  line2: clean(160).optional(),
  city: required(100),
  province: required(100),
  country: z.literal('ES'),
  postalCode: z
    .string()
    .trim()
    .regex(/^(0[1-9]|[1-4][0-9]|5[0-2])\d{3}$/),
  phone: z
    .string()
    .trim()
    .max(20)
    .regex(/^\+?[\d\s-]{9,19}$/)
    .refine((v) => v.replace(/\D/g, '').length >= 9),
});

export const quoteInput = z.strictObject({
  items,
  delivery: z.enum(['ship', 'pickup']),
  coupon: code.nullish(),
});
export const checkoutInput = quoteInput
  .extend({
    expectedTotal: cents.min(50),
    address: address.nullish(),
  })
  .refine((data) => (data.delivery === 'ship' ? Boolean(data.address) : !data.address));

export function quoteArgs(user: string, data: z.output<typeof quoteInput>) {
  return {
    p_user: user,
    p_items: data.items.toSorted((a, b) => (a.sku === b.sku ? 0 : a.sku < b.sku ? -1 : 1)),
    p_delivery: data.delivery,
    p_coupon: data.coupon ?? null,
  };
}

export const adminInput = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('product'),
    data: z.strictObject({
      sku,
      version,
      name: required(160),
      price: cents.positive(),
      stock: z.int().min(0).max(10_000_000),
      shipping: cents.max(100_000),
      card: z.boolean(),
      active: z.boolean(),
      game: required(60).optional(),
      description: z.string().max(1500).optional(),
      art: z
        .string()
        .regex(/^\/(art|cartas)\/[a-z0-9_-]+\.webp$/)
        .optional(),
      market_url: z
        .string()
        .max(800)
        .refine((v) => !v || v.startsWith('https://www.cardmarket.com/es/'))
        .optional(),
    }),
  }),
  z.strictObject({
    action: z.literal('coupon'),
    data: z.strictObject({
      code,
      version,
      percent: z.int().min(1).max(100),
      limit: z.int().min(1).max(10_000_000),
      expires_at: z.iso.datetime({ offset: true }).nullable(),
      active: z.boolean(),
    }),
  }),
  z.strictObject({
    action: z.literal('settings'),
    data: z.strictObject({ version, threshold: z.int().min(1).max(5000), certified_fee: cents.max(100_000) }),
  }),
  z.strictObject({
    action: z.literal('package'),
    data: z.strictObject({
      id: z.uuid().optional(),
      order_id: z.uuid(),
      version,
      items,
      carrier: clean(80).nullish(),
      tracking: clean(120).nullish(),
      state: z.enum(['preparing', 'sent', 'delivered', 'ready', 'collected']),
    }),
  }),
]);
