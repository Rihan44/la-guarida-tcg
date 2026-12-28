import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import pg from 'pg'
import { setTimeout as pause } from 'node:timers/promises'

const connectionString = process.env.SQL_TEST_DATABASE_URL
const address = {
  name: 'Prueba',
  line1: 'Calle de ejemplo',
  city: 'Guadalajara',
  province: 'Guadalajara',
  postalCode: '19001',
  country: 'ES',
  phone: '000000000',
}
const line = (sku: string, qty = 1) => ({ sku, qty })
const json = JSON.stringify

test(
  'Comercio · PostgreSQL real en una base local desechable',
  {
    skip:
      !connectionString &&
      'Define SQL_TEST_DATABASE_URL para ejecutar las pruebas de PostgreSQL.',
    timeout: 60_000,
  },
  async (t) => {
    const url = new URL(connectionString!)
    assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    assert.match(url.pathname, /^\/la_guarida_test[a-zA-Z0-9_]*$/)
    assert.equal(url.search, '')
    const db = new pg.Pool({
      connectionString,
      max: 12,
      connectionTimeoutMillis: 5000,
      statement_timeout: 9000,
    })
    t.after(async () => db.end())
    const query = async (sql: string, args: unknown[] = []) =>
      (await db.query(sql, args)).rows[0]
    const api = async (name: string, ...args: unknown[]) => {
      const client = await db.connect()
      try {
        await client.query('set role service_role')
        const placeholders = args.map((_, i) => '$' + (i + 1)).join(',')
        return (
          await client.query(
            'select public.' + name + '(' + placeholders + ') result',
            args,
          )
        ).rows[0].result
      } finally {
        client.release(true)
      }
    }
    assert.equal(
      (await query("select to_regnamespace('shop') existing")).existing,
      null,
      'Usa una base nueva para cada ejecución',
    )
    await db.query(`
    create schema auth;
    create table auth.users(id uuid primary key);
    do $$ begin
      if not exists(select from pg_roles where rolname='anon') then create role anon; end if;
      if not exists(select from pg_roles where rolname='authenticated') then create role authenticated; end if;
      if not exists(select from pg_roles where rolname='service_role') then create role service_role; end if;
    end $$;
  `)
    const dir = new URL('../supabase/migrations/', import.meta.url)
    for (const file of (await readdir(dir))
      .filter((n) => n.endsWith('.sql'))
      .sort()) {
      await db.query(await readFile(new URL(file, dir), 'utf8'))
    }
    const seedSQL = await readFile(
      new URL('../supabase/seed.sql', import.meta.url),
      'utf8',
    )
    await db.query(seedSQL)
    const admin = randomUUID()
    const users = Array.from({ length: 28 }, () => randomUUID())
    const buyer = users[0]!,
      other = users[1]!
    await db.query('insert into auth.users select unnest($1::uuid[])', [
      [admin, ...users],
    ])
    await db.query('insert into shop.admins values ($1)', [admin])
    function reserve(
      user: string,
      sku: string,
      total: number,
      key: string = randomUUID(),
      coupon: string | null = null,
    ) {
      return api(
        'reserve_order',
        user,
        key,
        json([line(sku)]),
        'pickup',
        coupon,
        null,
        total,
      )
    }
    const action = (name: string, data: object) =>
      api('admin_update', admin, name, json(data))
    const stock = (sku: string) =>
      query('select stock,reserved from shop.products where sku=$1', [sku])
    const paid = (id: string, event: string = randomUUID(), amount = 1499) =>
      api(
        'process_payment',
        event,
        id,
        'cs_' + id,
        'paid',
        amount,
        'eur',
        'pi_' + id,
      )
    const expired = (id: string) =>
      api(
        'process_payment',
        randomUUID(),
        id,
        'cs_' + id,
        'expired',
        null,
        null,
        null,
      )

    await t.test(
      'Solo el servidor puede invocar las RPC. Separación de usuarios y administradores.',
      async () => {
        for (const role of ['anon', 'authenticated']) {
          const client = await db.connect()
          try {
            await client.query('set role ' + role)
            await assert.rejects(client.query('select * from shop.orders'), {
              code: '42501',
            })
            await assert.rejects(client.query('select public.catalog()'), {
              code: '42501',
            })
            await assert.rejects(
              client.query('select public.admin_snapshot($1)', [admin]),
              { code: '42501' },
            )
          } finally {
            client.release(true)
          }
        }
        await assert.rejects(api('admin_snapshot', buyer), /forbidden/)
        await assert.rejects(api('list_orders', buyer, true), /forbidden/)
        await assert.rejects(
          api(
            'admin_update',
            buyer,
            'settings',
            json({ threshold: 1, version: 1, certified_fee: 1 }),
          ),
          /forbidden/,
        )
        const cat = await api('catalog')
        assert.equal(cat.products.length, 15)
        assert.equal(cat.products[0].reserved, undefined)
        assert.deepEqual(cat.settings, { threshold: 2, certified_fee: 595 })
      },
    )

    await t.test(
      'Precios desde base, una sola tarifa, certificado por cantidad y descuento sólo sobre artículos',
      async () => {
        const quote = (
          items: object[],
          mode = 'ship',
          promo: string | null = null,
        ) => api('quote_order', buyer, json(items), mode, promo)
        const single = await quote([line('lotus')])
        assert.equal(single.shipping, 150)
        assert.equal(single.certified, false)
        const multi = await quote([line('lotus'), line('lotus')])
        assert.equal(multi.items.length, 1)
        assert.equal(multi.certified, true)
        assert.equal(multi.shipping, 595)
        const mixed = await quote(
          [line('lotus'), line('masteryi'), line('box')],
          'ship',
          'guarida10',
        )
        assert.equal(mixed.subtotal, 6536)
        assert.equal(mixed.discount, 653)
        assert.equal(mixed.shipping, 695)
        assert.equal(mixed.total, 6578)
        const local = await quote([line('lotus', 2)], 'pickup')
        assert.equal(local.shipping, 0)
        assert.equal(local.certified, false)
        await assert.rejects(quote([line('lotus', -1)]), /invalid_input/)
        await assert.rejects(quote([line('lotus', 4), line('lotus')]), /stock/)
        await assert.rejects(reserve(buyer, 'hobbit', 1), /conflict/)
        await assert.rejects(
          reserve(buyer, 'hobbit', 1499, randomUUID(), 'NOCODE'),
          /coupon/,
        )
        assert.deepEqual(await stock('hobbit'), { stock: 10, reserved: 0 })
      },
    )

    await t.test(
      '24 compradores, una carta disponible. No se vende dos veces.',
      async () => {
        // Forzar solapamiento real. Promise.all por sí solo no garantiza que coincidan las transacciones.
        const gate = await db.connect()
        let waiting = 0
        let attempts
        try {
          await gate.query('begin')
          await gate.query(
            "select sku from shop.products where sku='eelektross' for update",
          )
          attempts = Promise.allSettled(
            users.slice(2, 26).map((u) => reserve(u, 'eelektross', 890)),
          )
          const deadline = Date.now() + 3500
          do {
            const locks =
              await gate.query(`select count(distinct pid)::int n from pg_locks
              where relation='shop.products'::regclass and not granted`)
            waiting = locks.rows[0].n
            if (waiting >= 5) break
            await pause(15)
          } while (Date.now() < deadline)
        } finally {
          await gate.query('rollback')
          gate.release()
        }
        const rows = await attempts
        assert.ok(
          waiting >= 5,
          'Al menos cinco sesiones deben competir en el mismo bloqueo',
        )
        assert.equal(rows.filter((r) => r.status === 'fulfilled').length, 1)
        for (const r of rows)
          if (r.status === 'rejected') assert.equal(r.reason.message, 'stock')
        assert.deepEqual(await stock('eelektross'), { stock: 1, reserved: 1 })
        assert.equal(
          (await api('catalog')).products.find(
            (p: { sku: string }) => p.sku === 'eelektross',
          ).stock,
          0,
        )
      },
    )

    await t.test(
      'Doble clic, webhook anterior a bind, mismo evento y distinto evento no descuentan dos veces',
      async () => {
        const key = randomUUID()
        const rows = await Promise.all(
          Array.from({ length: 12 }, () => reserve(buyer, 'hobbit', 1499, key)),
        )
        const id = rows[0].id
        assert.ok(rows.every((o) => o.id === id))
        await assert.rejects(reserve(buyer, 'deck', 1895, key), /conflict/)
        assert.deepEqual(await stock('hobbit'), { stock: 10, reserved: 1 })
        const duplicate = randomUUID()
        const results = await Promise.all(
          Array.from({ length: 12 }, (_, i) =>
            paid(id, i < 6 ? duplicate : randomUUID()),
          ),
        )
        assert.ok(results.every((r) => r.status === 'paid'))
        assert.equal((await api('bind_session', id, 'cs_' + id)).status, 'paid')
        assert.equal(
          (await api('resume_order', buyer, id)).session_id,
          'cs_' + id,
        )
        await assert.rejects(api('resume_order', other, id), /not_found/)
        await assert.rejects(api('resume_order', admin, id), /not_found/)
        await assert.rejects(
          api('resume_order', buyer, randomUUID()),
          /not_found/,
        )
        await assert.rejects(
          api('bind_session', id, 'cs_mismatch'),
          /payment_conflict/,
        )
        assert.deepEqual(await stock('hobbit'), { stock: 9, reserved: 0 })
        assert.equal((await expired(id)).status, 'paid')
        assert.equal((await api('list_orders', other)).length, 0)
        const own = await api('list_orders', buyer)
        assert.equal(own.length, 1)
        assert.equal(own[0].id, id)
        assert.equal(own[0].payment_intent, undefined)
        assert.equal(own[0].session_id, undefined)
      },
    )

    await t.test(
      'Un único uso simultáneo de cupón y devolución tras vencimiento confirmado',
      async () => {
        await action('coupon', {
          code: 'ULTIMO',
          version: 0,
          percent: 10,
          limit: 1,
          active: true,
          expires_at: null,
        })
        const tries = await Promise.allSettled(
          users
            .slice(0, 10)
            .map((u) => reserve(u, 'pack', 716, randomUUID(), 'ULTIMO')),
        )
        assert.equal(tries.filter((r) => r.status === 'fulfilled').length, 1)
        for (const r of tries)
          if (r.status === 'rejected') assert.equal(r.reason.message, 'coupon')
        const o = await query(
          "select id from shop.orders where coupon='ULTIMO'",
        )
        await api('bind_session', o.id, 'cs_' + o.id)
        await db.query(
          "update shop.orders set expires_at=now()-interval '1 minute' where id=$1",
          [o.id],
        )
        assert.ok(
          (await api('get_pending_orders', 20)).some(
            (row: { id: string }) => row.id === o.id,
          ),
        )
        assert.deepEqual(await stock('pack'), { stock: 10, reserved: 1 })
        await Promise.all([expired(o.id), expired(o.id)])
        assert.deepEqual(await stock('pack'), { stock: 10, reserved: 0 })
        assert.equal((await paid(o.id, randomUUID(), 716)).status, 'review')
        assert.deepEqual(await stock('pack'), { stock: 10, reserved: 0 })
        const order = await reserve(other, 'pack', 716, randomUUID(), 'ULTIMO')
        await paid(order.id, randomUUID(), 716)
        assert.deepEqual(
          await query(
            "select uses,reserved from shop.coupons where code='ULTIMO'",
          ),
          { uses: 1, reserved: 0 },
        )
      },
    )

    await t.test(
      'Bloqueo de SKU en orden estable y rollback completo con un artículo agotado',
      async () => {
        const first = [line('deck'), line('dice')]
        const attempts = await Promise.all(
          users
            .slice(2, 10)
            .map((u, i) =>
              api(
                'reserve_order',
                u,
                randomUUID(),
                json(i % 2 ? first : first.toReversed()),
                'pickup',
                null,
                null,
                2890,
              ),
            ),
        )
        assert.equal(attempts.length, 8)
        assert.deepEqual(await stock('deck'), { stock: 10, reserved: 8 })
        await assert.rejects(
          api(
            'reserve_order',
            other,
            randomUUID(),
            json([line('deck'), line('dice', 3)]),
            'pickup',
            null,
            null,
            4880,
          ),
          /stock/,
        )
        assert.deepEqual(await stock('deck'), { stock: 10, reserved: 8 })
        await Promise.all(attempts.map((row) => expired(row.id)))
        assert.deepEqual(await stock('dice'), { stock: 10, reserved: 0 })
      },
    )

    await t.test(
      'Pago de importe incorrecto queda en revisión y concurrencia de administradores usa version',
      async () => {
        const o = await reserve(other, 'box', 5495)
        assert.equal((await paid(o.id, randomUUID(), 5494)).status, 'review')
        assert.deepEqual(await stock('box'), { stock: 10, reserved: 1 })
        const snapshot = await api('admin_snapshot', admin)
        const box = snapshot.products.find(
          (p: { sku: string }) => p.sku === 'box',
        )
        await assert.rejects(
          action('product', { ...box, stock: 0 }),
          /conflict/,
        )
        const updates = await Promise.allSettled([
          action('product', { ...box, stock: 4 }),
          action('product', { ...box, stock: 6 }),
        ])
        assert.equal(updates.filter((r) => r.status === 'fulfilled').length, 1)
        await assert.rejects(
          action('package', {
            version: 0,
            order_id: o.id,
            state: 'preparing',
            items: [line('box')],
          }),
          /conflict/,
        )
      },
    )

    await t.test(
      'Dos bultos, sin duplicar unidades ante peticiones simultáneas. Registro de entrega.',
      async () => {
        const o = await api(
          'reserve_order',
          buyer,
          randomUUID(),
          json([line('lotus', 2)]),
          'ship',
          null,
          json(address),
          1995,
        )
        await paid(o.id, randomUUID(), 1995)
        const parcel = {
          version: 0,
          order_id: o.id,
          items: [line('lotus')],
          state: 'preparing',
        }
        const first = { ...parcel, id: randomUUID() }
        const repeated = await Promise.allSettled(
          Array.from({ length: 6 }, () => action('package', first)),
        )
        assert.equal(repeated.filter((r) => r.status === 'fulfilled').length, 1)
        const rows = await Promise.allSettled(
          Array.from({ length: 6 }, () =>
            action('package', { ...parcel, id: randomUUID() }),
          ),
        )
        assert.equal(rows.filter((r) => r.status === 'fulfilled').length, 1)
        const get = async () =>
          (await api('list_orders', buyer)).find(
            (p: { id: string }) => p.id === o.id,
          ).packages
        const parcels = await get()
        const next = { ...parcel, id: parcels[0].id, version: 1, state: 'sent' }
        await assert.rejects(action('package', next), /invalid_input/)
        const tracked = { ...next, carrier: 'Correos', tracking: 'PRUEBA-001' }
        await action('package', tracked)
        await assert.rejects(action('package', tracked), /conflict/)
        await action('package', { ...tracked, state: 'delivered', version: 2 })
        const delivered = (await get()).find(
          (p: { id: string }) => p.id === tracked.id,
        )
        assert.ok(delivered.sent_at && delivered.delivered_at)
        assert.equal(delivered.state, 'delivered')
      },
    )

    await t.test(
      'La recogida tiene su propio circuito. El pedido cerrado no se puede reabrir.',
      async () => {
        const order = await reserve(users[12]!, 'hb1', 4699)
        await paid(order.id, randomUUID(), 4699)
        const parcel = {
          order_id: order.id,
          version: 0,
          state: 'preparing',
          items: [line('hb1')],
        }
        const { key: id } = await action('package', parcel)
        await assert.rejects(
          action('package', { ...parcel, id, state: 'sent', version: 1 }),
          /invalid_input/,
        )
        await action('package', { ...parcel, id, state: 'ready', version: 1 })
        await action('package', {
          ...parcel,
          id,
          state: 'collected',
          version: 2,
        })
        await assert.rejects(
          action('package', { ...parcel, id, version: 3 }),
          /conflict/,
        )
      },
    )

    await t.test(
      'Las reservas pendientes se limitan incluso con varias claves simultáneas',
      async () => {
        const who = randomUUID()
        await db.query('insert into auth.users values($1)', [who])
        const rows = await Promise.allSettled(
          Array.from({ length: 8 }, () => reserve(who, 'hb0', 2899)),
        )
        assert.equal(rows.filter((r) => r.status === 'fulfilled').length, 3)
        for (const r of rows)
          if (r.status === 'rejected')
            assert.equal(r.reason.message, 'too_many_pending')
        const orders = await api('list_orders', who)
        await db.query(
          "update shop.orders set created_at=now()-interval '2 minutes' where user_id=$1",
          [who],
        )
        const pending = await api('get_pending_orders', 12)
        assert.ok(
          orders.every((o: { id: string }) =>
            pending.some((p: { id: string }) => p.id === o.id),
          ),
        )
        await Promise.all(orders.map((o: { id: string }) => expired(o.id)))
        assert.deepEqual(await stock('hb0'), { stock: 10, reserved: 0 })
      },
    )

    const read = (user: string | null) => api('read_site', user)
    const write = (user: string, op: string, data: object) =>
      api('write_site', user, op, json(data))
    const save = (value: object) => write(admin, 'save', value)

    await t.test(
      'La semilla se aplica una sola vez y conserva las ediciones de tienda',
      async () => {
        const { site } = await read(admin)
        assert.equal(site.activities.length, 6)
        const activities = site.activities.slice()
        activities[0] = { ...activities[0], title: 'Nuevo título' }
        await save({ ...site, activities })
        const before = await read(admin)
        const stockBefore = await stock('hobbit')
        await db.query(seedSQL)
        assert.deepEqual((await read(admin)).site, before.site)
        assert.deepEqual(await stock('hobbit'), stockBefore)
      },
    )

    await t.test(
      'Mantenimiento bloquea las compras nuevas sin impedir conciliar pagos iniciados',
      async () => {
        const o = await reserve(users[15]!, 'hb2', 13999)
        const { site } = await read(admin)
        await assert.rejects(write(other, 'save', site), /forbidden/)
        await save({ ...site, maintenance: true })
        await assert.rejects(save(site), /conflict/)
        assert.equal((await read(null)).site.pages.length, 0)
        assert.deepEqual((await api('catalog')).products, [])
        await assert.rejects(reserve(buyer, 'hb2', 13999), /maintenance/)
        assert.equal((await paid(o.id, randomUUID(), 13999)).status, 'paid')
        await save({ ...site, version: site.version + 1, maintenance: false })
        assert.equal(await api('maintenance_enabled'), false)
        assert.deepEqual(await stock('hb2'), { stock: 9, reserved: 0 })
      },
    )

    await t.test(
      'Ocultar Cartas impide comprar directamente por API. Buzón privado y limitado.',
      async () => {
        const { site } = await read(admin)
        const pages = site.pages.map((p: { slug: string; enabled: boolean }) =>
          p.slug === 'cartas'
            ? { ...p, enabled: false }
            : p.slug === 'buzon'
              ? { ...p, enabled: true }
              : p,
        )
        await save({ ...site, pages })
        assert.ok(
          !(await read(null)).site.pages.some(
            (p: { slug: string }) => p.slug === 'cartas',
          ),
        )
        assert.ok(
          !(await api('catalog')).products.some(
            (p: { card: boolean }) => p.card,
          ),
        )
        await assert.rejects(
          api('quote_order', buyer, json([line('lotus')]), 'pickup', null),
          /maintenance/,
        )
        const before = await stock('shirahoshi')
        await assert.rejects(reserve(buyer, 'shirahoshi', 200), /maintenance/)
        assert.deepEqual(await stock('shirahoshi'), before)
        const letter = { body: '¿Podemos jugar los sábados?' }
        await write(buyer, 'letter', letter)
        await assert.rejects(write(buyer, 'letter', letter), /too_many_pending/)
        assert.deepEqual((await read(other)).community.inbox, [])
        const inbox = (await read(admin)).community.inbox
        assert.equal(inbox.length, 1)
        assert.equal(inbox[0].author, undefined)
        await write(admin, 'remove-letter', { id: inbox[0].id })
        await save({ ...site, version: site.version + 1 })
      },
    )

    await t.test(
      'Puntos con versión y última plaza de torneo en paralelo',
      async () => {
        const players = users.slice(1, 9)
        await Promise.all(
          players.map((u, i) =>
            write(u, 'register', { name: 'Socio ' + (1 + i) }),
          ),
        )
        assert.equal((await read(null)).community.members.length, 0)
        const credit = { id: other, version: 1, amount: 10 }
        await assert.rejects(write(other, 'points', credit), /forbidden/)
        const points = await Promise.allSettled([
          write(admin, 'points', credit),
          write(admin, 'points', credit),
        ])
        assert.equal(points.filter((r) => r.status === 'fulfilled').length, 1)
        assert.equal((await read(other)).community.me.points, 10)
        const plan = {plan:'Guardián',version:(await read(other)).community.me.version}
        await write(other,'plan',plan)
        assert.equal((await read(other)).community.me.plan,'Guardián')
        await assert.rejects(write(other,'plan',plan), /conflict/)
        const { site } = await read(admin)
        const event = {
          id: 'noche',
          kind: 'event',
          stock: 1,
          date: '2099-12-01T10:00',
        }
        const draw = {
          id: 'torre',
          kind: 'draw',
          stock: 12,
          date: '2099-12-02T10:00',
        }
        await save({ ...site, activities: [...site.activities, event, draw] })
        const slots = await Promise.allSettled(
          players.map((u) => write(u, 'enter', { id: event.id })),
        )
        assert.equal(slots.filter((r) => r.status === 'fulfilled').length, 1)
        assert.equal((await read(admin)).community.counts.noche, 1)
        await Promise.all(
          players.map((u) => write(u, 'enter', { id: draw.id })),
        )
        await assert.rejects(write(admin, 'draw', { id: draw.id }), /conflict/)
        const ended = { ...draw, date: '2000-12-02T10:00' }
        await save({
          ...site,
          version: site.version + 1,
          activities: [...site.activities, event, ended],
        })
        const winners = await Promise.allSettled([
          write(admin, 'draw', { id: draw.id }),
          write(admin, 'draw', { id: draw.id }),
        ])
        assert.equal(winners.filter((r) => r.status === 'fulfilled').length, 1)
        const picked = (await read(admin)).site.activities.find(
          (a: { id: string }) => a.id === draw.id,
        )
        assert.match(picked.winner, /^Socio [1-8]$/)
      },
    )
  },
)
