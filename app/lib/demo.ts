import { seed } from './seed';
import {
  newSnapshot,
  newCommunity,
  defaultPages,
  type Site,
  type Line,
  type Quote,
  type Snapshot,
  type Community,
  type Stock,
  type Order,
} from './types';
export type Demo = { site: Site; snapshot: Snapshot; community: Community };
export function initialDemo(): Demo {
  const snapshot = newSnapshot(),
    community = newCommunity();
  community.admin = true;
  community.members = [
    { id: 'p1', name: 'Bruma', points: 90, version: 1 },
    { id: 'p2', name: 'Dwyn', points: 140, version: 1 },
  ];
  const site: Site = {
    maintenance: false,
    version: 1,
    pages: defaultPages(),
    activities: seed
      .filter((i) => ['event', 'draw'].includes(i.kind))
      .map(({ id, kind, title, description, game, date, stock, price, code, image }) => ({
        id,
        kind: kind as 'event' | 'draw',
        title,
        description,
        game,
        date,
        stock: kind === 'draw' ? 100 : stock,
        price,
        code,
        image,
      })),
  };
  snapshot.products = seed
    .filter((i) => i.kind === 'card' || i.kind === 'product')
    .map((i) => ({
      sku: i.id,
      name: i.title,
      price: Math.round(i.price * 100),
      stock: i.kind === 'card' ? 4 : 10,
      card: i.kind === 'card',
      shipping: i.kind === 'card' ? 150 : i.id === 'box' ? 695 : 495,
      active: true,
      version: 1,
    }));
  snapshot.coupons = [
    { code: 'GUARIDA10', percent: 10, limit: 100, uses: 0, active: true, expires_at: null, version: 1 },
  ];
  const now = new Date().toISOString();
  snapshot.orders = [
    {
      id: '3bd5c139-a7db-4348-97c3-17e074746555',
      created_at: now,
      status: 'paid',
      delivery: 'ship',
      ...quote(snapshot, [{ sku: 'lotus', qty: 2 }], 'ship'),
      packages: [
        {
          id: 'prueba',
          version: 1,
          items: [{ sku: 'lotus', qty: 2 }],
          state: 'sent',
          carrier: 'Transporte de prueba',
          tracking: 'DEMO-1402',
          updated_at: now,
        },
      ],
    },
  ];
  return { snapshot, site, community };
}
export function quote(snapshot: Snapshot, lines: Line[], delivery: 'pickup' | 'ship', code = ''): Quote {
  let subtotal = 0,
    cards = 0,
    max = 0;
  if (!lines.length) throw Error('stock');
  const items = lines.map(({ sku, qty }) => {
    const p = snapshot.products.find((i) => i.sku === sku && i.active);
    if (!p || p.stock < qty || !Number.isInteger(qty) || qty < 1 || qty > 100) throw Error('stock');
    if (p.card) cards += qty;
    max = Math.max(max, p.shipping);
    subtotal += p.price * qty;
    return { sku, name: p.name, price: p.price, qty };
  });
  const certified = delivery === 'ship' && cards >= snapshot.settings.threshold;
  const shipping = delivery === 'pickup' ? 0 : Math.max(max, certified ? snapshot.settings.certified_fee : 0);
  const c = snapshot.coupons.find(
    (c) =>
      c.code === code &&
      c.active &&
      (c.uses || 0) < c.limit &&
      (!c.expires_at || Date.parse(c.expires_at) > Date.now()),
  );
  if (code && !c) throw Error('coupon');
  const discount = Math.floor((subtotal * (c?.percent || 0)) / 100);
  return { subtotal, discount, shipping, certified, items, total: subtotal + shipping - discount };
}
export function demoUpdate(d: Demo, action: string, value: any) {
  const { snapshot: s, community: c } = d;
  const v = JSON.parse(JSON.stringify(value));
  if (action === 'product' || action === 'coupon') {
    const list: any[] = action === 'product' ? s.products : s.coupons;
    const k = action === 'product' ? 'sku' : 'code';
    const old = list.find((x: any) => x[k] === v[k]);
    if ((old?.version || 0) !== v.version) throw Error('conflict');
    v.version++;
    if (old) Object.assign(old, v);
    else list.push(v);
  } else if (action === 'settings') {
    s.settings = { ...v, version: v.version + 1 };
  } else if (action === 'package') {
    const o = s.orders.find((x) => x.id === v.order_id)!;
    if (o.status !== 'paid' || !v.items.length) throw Error('conflict');
    for (const line of v.items) {
      const used = o.packages
        .filter((p) => p.id !== v.id)
        .reduce((n, p) => n + (p.items.find((i) => i.sku === line.sku)?.qty || 0), 0);
      if (used + line.qty > (o.items.find((i) => i.sku === line.sku)?.qty || 0)) throw Error('conflict');
    }
    const old = o.packages.find((p) => p.id === v.id);
    if ((old?.version || 0) !== v.version) throw Error('conflict');
    v.updated_at = new Date().toISOString();
    v.version++;
    if (old) Object.assign(old, v);
    else o.packages.push({ ...v, id: v.id || crypto.randomUUID() });
  } else if (action === 'save') {
    d.site = { ...v, version: v.version + 1 };
  } else if (action === 'letter')
    c.inbox.unshift({ id: crypto.randomUUID(), body: v.body, created_at: new Date().toISOString() });
  else if (action === 'remove-letter') c.inbox = c.inbox.filter((l) => l.id !== v.id);
  else if (action === 'register') {
    c.me = { id: crypto.randomUUID(), name: v.name, points: 0, version: 1 };
    c.members.push(c.me);
  } else if (action === 'plan') {
    if (!c.me || v.version !== c.me.version) throw Error('conflict');
    c.me = { ...c.me, plan: v.plan, version: c.me.version + 1 };
    c.members = c.members.map((m) => (m.id === c.me!.id ? c.me! : m));
  } else if (action === 'points') {
    const m = c.members.find((m) => m.id === v.id)!;
    if (m.points + v.amount < 0) throw Error('conflict');
    m.points += v.amount;
    m.version++;
    if (c.me?.id === m.id) c.me = { ...m };
  } else if (action === 'enter') {
    if (!c.joined.includes(v.id)) {
      c.joined.push(v.id);
      c.counts[v.id] = 1;
    }
  } else if (action === 'leave') {
    c.joined = c.joined.filter((i) => i !== v.id);
    c.counts[v.id] = 0;
  } else if (action === 'draw') {
    if (!c.joined.includes(v.id) || !c.me) throw Error('conflict');
    d.site.activities.find((a) => a.id === v.id)!.winner = c.me.name;
  } else throw Error('invalid_input');
}
