<script setup lang="ts">
import {
  CalendarDays,
  ShoppingBag,
  Search,
  UserRound,
  Menu,
  MapPin,
  Camera,
  Gift,
  Swords,
  Layers,
  Settings,
  Store,
  Plus,
  Minus,
  Trash2,
  ScrollText,
  House,
  Ticket,
  Clock3,
  Users,
} from '@lucide/vue';
import { key, createShop } from './lib/shop';
import { dateText, madridNow, market, price } from './lib/model';
import { money, type Activity } from './lib/types';
const shop = createShop(useRuntimeConfig().public);
provide(key, shop);
const maps =
  'https://www.google.com/maps/search/?api=1&query=La+Guarida+TCG+Guadalajara+Spain&query_place_id=ChIJ2xy0c-urQw0RdycWwwW6Dr0';
const insta = 'https://www.instagram.com/laguarida.tcg/';
const address = 'C. de Rufino Blanco, 9 · Guadalajara';
const getPage = () => location.hash.slice(1).split('/')[0] || 'inicio';
const page = ref(getPage()),
  modal = ref(''),
  filter = ref(''),
  game = ref('Todo'),
  past = ref(false),
  letter = ref('');
const titles: Record<string, string> = {
  tienda: 'La tienda',
  cartas: 'Cartas sueltas',
  eventos: 'Calendario de eventos',
  sorteos: 'Sorteos',
  cuenta: 'Mi cuenta',
  pedidos: 'Mis pedidos',
  pago: 'Finalizar pedido',
  buscar: 'Buscar en La Guarida',
};
const icons: Record<string, typeof House> = {
  inicio: House,
  tienda: Store,
  cartas: Layers,
  eventos: Swords,
  sorteos: Gift,
};
const pages = computed(() => shop.site.pages.filter((p) => p.enabled));
const nav = computed(() => [
  { slug: 'inicio', title: 'Inicio' },
  ...pages.value.filter((p) => p.kind === 'fixed'),
]);
const more = computed(() => pages.value.filter((p) => p.kind !== 'fixed'));
const selected = computed(() => pages.value.find((p) => p.slug === page.value));
const enabled = (slug: string) => pages.value.some((p) => p.slug === slug);
const active = computed(
  () => selected.value || ['inicio', 'admin', 'cuenta', 'pago', 'pedidos', 'buscar'].includes(page.value),
);
const home = computed(() => page.value === 'inicio');
const closed = computed(() => shop.site.maintenance && !['admin', 'cuenta', 'pedidos'].includes(page.value));
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
const matches = (i: { title: string; description: string; game: string }) =>
  (game.value === 'Todo' || i.game === game.value) &&
  normalize(i.title + ' ' + i.description + ' ' + i.game).includes(normalize(filter.value.trim()));
