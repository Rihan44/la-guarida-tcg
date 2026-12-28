export type Stock = {
  game?: string;
  description?: string;
  art?: string;
  market_url?: string;
  sku: string;
  name: string;
  card: boolean;
  price: number;
  stock: number;
  shipping: number;
  reserved?: number;
  version: number;
  active: boolean;
};
export type Coupon = {
  code: string;
  percent: number;
  limit: number;
  uses?: number;
  reserved?: number;
  active: boolean;
  expires_at: string | null;
  version: number;
};
export type Parcel = {
  id: string;
  carrier: string | null;
  tracking: string | null;
  state: string;
  items: { sku: string; qty: number }[];
  version: number;
  created_at?: string;
  sent_at?: string | null;
  delivered_at?: string | null;
  updated_at?: string;
};
export type Address = {
  name: string;
  line1: string;
  line2?: string;
  postalCode: string;
  city: string;
  province: string;
  country: 'ES';
  phone: string;
};
export type Line = { sku: string; qty: number };
export type Quote = {
  subtotal: number;
  discount: number;
  shipping: number;
  certified: boolean;
  total: number;
  items: (Line & { name: string; price: number })[];
};
export type Order = Quote & {
  paid_at?: string | null;
  coupon?: string | null;
  id: string;
  created_at: string;
  status: string;
  delivery: 'ship' | 'pickup';
  address?: Address | null;
  packages: Parcel[];
};
export type Page = {
  slug: string;
  title: string;
  kind: 'fixed' | 'text' | 'gallery' | 'inbox';
  enabled: boolean;
  body: string;
  photos: { src: string; alt: string }[];
};
export type Activity = {
  id: string;
  kind: 'event' | 'draw';
  title: string;
  description: string;
  game: string;
  date: string;
  stock: number;
  price: number;
  code: string;
  image: string;
  winner?: string;
};
export type Site = { maintenance: boolean; version: number; pages: Page[]; activities: Activity[] };
export type Player = {
  plan?: 'Aventurero' | 'Guardián';
  name: string;
  id: string;
  points: number;
  version: number;
};
export type Community = {
  me: Player | null;
  members: Player[];
  joined: string[];
  counts: Record<string, number>;
  inbox: { id: string; body: string; created_at: string }[];
  admin: boolean;
};
export type Snapshot = {
  products: Stock[];
  coupons: Coupon[];
  orders: Order[];
  settings: { threshold: number; certified_fee: number; version: number };
};
export const money = (c: number) =>
  new Intl.NumberFormat('es-ES', { currency: 'EUR', style: 'currency' }).format(c / 100);
export const routeNames = { tienda: 'Tienda', cartas: 'Cartas', eventos: 'Eventos', sorteos: 'Sorteos' };
export const defaultPages = (): Page[] => [
  ...Object.entries(routeNames).map(([slug, title]) => ({
    slug,
    title,
    kind: 'fixed' as const,
    enabled: true,
    body: '',
    photos: [],
  })),
  {
    slug: 'salon',
    title: 'Hall of Fame',
    kind: 'gallery',
    enabled: false,
    body: 'Las leyendas de La Guarida',
    photos: [],
  },
  {
    slug: 'buzon',
    title: 'Buzón de sugerencias',
    kind: 'inbox',
    enabled: false,
    body: 'Deja tu mensaje en el pergamino.',
    photos: [],
  },
];
export const newCommunity = (): Community => ({
  me: null,
  members: [],
  joined: [],
  counts: {},
  inbox: [],
  admin: false,
});
export const newSnapshot = (): Snapshot => ({
  products: [],
  coupons: [],
  orders: [],
  settings: { threshold: 2, certified_fee: 595, version: 1 },
});
