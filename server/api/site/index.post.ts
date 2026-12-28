import { defineEventHandler } from 'h3';
import { z } from 'zod';
import { privateResponse, serviceDatabase, requireUser, parseBody, callRpc } from '../../lib/shop';
const text = (max: number) => z.string().trim().max(max);
const fixed = ['tienda', 'cartas', 'eventos', 'sorteos'];
const reserved = [
  'inicio',
  'admin',
  'pedidos',
  'pago',
  'cuenta',
  'buscar',
  'mantenimiento',
  'constructor',
  'prototype',
];
const page = z
  .strictObject({
    slug: z
      .string()
      .regex(/^[a-z][a-z0-9-]{1,39}$/)
      .refine((s) => !reserved.includes(s)),
    title: text(60).min(1),
    kind: z.enum(['fixed', 'text', 'gallery', 'inbox']),
    enabled: z.boolean(),
    body: text(8000),
    photos: z
      .array(
        z.strictObject({
          src: z
            .string()
            .max(250000)
            .regex(/^data:image\/webp;base64,UklGR[a-zA-Z0-9+/=]+$/),
          alt: text(180).min(1),
        }),
      )
      .max(12),
  })
  .refine((p) => fixed.includes(p.slug) === (p.kind === 'fixed'));
const activity = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{2,50}$/),
  kind: z.enum(['event', 'draw']),
  title: text(110).min(2),
  description: text(3000),
  game: text(60),
  date: z.iso.datetime({ local: true, precision: -1 }).refine((s) => s.length === 16),
  stock: z.int().min(1).max(5000),
  price: z.number().min(0).max(9000),
  code: text(40),
  image: z.string().regex(/^\/art\/[a-z0-9-]{1,60}\.webp$/),
  winner: text(40).optional(),
});
const version = z.int().positive();
const site = z.strictObject({
  maintenance: z.boolean(),
  version,
  pages: z
    .array(page)
    .max(30)
    .refine(
      (p) =>
        fixed.every((s) => p.some((x) => x.slug === s)) && new Set(p.map((x) => x.slug)).size === p.length,
    ),
  activities: z
    .array(activity)
    .max(250)
    .refine((p) => new Set(p.map((x) => x.id)).size === p.length),
});
const action = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('save'), data: site }),
  z.strictObject({
    action: z.literal('plan'),
    data: z.strictObject({ version, plan: z.enum(['Aventurero', 'Guardián']) }),
  }),
  z.strictObject({ action: z.literal('register'), data: z.strictObject({ name: text(40).min(2) }) }),
  z.strictObject({
    action: z.literal('points'),
    data: z.strictObject({ id: z.uuid(), version, amount: z.int().min(-10000).max(10000) }),
  }),
  z.strictObject({ action: z.literal('letter'), data: z.strictObject({ body: text(1200).min(4) }) }),
  z.strictObject({ action: z.literal('remove-letter'), data: z.strictObject({ id: z.uuid() }) }),
  z.strictObject({
    action: z.enum(['enter', 'leave', 'draw']),
    data: z.strictObject({ id: activity.shape.id }),
  }),
]);
export default defineEventHandler(async (e) => {
  privateResponse(e);
  const db = serviceDatabase(),
    uid = await requireUser(e, db);
  const dto = await parseBody(e, action, 2_000_000);
  return callRpc(db, 'write_site', { p_user: uid, p_action: dto.action, p_data: dto.data });
});