const products = computed(() => shop.sales.filter((i) => i.kind === 'product' && matches(i)));
const singles = computed(() => shop.sales.filter((i) => i.kind === 'card' && matches(i)));
const activities = computed(() =>
  shop.site.activities.filter(matches).sort((a, b) => a.date.localeCompare(b.date)),
);
const events = computed(() =>
  activities.value.filter((a) => a.kind === 'event' && a.date <= madridNow() === past.value),
);
const draws = computed(() => activities.value.filter((a) => a.kind === 'draw'));
const units = computed(() => shop.visibleLines.reduce((n, i) => n + i.qty, 0));
const games = computed(() => [
  ...new Set(
    (page.value === 'eventos'
      ? shop.site.activities.filter((a) => a.kind === 'event')
      : shop.sales.filter((p) => p.kind === (page.value === 'cartas' ? 'card' : 'product'))
    ).map((i) => i.game),
  ),
]);
const focused = computed(() => shop.sales.find((i) => modal.value === 'item:' + i.id));
const activity = computed(() => shop.site.activities.find((a) => modal.value === 'activity:' + a.id));
function close() {
  modal.value = '';
}
function change() {
  page.value = getPage();
  game.value = 'Todo';
  filter.value = '';
  past.value = false;
  letter.value = '';
  close();
  window.scrollTo(0, 0);
  if (['pedidos', 'admin'].includes(page.value)) void shop.refresh();
}
onMounted(() => {
  window.addEventListener('hashchange', change);
  void shop.start();
});
onBeforeUnmount(() => window.removeEventListener('hashchange', change));
async function send() {
  if (await shop.save('letter', { body: letter.value })) letter.value = '';
}
async function participate(a: Activity) {
  if (await shop.save(shop.c.joined.includes(a.id) ? 'leave' : 'enter', { id: a.id })) close();
}
</script>
<template>
  <div class="preview-strip">
    <span>{{ shop.demo ? 'Demo · Sin compras reales' : 'Entorno de pruebas · Sin cargos reales' }}</span>
    <a v-if="shop.c.admin" :href="page === 'admin' ? '#inicio' : '#admin'">{{
      page === 'admin' ? 'Volver a la tienda' : 'Probar el panel'
    }}</a>
  </div>
  <header class="top">
    <div class="wrap bar">
      <a href="#inicio" class="brand" aria-label="La Guarida TCG, inicio"
        ><img src="/favicon.svg" alt="La Guarida" /><span>La Guarida<b>TCG</b></span></a
      >
      <nav class="nav">
        <a
          v-for="p in nav"
          :key="p.slug"
          :href="'#' + p.slug"
          :aria-current="page === p.slug ? 'page' : undefined"
          ><component :is="icons[p.slug]" :size="20" />{{ p.title }}</a
        ><button v-if="more.length" aria-label="Más páginas" @click="modal = 'menu'"><Menu /></button>
      </nav>
      <div class="tools">
        <a aria-label="Buscar" href="#buscar" class="searchIcon"><Search /></a>
        <button :aria-label="'Cesta, ' + units + ' artículos'" class="bag" @click="modal = 'cesta'">
          <ShoppingBag /><b v-if="units">{{ units }}</b>
        </button>
        <a href="#cuenta" class="account-link" aria-label="Mi cuenta"
          ><UserRound /><span>{{ shop.c.me ? 'Mi carné' : 'Mi cuenta' }}</span></a
        >
        <button aria-label="Abrir menú" class="menu-icon" @click="modal = 'menu'"><Menu /></button>
      </div>
    </div>
  </header>
  <div v-if="shop.loading" class="empty" role="status">Abriendo La Guarida…</div>
  <div v-else-if="shop.error" class="failed">
    No se ha podido abrir la tienda. <button @click="shop.refresh">Reintentar</button>
  </div>
  <template v-else>
    <ValleyHero v-if="home && !closed" :shop="enabled('tienda')" :events="enabled('eventos')" />
    <main :class="{ dark: page === 'admin' && shop.c.admin }" :key="page">
      <div class="wrap content" :class="home && !closed ? 'start' : 'other'">
        <div v-if="closed || !active" class="parchment stack">
          <ScrollText />
          <h1>{{ closed ? 'La Guarida está en mantenimiento' : 'Esta página no está disponible' }}</h1>
          <p v-if="closed">Estamos preparando la tienda. Tus pedidos siguen disponibles.</p>
          <a class="textlink" :href="closed ? '#pedidos' : '#inicio'">{{
            closed ? 'Mis pedidos' : 'Volver a la tienda'
          }}</a>
        </div>
        <LazyAdminDesk v-else-if="page === 'admin' && shop.c.admin" />
        <template v-else>
          <div v-if="!home" class="page-title">
            <span class="kicker">La Guarida TCG</span>
            <h1>{{ titles[page] || selected?.title || 'Administración' }}</h1>
          </div>
          <ClubAccount
            v-if="page === 'cuenta' || (!shop.signed && ['admin', 'pago', 'pedidos'].includes(page))"
          />
          <p v-else-if="page === 'admin'">Acceso reservado al personal.</p>
          <CheckoutPanel v-else-if="page === 'pago'" />
          <div v-else-if="page === 'pedidos'" class="scrolls stack">
            <div class="actions">
              <button class="btn outline" @click="shop.refresh">Actualizar pedidos</button
              ><a class="textlink" href="#cuenta">Mi cuenta</a>
            </div>
            <p v-if="!shop.orders.length" class="panel">Todavía no tienes pedidos.</p>
            <template v-for="(o, index) of shop.orders" :key="o.id">
              <OrderScroll :order="o" :initially-open="index === 0" />
              <button
                v-if="o.status === 'reserved' && !shop.demo"
                class="btn red"
                :disabled="shop.busy"
                @click="shop.resume(o.id)"
              >
                Reanudar o comprobar el pago
              </button>
            </template>
          </div>
          <div v-if="['tienda', 'cartas', 'eventos', 'buscar'].includes(page)" class="filters">
            <div class="find">
              <Search :size="20" /><input
                v-model="filter"
                type="search"
                aria-label="Buscar"
                placeholder="Busca productos, cartas y eventos…"
              />
            </div>
            <div class="pills" v-if="page !== 'buscar'">
              <button v-for="g in ['Todo', ...games]" :key="g" :aria-pressed="game === g" @click="game = g">
                {{ g === 'Todo' ? 'Todos' : g }}
              </button>
            </div>
          </div>
          <div v-if="page === 'eventos'" class="subtabs">
            <button
              v-for="(n, j) in ['Próximos', 'Anteriores']"
              :key="n"
              :aria-pressed="past === !!j"
              @click="past = !!j"
            >
              {{ n }}
            </button>
          </div>
          <section
            v-if="enabled('eventos') && (home || page === 'eventos' || page === 'buscar')"
            class="ev-home"
          >
            <div v-if="page !== 'eventos'" class="sec-title">
              <Swords class="head-icon" :stroke-width="1.7" />
              <h2>Próximos eventos</h2>
              <i /><a href="#eventos">Ver todos</a>
            </div>
            <div class="event-grid">
              <button
                v-for="i in events.slice(0, home ? 3 : undefined)"
                :key="i.id"
                class="event-card"
                @click="modal = 'activity:' + i.id"
              >
                <div class="scene">
                  <img :src="i.image" alt="" /><span class="pennant"
                    ><strong>{{ i.date.slice(8, 10) }}</strong
                    >{{ new Date(i.date).toLocaleString('es', { month: 'short' }).slice(0, 3) }}</span
                  ><span class="game">{{
                    i.game === 'Magic'
                      ? 'Magic: The Gathering'
                      : i.game === 'Pokémon'
                        ? 'Pokémon TCG'
                        : i.game
                  }}</span>
                </div>
                <div class="event-info">
                  <h3>{{ i.title }}</h3>
                  <div class="meta">
                    <span><Clock3 />{{ i.date.slice(11, 16) }} h</span
                    ><span
                      ><Users />{{
                        past
                          ? 'Finalizado'
                          : shop.c.joined.includes(i.id)
                            ? 'Inscrito'
                            : Math.max(0, i.stock - (shop.c.counts[i.id] || 0)) + ' plazas'
                      }}</span
                    ><strong v-if="i.price">{{ price(i.price).replace(',00', '') }}</strong>
                  </div>
                  <small v-if="shop.demo && i.id === 'pokemon'">Evento de ejemplo</small>
                </div>
              </button>
            </div>
            <p v-if="!events.length" class="empty">No hay eventos que mostrar.</p>
          </section>
          <section v-if="enabled('tienda') && (home || page === 'tienda' || page === 'buscar')">
            <div v-if="page !== 'tienda'" class="sec-title">
              <Store class="head-icon" :stroke-width="1.7" />
              <h2>En la tienda</h2>
              <i /><a href="#tienda">Ver tienda</a>
            </div>
            <div class="goods">
              <article class="product" v-for="i in products.slice(0, home ? 4 : undefined)" :key="i.id">
                <button class="product-show" @click="modal = 'item:' + i.id">
                  <div class="photo"><img loading="lazy" :src="i.image" alt="" /></div>
                  <div class="product-info">
                    <small>{{ i.game }}</small>
                    <h3>{{ i.title }}</h3>
                  </div>
                </button>
                <div class="product-buy">
                  <b>{{ money(i.cents) }}</b
                  ><button
                    class="square"
                    :aria-label="'Añadir ' + i.title"
                    :disabled="!i.stock"
                    @click="shop.add(i.id)"
                  >
                    <Plus v-if="i.stock" :size="19" /><template v-else>Agotado</template>
                  </button>
                </div>
              </article>
            </div>
            <p v-if="!products.length" class="empty">No hay productos que mostrar.</p>
            <small class="discrete">Catálogo de muestra. Consulta la disponibilidad en tienda.</small>
          </section>
          <template v-if="enabled('cartas') && (page === 'cartas' || page === 'buscar')">
            <aside class="market">
              <p><b>LaGuarida en Cardmarket</b><br />Consulta también las ofertas del vendedor por juego.</p>
              <div class="market-links">
                <a
                  v-for="g in ['Magic', 'Pokémon', 'One Piece', 'Riftbound']"
                  :key="g"
                  :href="market(g)"
                  target="_blank"
                  rel="noreferrer"
                  >{{ g }}</a
                >
              </div>
            </aside>
            <div class="singles">
              <article class="single" v-for="i in singles" :key="i.id">
                <img loading="lazy" :src="i.image" :alt="i.title" />
                <div>
                  <small>{{ i.game }}</small>
                  <h3>{{ i.title }}</h3>
                  <span>{{ i.description }}</span
                  ><b>{{ money(i.cents) }}</b>
                  <a v-if="i.url" :href="i.url" target="_blank" rel="noreferrer"
                    ><strong>Ver en Cardmarket</strong></a
                  >
                  <button
                    class="card-add"
                    :disabled="!i.stock"
                    @click="shop.add(i.id)"
                    :aria-label="'Añadir ' + i.title"
                  >
                    {{ i.stock ? '＋ Añadir a la cesta' : 'Agotada' }}
                  </button>
                </div>
              </article>
            </div>
            <p class="empty" v-if="!singles.length">No hay cartas que mostrar.</p></template
          >
          <div v-if="enabled('sorteos') && (home || page === 'sorteos') && draws.length" class="stack">
            <article class="chest" v-for="i in draws.slice(0, home ? 1 : undefined)" :key="i.id">
              <img loading="lazy" :src="i.image" alt="" />
              <div>
                <span class="kicker"><Gift :size="18" /> Sorteo de ejemplo</span>
                <h2>{{ i.title }}</h2>
                <p>{{ i.winner ? 'Ganador · ' + i.winner : dateText(i.date) }}</p>
                <button class="btn red" @click="modal = 'activity:' + i.id"><Ticket />Ver sorteo</button>
              </div>
            </article>
          </div>
          <p v-else-if="page === 'sorteos'" class="empty">No hay sorteos activos.</p>
          <section v-if="home" class="store">
            <img
              loading="lazy"
              src="/art/local.webp"
              alt="Mostrador y estanterías de La Guarida en Guadalajara"
            />
            <div>
              <span class="kicker">Guadalajara</span>
              <h2>Visita La Guarida</h2>
              <p>{{ address }}</p>
              <p>De martes a domingo<br />11:00 – 14:00 y 17:00 – 21:30</p>
              <p><a href="tel:+34611246258">611 24 62 58</a></p>
              <div class="actions">
                <a class="btn red" :href="maps" target="_blank" rel="noreferrer"><MapPin />Cómo llegar</a
                ><a class="btn outline" :href="insta" target="_blank" rel="noreferrer"><Camera />Instagram</a>
              </div>
            </div>
          </section>
          <section v-if="selected && selected.kind !== 'fixed'" class="parchment stack">
            <p class="letter">{{ selected.body }}</p>
            <div v-if="selected.kind === 'gallery'" class="gallery">
              <figure v-for="(photo, n) in selected.photos" :key="n">
                <img :src="photo.src" :alt="photo.alt" />
                <figcaption>{{ photo.alt }}</figcaption>
              </figure>
            </div>
            <template v-if="selected.kind === 'inbox'"
              ><form v-if="shop.signed" class="stack" @submit.prevent="send">
                <label
                  >Tu sugerencia privada<textarea
                    v-model.trim="letter"
                    class="field"
                    rows="6"
                    minlength="4"
                    maxlength="1200"
                    required
                    placeholder="Escribe aquí tu propuesta para La Guarida…"
                  /></label
                ><button class="btn red" :disabled="shop.busy">Enviar pergamino</button>
              </form>
              <a v-else class="btn red" href="#cuenta">Entra para escribir</a></template
            >
          </section>
        </template>
      </div>
    </main></template
  >
  <footer>
    <div class="wrap">
      <a class="foot-brand" href="#inicio"><img src="/favicon.svg" alt="" />La Guarida TCG</a
      ><a :href="maps" target="_blank" rel="noreferrer"><MapPin />{{ address }}</a
      ><a target="_blank" rel="noreferrer" :href="insta"><Camera />@laguarida.tcg</a
      ><a v-if="shop.c.admin" href="#admin"><Settings :size="19" />Administración</a>
    </div>
    <div class="wrap credits">
      <span>Demostración · Sin pagos ni reservas reales</span
      ><a v-for="p in more" :key="p.slug" :href="'#' + p.slug">{{ p.title }}</a
      ><a href="https://www.instagram.com/dulze_salado/" target="_blank" rel="noreferrer"
        >Logo de @dulze_salado</a
      >
    </div>
  </footer>
  <ShopDialog v-if="modal" :label="focused?.title || activity?.title || modal" @close="close">
    <nav v-if="modal === 'menu'" class="mobile-nav">
      <h2>La Guarida</h2>
      <a
        v-for="p in [...nav, ...more]"
        :key="p.slug"
        :href="'#' + p.slug"
        :aria-current="page === p.slug ? 'page' : undefined"
        @click="close"
        ><component :is="icons[p.slug] || ScrollText" :size="20" />{{ p.title }}</a
      >
      <a href="#buscar" @click="close"><Search />Buscar</a
      ><a href="#cuenta" @click="close"><UserRound />Mi cuenta</a
      ><a href="#pedidos" @click="close"><ScrollText />Mis pedidos</a
      ><a v-if="shop.c.admin" href="#admin" @click="close"><Settings />Administración</a>
    </nav>
    <div class="pad stack" v-else-if="modal === 'cesta'">
      <h2>Tu cesta</h2>
      <p v-if="!units">Tu cesta está vacía.</p>
      <div v-for="i in shop.visibleLines" :key="i.id" class="basket-line">
        <img :src="i.image" alt="" />
        <div>
          <b>{{ i.title }}</b>
          <div class="qty">
            <button aria-label="Quitar unidad" @click="shop.add(i.id, -1)"><Minus /></button>{{ i.qty
            }}<button aria-label="Sumar unidad" @click="shop.add(i.id)"><Plus /></button
            ><button aria-label="Eliminar artículo" @click="shop.add(i.id, -i.qty)"><Trash2 /></button>
          </div>
        </div>
        <b>{{ money(i.cents * i.qty) }}</b>
      </div>
      <div v-if="units" class="line">
        <b>Subtotal</b><b>{{ money(shop.visibleLines.reduce((n, i) => n + i.cents * i.qty, 0)) }}</b>
      </div>
      <a class="btn red full" :href="units ? '#pago' : '#tienda'" @click="close">{{
        units ? 'Finalizar pedido' : 'Explorar tienda'
      }}</a>
    </div>
    <div v-else-if="focused" class="pad stack">
      <h2>{{ focused.title }}</h2>
      <img class="detail-photo" :src="focused.image" alt="" />
      <p>{{ focused.description }}</p>
      <button
        class="btn red"
        :disabled="!focused.stock"
        @click="
          shop.add(focused.id);
          close();
        "
      >
        Añadir · {{ money(focused.cents) }}
      </button>
    </div>
    <div v-else-if="activity" class="pad stack">
      <h2>{{ activity.title }}</h2>
      <p>{{ dateText(activity.date) }}</p>
      <p>{{ activity.description }}</p>
      <p v-if="activity.winner">Ganador · {{ activity.winner }}</p>
      <p v-if="activity.code">Companion · {{ activity.code }}</p>
      <template v-if="!activity.winner && activity.date > madridNow()"
        ><button v-if="shop.c.me" class="btn red" :disabled="shop.busy" @click="participate(activity)">
          {{ shop.c.joined.includes(activity.id) ? 'Anular inscripción' : 'Apuntarme' }}</button
        ><a v-else class="btn red" href="#cuenta" @click="close">Crear mi carné</a></template
      >
    </div>
  </ShopDialog>
  <div v-if="!modal && shop.msg" class="toast" role="status">{{ shop.msg }}</div>
</template>
