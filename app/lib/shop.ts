import { ref, computed, reactive, onScopeDispose, inject, type InjectionKey } from 'vue';
import type { SupabaseClient, Session } from '@supabase/supabase-js';
import { seed } from './seed';
import {
  defaultPages,
  newSnapshot,
  newCommunity,
  type Order,
  type Site,
  type Community,
  type Snapshot,
  type Quote,
  type Address,
  type Line,
} from './types';
import { quote, initialDemo, demoUpdate } from './demo';
import { newItem } from './model';
export const key: InjectionKey<ReturnType<typeof createShop>> = Symbol('shop');
export const useShop = () => inject(key)!;
const localKey = 'lg-demo-nuxt-v1';

const message: Record<string, string> = {
  email_unverified: 'Confirma tu correo para acceder a tu cuenta.',
  login_failed: 'No se pudo iniciar sesión. Revisa tus datos o confirma tu correo.',
  oauth_failed: 'No se pudo completar el acceso con Google. Vuelve a intentarlo.',
  registration_failed: 'No se pudo iniciar el registro. Revisa tus datos e inténtalo más tarde.',
  rate_limit: 'Espera un momento antes de solicitar otro correo.',
  conflict: 'Hay un conflicto con los datos actuales. Actualiza y revisa los cambios.',
  maintenance: 'La tienda está cerrada temporalmente.',
  coupon: 'Código no válido, agotado o caducado.',
  stock: 'Ya no hay suficientes unidades.',
  unauthorized: 'Accede a tu cuenta para continuar.',
  invalid_input: 'Revisa los campos y el importe mínimo de 0,50 €.',
  forbidden: 'Esta acción no está disponible para tu cuenta.',
  too_many_pending: 'Espera un poco antes de volver a intentarlo.',
  retry_same_key: 'No se pudo confirmar la operación. Reintenta sin cambiar el pedido.',
  unavailable: 'El producto ya no está disponible.',
  payment_conflict: 'Revisa tus pedidos antes de volver a pagar.',
  identity: 'La sesión ha cambiado. Vuelve a entrar.',
};
function failure(e: any) {
  return (
    message[e?.data?.data?.code || e?.message] ||
    'No se pudo completar la operación. Comprueba los datos y la conexión.'
  );
}
function restore() {
  try {
    const x = sessionStorage.getItem(localKey);
    if (x) return JSON.parse(x) as ReturnType<typeof initialDemo>;
  } catch {}
  return initialDemo();
}
export function createShop(config: { mode: string; supabaseUrl: string; supabaseKey: string }) {
  const demo = config.mode === 'demo';
  const db = ref(
    demo
      ? restore()
      : {
          site: { maintenance: false, pages: defaultPages(), version: 1, activities: [] } as Site,
          community: newCommunity(),
          snapshot: newSnapshot(),
        },
  );
  const s = computed(() => db.value.snapshot),
    c = computed(() => db.value.community),
    site = computed(() => db.value.site);
  const session = ref<Session | null>(null),
    loading = ref(!demo),
    error = ref(false),
    busy = ref(false),
    msg = ref('');
  const confirmationPending = ref(false);
  const basket = ref<Line[]>([]),
    myOrders = ref<Order[]>([]),
    signed = computed(() => demo || !!session.value);
  let client: SupabaseClient | undefined,
    dispose: (() => void) | undefined,
    rev = 0,
    stopped = false,
    timer: ReturnType<typeof setTimeout> | undefined;
  const orders = computed(() => (demo ? s.value.orders : myOrders.value));
  const sales = computed(() =>
    s.value.products
      .filter(
        (p) =>
          p.active !== false &&
          site.value.pages.some((x) => x.slug === (p.card ? 'cartas' : 'tienda') && x.enabled),
      )
      .map((p) => {
        const prior = seed.find((i) => i.id === p.sku) ?? newItem(p.card ? 'card' : 'product');
        const link = p.market_url ?? prior.url;
        return {
          ...prior,
          game: p.game || prior.game,
          image: p.art || prior.image,
          description: p.description ?? prior.description,
          url: link?.startsWith('https://www.cardmarket.com/es/') ? link : '',
          id: p.sku,
          title: p.name,
          price: p.price / 100,
          stock: p.stock - (p.reserved || 0),
          kind: p.card ? 'card' : 'product',
          cents: p.price,
        };
      }),
  );
  const visibleLines = computed(() =>
    basket.value.flatMap((l) => {
      const p = sales.value.find((p) => p.id === l.sku);
      return p ? [{ ...l, ...p }] : [];
    }),
  );
  function notify(text: string) {
    msg.value = text;
    clearTimeout(timer);
    timer = setTimeout(() => (msg.value = ''), 4400);
  }
  function persist() {
    if (demo)
      try {
        sessionStorage.setItem(localKey, JSON.stringify(db.value));
      } catch {
        notify('Sin espacio de sesión. Los cambios se perderán al recargar.');
      }
  }
  function reset() {
    sessionStorage.removeItem(localKey);
    basket.value = [];
    db.value = initialDemo();
    location.hash = 'inicio';
  }
  function add(sku: string, by = 1) {
    if (busy.value) return;
    const p = sales.value.find((p) => p.id === sku),
      line = basket.value.find((l) => l.sku === sku),
      qty = (line?.qty || 0) + by;
    if (qty <= 0) {
      basket.value = basket.value.filter((l) => l.sku !== sku);
      return;
    }
    if (!p || qty > Math.min(100, p.stock) || (!line && basket.value.length >= 50))
      return notify('No puedes añadir más unidades.');
    if (line) line.qty = qty;
    else basket.value.push({ sku, qty });
    if (by > 0) notify('Añadido a la cesta');
  }
  async function api<T>(path: string, body?: object, id?: string): Promise<T> {
    const token = session.value?.access_token;
    return (await $fetch<T>('/api/' + path, {
      method: body ? 'POST' : 'GET',
      body,
      retry: 0,
      timeout: 30000,
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(id ? { 'Idempotency-Key': id } : {}),
      },
    })) as T;
  }
  async function refresh() {
    if (demo) return;
    const seq = ++rev;
    error.value = false;
    try {
      const [base, cat] = await Promise.all([
        api<{ site: Site; community: Community }>('site'),
        api<Pick<Snapshot, 'products' | 'settings'>>('catalog'),
      ]);
      if (seq !== rev || stopped) return;
      const [snapshot, mine] = await Promise.all([
        base.community.admin ? api<Snapshot>('admin') : Promise.resolve({ ...newSnapshot(), ...cat }),
        session.value ? api<Order[]>('orders') : Promise.resolve([]),
      ]);
      if (seq !== rev || stopped) return;
      db.value = { ...base, snapshot };
      myOrders.value = mine;
      const active = sessionStorage.getItem('lg-pending-' + session.value?.user.id);
      if (active && mine.some((o) => o.id === active && o.status !== 'reserved')) {
        if (mine.some((o) => o.id === active && o.status === 'paid')) basket.value = [];
        sessionStorage.removeItem('lg-pending-' + session.value?.user.id);
        sessionStorage.removeItem(intentKey());
      }
    } catch (e: any) {
      if (
        seq === rev &&
        !stopped &&
        session.value &&
        client &&
        (e?.data?.data?.code === 'email_unverified' || e?.data?.data?.code === 'unauthorized')
      ) {
        notify(failure(e));
        await logout();
        return;
      }
      if (!stopped && seq === rev) {
        error.value = true;
        notify(failure(e));
      }
    } finally {
      if (seq === rev) loading.value = false;
    }
  }
  async function start() {
    if (demo) return;
    try {
      if (config.mode !== 'test' || !config.supabaseUrl || !config.supabaseKey) throw Error();
      const { createClient } = await import('@supabase/supabase-js');
      if (stopped) return;
      client = createClient(config.supabaseUrl, config.supabaseKey, {
        auth: { flowType: 'pkce', detectSessionInUrl: false },
      });
      const incoming = new URL(location.href);
      const code = incoming.searchParams.get('code');
      const denied = incoming.searchParams.has('error') || /^#error=/.test(incoming.hash);
      if (code || denied) {
        history.replaceState(history.state, '', '/');
        location.hash = 'cuenta';
        let ok = false;
        if (code && !denied) {
          const result = await client.auth.exchangeCodeForSession(code).catch(() => null);
          ok = Boolean(result?.data.session?.user.email_confirmed_at);
        }
        if (stopped) return;
        if (ok) restoreBasket();
        else {
          try {
            sessionStorage.removeItem('lg-before-auth');
          } catch {}
          notify('No se pudo completar el acceso. Vuelve a entrar o solicita otro enlace.');
        }
      }
      const { data } = client.auth.onAuthStateChange((ev, v) => {
        if (stopped) return;
        if (v && (!v.user.email || !v.user.email_confirmed_at || v.user.is_anonymous)) {
          v = null;
          notify(message.email_unverified!);
        }
        if (v) confirmationPending.value = false;
        if (session.value?.user.id !== v?.user.id) {
          ++rev;
          loading.value = true;
          myOrders.value = [];
          db.value = {
            site: { maintenance: false, pages: [], version: 0, activities: [] },
            community: newCommunity(),
            snapshot: newSnapshot(),
          };
          if (!v || session.value) basket.value = [];
        }
        session.value = v;
        if (ev !== 'TOKEN_REFRESHED') void refresh();
      });
      dispose = () => data.subscription.unsubscribe();
    } catch {
      error.value = true;
      loading.value = false;
    }
  }
  onScopeDispose(() => {
    stopped = true;
    rev++;
    dispose?.();
    void client?.auth.stopAutoRefresh();
    clearTimeout(timer);
  });
  async function guarded(fn: () => Promise<void>) {
    if (busy.value) return false;
    busy.value = true;
    try {
      await fn();
      return true;
    } catch (e) {
      notify(failure(e));
      return false;
    } finally {
      busy.value = false;
    }
  }
  // Los únicos datos recuperables después de la redirección son referencias y cantidades.
  function rememberBasket() {
    try {
      sessionStorage.setItem(
        'lg-before-auth',
        JSON.stringify({ until: Date.now() + 15 * 60000, lines: basket.value }),
      );
    } catch {}
  }
  function restoreBasket() {
    try {
      const current = sessionStorage.getItem('lg-before-auth');
      sessionStorage.removeItem('lg-before-auth');
      if (!current) return;
      const { until, lines } = JSON.parse(current);
      if (!Number.isSafeInteger(until) || until < Date.now() || !Array.isArray(lines) || lines.length > 50)
        return;
      const seen = new Set<string>();
      const restored: Line[] = [];
      for (const line of lines) {
        if (
          typeof line?.sku !== 'string' ||
          line.sku.length > 100 ||
          seen.has(line.sku) ||
          !Number.isInteger(line.qty) ||
          line.qty < 1 ||
          line.qty > 100
        )
          return;
        seen.add(line.sku);
        restored.push({ sku: line.sku, qty: line.qty });
      }
      basket.value = restored;
    } catch {}
  }
  const redirect = () => location.origin + '/';
  const google = () =>
    guarded(async () => {
      if (!client || session.value) throw Error('identity');
      rememberBasket();
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: redirect() },
      });
      if (error) throw Error('oauth_failed');
    });
  const resend = (email: string) =>
    guarded(async () => {
      if (!client || session.value || !email) throw Error('identity');
      const { error } = await client.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: redirect() },
      });
      if (error) throw Error('rate_limit');
      notify('Si hay un registro pendiente, recibirás un nuevo enlace.');
    });
  const login = (email: string, password: string, register: boolean) =>
    guarded(async () => {
      if (!client || session.value) throw Error('identity');
      if (register) {
        rememberBasket();
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirect() },
        });
        if (error) throw Error('registration_failed');
        // Con Confirm Email activo el registro nunca devuelve sesión hasta la verificación.
        if (data.session) {
          await logout();
          throw Error('registration_failed');
        }
        confirmationPending.value = true;
        return;
      }
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error?.code === 'email_not_confirmed') confirmationPending.value = true;
      if (error || !data.session?.user.email_confirmed_at) throw Error('login_failed');
      try {
        sessionStorage.removeItem('lg-before-auth');
      } catch {}
      notify('Sesión iniciada');
    });
  async function logout() {
    if (client) {
      const r = await client.auth.signOut({ scope: 'local' });
      if (r.error) {
        session.value = null;
        ++rev;
        myOrders.value = [];
        basket.value = [];
        db.value = {
          site: { maintenance: false, pages: [], version: 0, activities: [] },
          community: newCommunity(),
          snapshot: newSnapshot(),
        };
        notify('No se pudo cerrar la sesión remota. Vuelve a intentarlo.');
        await refresh();
      }
    }
  }
  const save = (action: string, data: object) =>
    guarded(async () => {
      if (demo) {
        demoUpdate(db.value, action, data);
        persist();
      } else {
        await api(['coupon', 'settings', 'product', 'package'].includes(action) ? 'admin' : 'site', {
          action,
          data,
        });
        await refresh();
      }
      notify('Cambios guardados');
    });
  type Draft = { items: Line[]; delivery: 'pickup' | 'ship'; coupon?: string };
  async function price(draft: Draft) {
    try {
      return demo
        ? quote(s.value, draft.items, draft.delivery, draft.coupon)
        : await api<Quote>('quote', draft);
    } catch (e) {
      throw Error(failure(e));
    }
  }
  const checkout = (draft: Draft, address: Address | undefined, q: Quote, id: string) =>
    guarded(async () => {
      if (demo) {
        if (site.value.maintenance) throw Error('maintenance');
        const fresh = quote(s.value, draft.items, draft.delivery, draft.coupon);
        if (q.total !== fresh.total || fresh.total < 50) throw Error('invalid_input');
        if (!s.value.orders.some((o) => o.id === id)) {
          for (const item of fresh.items) s.value.products.find((p) => p.sku === item.sku)!.stock -= item.qty;
          const promo = s.value.coupons.find((i) => i.code === draft.coupon);
          if (promo) promo.uses = (promo.uses || 0) + 1;
          s.value.orders.unshift({
            ...fresh,
            id,
            delivery: draft.delivery,
            created_at: new Date().toISOString(),
            status: 'paid',
            packages: [],
            coupon: draft.coupon,
          });
        }
        persist();
        basket.value = [];
        location.hash = 'pedidos';
        return;
      }
      const uid = session.value?.user.id;
      const result = await api<{ orderId: string; url: string | null; status: string }>(
        'checkout',
        { ...draft, address, expectedTotal: q.total },
        id,
      );
      if (stopped || !uid || uid !== session.value?.user.id) throw Error('identity');
      sessionStorage.setItem('lg-pending-' + uid, result.orderId);
      if (result.url && new URL(result.url).origin === 'https://checkout.stripe.com') {
        location.assign(result.url);
        return;
      }
      await refresh();
      location.hash = 'pedidos';
    });

  function intentKey() {
    return 'lg-attempt-' + session.value?.user.id;
  }
  async function submit(draft: Draft, addr: Address | undefined, q: Quote) {
    if (busy.value) return;
    if (demo) return checkout(draft, addr, q, crypto.randomUUID());
    // Solo se retienen SKU y unidades, un resumen y la clave del intento. Nunca dirección ni token de pago.
    try {
      const uid = session.value?.user.id;
      if (!uid) return;
      const bytes = new TextEncoder().encode(JSON.stringify([uid, draft, addr, q.total]));
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join('.');
      if (stopped || session.value?.user.id !== uid) return;
      if (busy.value) return;
      const prior = JSON.parse(sessionStorage.getItem(intentKey()) || 'null');
      if (prior && prior.digest !== digest) {
        await refresh();
        if (stopped || session.value?.user.id !== uid || error.value) return;
        if (myOrders.value.some((o) => o.status === 'reserved')) {
          notify('Tienes un pago pendiente. Revísalo antes de cambiar el pedido.');
          location.hash = 'pedidos';
          return;
        }
      }
      const id = prior?.digest === digest ? prior.id : crypto.randomUUID();
      sessionStorage.setItem(intentKey(), JSON.stringify({ id, digest }));
      return checkout(draft, addr, q, id);
    } catch {
      notify('Comprueba tu sesión y el almacenamiento del navegador.');
    }
  }
  const resume = (orderId: string) =>
    guarded(async () => {
      if (!session.value || demo) return;
      const uid = session.value.user.id;
      const result = await api<{ url: string | null }>('resume', { orderId });
      if (stopped || session.value?.user.id !== uid) return;
      if (result.url && new URL(result.url).origin === 'https://checkout.stripe.com') {
        location.assign(result.url);
        return;
      }
      await refresh();
      notify('Estado actualizado. Comprueba el pedido.');
    });

  return reactive({
    resume,
    submit,
    demo,
    s,
    c,
    site,
    sales,
    basket,
    visibleLines,
    orders,
    signed,
    loading,
    error,
    busy,
    msg,
    start,
    refresh,
    login,
    google,
    resend,
    confirmationPending,
    logout,
    notify,
    reset,
    add,
    checkout,
    price,
    save,
  });
}
