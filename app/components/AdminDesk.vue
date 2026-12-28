<script setup lang="ts">
import {
  Package,
  Layers,
  Truck,
  Ticket,
  CalendarDays,
  Gift,
  Users,
  Camera,
  ScrollText,
  Mail,
  Settings,
  ShoppingBag,
  Pencil,
  Plus,
} from '@lucide/vue';
import { seed } from '../lib/seed';
import { dateText, price as priceText } from '../lib/model';
import { useShop } from '../lib/shop';
import { money, type Stock, type Coupon } from '../lib/types';
const shop = useShop();
const tabs = [
  ['Productos', Package],
  ['Cartas', Layers],
  ['Pedidos', ShoppingBag],
  ['Envíos', Truck],
  ['Cupones', Ticket],
  ['Páginas', ScrollText],
  ['Eventos', CalendarDays],
  ['Sorteos', Gift],
  ['Socios', Users],
  ['Buzón', Mail],
  ['Instagram', Camera],
  ['Ajustes', Settings],
] as const;
const tab = ref<string>('Productos'),
  query = ref(''),
  entry = ref<Stock>(),
  coupon = ref<Coupon>(),
  expiry = ref(''),
  points = reactive<Record<string, number>>({});
const settings = ref({ ...shop.s.settings });
const filtered = computed(() =>
  shop.s.products.filter(
    (p) =>
      p.card === (tab.value === 'Cartas') &&
      (p.name + ' ' + p.sku).toLowerCase().includes(query.value.toLowerCase()),
  ),
);
const posts = computed(() => [
  ...shop.site.activities.map((a) => ({
    title: a.title,
    subtitle: [dateText(a.date), a.price ? priceText(a.price) : null, a.description]
      .filter(Boolean)
      .join(' · '),
    image: a.image,
  })),
  ...shop.sales.map((p) => ({ title: p.title, subtitle: money(p.cents), image: p.image })),
]);
function select(name: string) {
  tab.value = name;
  entry.value = undefined;
  coupon.value = undefined;
  query.value = '';
  settings.value = { ...shop.s.settings };
}
const images = Array.from(new Map(seed.map((i) => [i.image, i.title])).entries());
function edit(p?: Stock) {
  const card = tab.value === 'Cartas';
  entry.value = p
    ? { ...p }
    : { sku: '', name: '', price: 100, stock: 1, shipping: card ? 150 : 495, active: true, card, version: 0 };
  const refItem = seed.find((i) => i.id === p?.sku);
  const item = entry.value!;
  item.game ||= refItem?.game || 'Magic';
  item.description ??= refItem?.description || '';
  item.art ||= refItem?.image || '/art/magic.webp';
  item.market_url ??= refItem?.url || '';
}
async function productSave() {
  if (!entry.value) return;
  const { sku, name, price, stock, shipping, card, active, version, game, description, art, market_url } =
    entry.value;
  if (
    await shop.save('product', {
      sku,
      name,
      price,
      stock,
      shipping,
      card,
      active,
      version,
      game,
      description,
      art,
      market_url,
    })
  )
    entry.value = undefined;
}
function editCoupon(c?: Coupon) {
  coupon.value = c
    ? { ...c }
    : { code: '', limit: 10, percent: 10, active: true, expires_at: null, version: 0 };
  const date = c?.expires_at ? new Date(c.expires_at) : null;
  expiry.value = date
    ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    : '';
}
async function couponSave() {
  const { code, limit, percent, active, version } = coupon.value!;
  if (
    await shop.save('coupon', {
      code: code.toUpperCase(),
      limit,
      percent,
      active,
      version,
      expires_at: expiry.value ? new Date(expiry.value).toISOString() : null,
    })
  )
    coupon.value = undefined;
}
async function shipping() {
  const { threshold, certified_fee, version } = settings.value;
  if (await shop.save('settings', { threshold, certified_fee, version }))
    settings.value = { ...shop.s.settings };
}
function toggle() {
  return shop.save('save', { ...shop.site, maintenance: !shop.site.maintenance });
}
function reset() {
  if (confirm('¿Borrar todos los datos de prueba de esta pestaña?')) shop.reset();
}
</script>
<template>
  <div class="adm-main">
    <div v-if="shop.demo" class="demo-note">
      <span>Datos de prueba para esta pestaña. No uses información personal.</span
      ><button class="reset-link" @click="reset">Reiniciar demo</button>
    </div>
    <h1 class="adm-title">Administración</h1>
    <nav class="adm-tabs commerce-tabs" aria-label="Administración">
      <button
        v-for="[name, icon] in tabs"
        :key="name"
        :aria-current="tab === name ? 'page' : undefined"
        @click="select(name)"
      >
        <component :is="icon" :size="19" />{{ name }}
      </button>
    </nav>
    <div class="adm-panel" :key="tab">
      <template v-if="tab === 'Productos' || tab === 'Cartas'">
        <div class="adm-tools">
          <h2>{{ tab }}</h2>
          <label class="adm-search"
            ><input type="search" v-model="query" placeholder="Buscar por nombre o SKU" /></label
          ><button class="adm-btn adm-primary" @click="edit()">
            <Plus />{{ tab === 'Cartas' ? 'Nueva carta' : 'Nuevo producto' }}
          </button>
        </div>
        <form v-if="entry" @submit.prevent="productSave" class="desk-box form-grid">
          <label
            >Referencia (SKU)<input
              v-model.trim="entry.sku"
              pattern="[A-Za-z0-9][A-Za-z0-9._\-]{0,63}"
              :disabled="entry.version > 0"
              required
          /></label>
          <label>Nombre<input v-model.trim="entry.name" maxlength="160" required /></label>
          <label>Juego o categoría<input v-model.trim="entry.game" required maxlength="60" /></label>
          <label
            >Imagen<select v-model="entry.art">
              <option v-for="[src, title] in images" :key="src" :value="src">{{ title }}</option>
            </select></label
          >
          <label v-if="entry.card" class="wide"
            >Enlace de Cardmarket en español<input
              v-model.trim="entry.market_url"
              type="url"
              pattern="https://www[.]cardmarket[.]com/es/.*"
              maxlength="800"
              placeholder="https://www.cardmarket.com/es/…"
          /></label>
          <label class="wide"
            >Descripción o edición<textarea v-model="entry.description" maxlength="1500" />
          </label>
          <label
            >Precio en euros<input
              type="number"
              step=".01"
              min=".01"
              required
              :value="entry.price / 100"
              @input="entry.price = Math.round(($event.target as HTMLInputElement).valueAsNumber * 100)"
          /></label>
          <label
            >Portes en euros<input
              type="number"
              step=".01"
              min="0"
              max="1000"
              required
              :value="entry.shipping / 100"
              @input="entry.shipping = Math.round(($event.target as HTMLInputElement).valueAsNumber * 100)"
          /></label>
          <label
            >Existencias totales<input
              type="number"
              v-model.number="entry.stock"
              :min="entry.reserved || 0"
              required
          /></label>
          <label class="tick"><input type="checkbox" v-model="entry.active" /> En venta</label>
          <div class="actions wide">
            <button class="adm-btn adm-primary" :disabled="shop.busy">Guardar producto</button
            ><button type="button" class="adm-btn" @click="entry = undefined">Cancelar</button>
          </div>
        </form>
        <div v-for="p in filtered" :key="p.sku" class="desk-row">
          <div>
            <b>{{ p.name }} {{ p.active ? '' : '· Oculto' }}</b
            ><small
              >{{ p.sku }} · {{ money(p.price) }} · Portes {{ money(p.shipping) }} ·
              {{ p.stock - (p.reserved || 0) }} disponibles · {{ p.reserved || 0 }} reservadas</small
            >
          </div>
          <button class="adm-btn" :aria-label="'Editar ' + p.name" @click="edit(p)">
            <Pencil :size="16" /> Editar
          </button>
        </div>
      </template>
      <ParcelDesk v-else-if="tab === 'Pedidos'" />
      <form class="desk-box stack" v-else-if="tab === 'Envíos'" @submit.prevent="shipping">
        <h2>Tarifas de envío</h2>
        <p>
          La recogida es gratuita. En cada pedido se cobra una vez el porte más alto de sus artículos. Edita
          esas tarifas en Productos y Cartas.
        </p>
        <label
          >Certificado a partir de este número de cartas<input
            type="number"
            v-model.number="settings.threshold"
            min="1"
            max="5000"
            required
        /></label>
        <label
          >Tarifa mínima con certificado en euros<input
            type="number"
            :value="settings.certified_fee / 100"
            @input="
              settings.certified_fee = Math.round(($event.target as HTMLInputElement).valueAsNumber * 100)
            "
            step=".01"
            min="0"
            max="1000"
            required
        /></label>
        <button class="adm-btn adm-primary" :disabled="shop.busy">Guardar tarifas</button>
      </form>
      <template v-else-if="tab === 'Cupones'">
        <div class="adm-tools">
          <h2>Códigos de descuento</h2>
          <button class="adm-btn adm-primary" @click="editCoupon()">Nuevo código</button>
        </div>
        <form class="desk-box form-grid" v-if="coupon" @submit.prevent="couponSave">
          <label
            >Código<input
              v-model.trim="coupon.code"
              :disabled="!!coupon.version"
              pattern="[a-zA-Z0-9_\-]{2,40}"
              required
          /></label>
          <label
            >Descuento en %<input type="number" min="1" max="99" v-model.number="coupon.percent" required
          /></label>
          <label
            >Máximo de usos<input
              type="number"
              :min="Math.max(1, (coupon.uses || 0) + (coupon.reserved || 0))"
              v-model.number="coupon.limit"
              required
          /></label>
          <label>Caducidad en hora local (opcional)<input type="datetime-local" v-model="expiry" /></label>
          <label class="tick"><input type="checkbox" v-model="coupon.active" /> Habilitado</label>
          <div class="actions wide">
            <button class="adm-btn adm-primary" :disabled="shop.busy">Guardar código</button
            ><button type="button" class="adm-btn" @click="coupon = undefined">Cancelar</button>
          </div>
        </form>
        <div v-for="c in shop.s.coupons" :key="c.code" class="desk-row">
          <div>
            <b>{{ c.code }} · {{ c.percent }} %</b
            ><small
              >{{ c.active ? 'Activo' : 'Desactivado' }} · {{ c.uses || 0 }} de {{ c.limit }} usados ·
              {{ c.reserved || 0 }} pendientes</small
            >
          </div>
          <button class="adm-btn" @click="editCoupon(c)">Editar</button>
        </div></template
      >
      <ContentDesk v-else-if="['Páginas', 'Eventos', 'Sorteos'].includes(tab)" :section="tab" />
      <template v-else-if="tab === 'Socios'"
        ><h2>Socios</h2>
        <p>Añade o resta puntos al saldo. Usa cantidades negativas para canjes.</p>
        <form
          class="desk-row"
          v-for="m in shop.c.members"
          :key="m.id"
          @submit.prevent="
            shop.save('points', { id: m.id, amount: points[m.id], version: m.version }).then((ok) => {
              if (ok) points[m.id] = 0;
            })
          "
        >
          <div>
            <b>{{ m.name }}</b
            ><small>{{ m.id.slice(0, 8) }} · {{ m.points }} puntos</small>
          </div>
          <label
            >Variación<input
              type="number"
              required
              v-model.number="points[m.id]"
              :min="-Math.min(m.points, 10000)"
              max="10000" /></label
          ><button class="adm-btn" :disabled="shop.busy || !points[m.id]">Aplicar</button>
        </form></template
      >
      <template v-else-if="tab === 'Buzón'"
        ><h2>Pergaminos recibidos</h2>
        <p v-if="!shop.c.inbox.length">Activa el buzón desde Páginas para recibir sugerencias.</p>
        <article class="parchment" v-for="l in shop.c.inbox" :key="l.id">
          <small>{{ new Date(l.created_at).toLocaleString('es-ES') }}</small>
          <p class="letter">{{ l.body }}</p>
          <button class="textlink" @click="shop.save('remove-letter', { id: l.id })" :disabled="shop.busy">
            Eliminar mensaje
          </button>
        </article></template
      >
      <LazyPosterStudio v-else-if="tab === 'Instagram'" :items="posts" @notify="shop.notify" />
      <div v-else class="desk-box stack">
        <h2>Mantenimiento</h2>
        <p>
          {{
            shop.site.maintenance ? 'La tienda está cerrada para nuevas compras.' : 'La tienda está abierta.'
          }}
          El panel y los pedidos existentes siguen disponibles.
        </p>
        <button class="adm-btn adm-primary" :disabled="shop.busy" @click="toggle">
          {{ shop.site.maintenance ? 'Reabrir la tienda' : 'Activar mantenimiento' }}
        </button>
      </div>
    </div>
  </div>
</template>
