<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { ChevronDown, ExternalLink, PackagePlus, Printer, RefreshCw, Search, X } from "@lucide/vue";
import { useShop } from "../lib/shop";
import { money, type Order, type Parcel } from "../lib/types";

type Draft = {
  orderId: string;
  id?: string;
  version: number;
  carrier: string;
  tracking: string;
  lines: { sku: string; name: string; qty: number; limit: number }[];
};
const shop = useShop();
// Conserva el UUID del intento mientras no se confirme el alta o aparezca
// el paquete al volver a leer. Un reintento tras un corte no crea otro bulto.
const attempts = new Map<string, string>();
function newParcelId(order: Order): string {
  const prior = attempts.get(order.id);
  if (prior && !order.packages.some((p) => p.id === prior)) return prior;
  const id = crypto.randomUUID();
  attempts.set(order.id, id);
  return id;
}

const query = ref("");
const mode = ref("all");
const editor = ref<HTMLDialogElement>();
const draft = ref<Draft>();
const warning = ref("");
const refreshing = ref(false);
const locked = computed(() => shop.busy || refreshing.value);
const selected = computed(() => shop.s.orders.find((o) => o.id === draft.value?.orderId));
watch(selected, (order) => {
  if (!order) editor.value?.close();
});
const date = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Madrid",
});
const payments: Record<string, string> = {
  reserved: "Pago pendiente",
  expired: "Caducado",
  review: "En revisión",
  paid: "Pagado",
};
const states: Record<string, string> = {
  preparing: "En preparación",
  ready: "Listo en tienda",
  sent: "Enviado",
  delivered: "Entregado",
  collected: "Recogido",
};
const isFinal = (pkg: Parcel) => pkg.state === "collected" || pkg.state === "delivered";
const kind = (o: Order) =>
  o.delivery === "pickup" ? "Recogida" : o.certified ? "Envío certificado" : "Envío";
const title = (o: Order, sku: string) => o.items.find((i) => i.sku === sku)?.name ?? sku;
const totalQty = (lines: { qty: number }[]) => lines.reduce((n, l) => n + l.qty, 0);
const left = (o: Order) => totalQty(o.items) - o.packages.reduce((n, p) => n + totalQty(p.items), 0);

const results = computed(() => {
  const keyword = query.value.toLowerCase().trim().replace(/^#/, "");
  return shop.s.orders.filter((o) => {
    if (mode.value === "pending" && (o.status !== "paid" || (!left(o) && o.packages.every(isFinal))))
      return false;
    if (mode.value === "pickup" && o.delivery !== "pickup") return false;
    if (mode.value === "ship" && o.delivery !== "ship") return false;
    if (mode.value === "review" && o.status !== "review") return false;
    return (
      !keyword ||
      [o.id, o.address?.name, ...o.packages.flatMap((pkg) => [pkg.id, pkg.tracking])].some((value) =>
        value?.toLowerCase().includes(keyword),
      )
    );
  });
});

async function refresh() {
  if (locked.value) return;
  refreshing.value = true;
  try {
    await shop.refresh();
  } finally {
    refreshing.value = false;
  }
}

async function edit(order: Order, pkg?: Parcel) {
  if (locked.value || order.status !== "paid" || (pkg && pkg.state !== "preparing")) return;
  const lines = order.items
    .map((item) => {
      const allocated = order.packages
        .filter((p) => p.id !== pkg?.id)
        .reduce((n, p) => n + (p.items.find((l) => l.sku === item.sku)?.qty ?? 0), 0);
      const limit = item.qty - allocated;
      const qty = pkg ? (pkg.items.find((l) => l.sku === item.sku)?.qty ?? 0) : limit;
      return { sku: item.sku, name: item.name, qty, limit };
    })
    .filter((l) => l.limit > 0);
  if (!lines.length) return;
  // La versión se captura al abrir, nunca se sustituye por una nueva durante la edición.
  draft.value = {
    orderId: order.id,
    id: pkg?.id,
    version: pkg?.version ?? 0,
    lines,
    carrier: pkg?.carrier ?? (order.delivery === "ship" ? "Correos" : ""),
    tracking: pkg?.tracking ?? "",
  };
  warning.value = "";
  await nextTick();
  editor.value?.showModal();
}
async function submit(advance: boolean) {
  const d = draft.value;
  const order = selected.value;
  if (!d || !order || locked.value) return;
  warning.value = "";
  if (
    shop.error ||
    order.status !== "paid" ||
    (d.id &&
      !order.packages.some((p) => p.id === d.id && p.version === d.version && p.state === "preparing"))
  ) {
    warning.value = "El pedido ha cambiado. Cierra y vuelve a abrir el paquete.";
    return;
  }
  if (d.lines.some((l) => !Number.isInteger(l.qty) || l.qty < 0 || l.qty > l.limit)) {
    warning.value = "Revisa las cantidades y las unidades disponibles.";
    return;
  }
  const items = d.lines.filter((l) => l.qty > 0).map(({ sku, qty }) => ({ sku, qty }));
  if (!items.length) {
    warning.value = "Elige al menos una unidad.";
    return;
  }
  const ship = order.delivery === "ship";
  const carrier = ship ? d.carrier.trim() : "";
  const tracking = ship ? d.tracking.trim() : "";
  if (/[<>\p{Cc}]/u.test(carrier + tracking) || (tracking && !carrier)) {
    warning.value = "Revisa el transportista y el número de seguimiento.";
    return;
  }
  if (advance && ship && (!carrier || !tracking)) {
    warning.value = "Indica el transportista y el número de seguimiento antes de enviar.";
    return;
  }
  if (
    advance &&
    (!d.id ||
      !confirm(
        ship
          ? "¿Ya se ha entregado el paquete al transportista? Al confirmar, el cliente verá el seguimiento y se cerrará la edición."
          : "¿Está listo para recoger? Al confirmar, el cliente verá el aviso y se cerrará la edición.",
      ))
  )
    return;
  const ok = await shop.save("package", {
    id: d.id ?? newParcelId(order),
    order_id: order.id,
    version: d.version,
    items,
    carrier: carrier || null,
    tracking: tracking || null,
    state: advance ? (ship ? "sent" : "ready") : "preparing",
  });
  if (ok) {
    if (!d.id && !shop.error) attempts.delete(order.id);
    editor.value?.close();
  } else
    warning.value =
      "No se pudo confirmar. Actualiza los pedidos y comprueba los paquetes antes de repetir la operación.";
}
async function finish(order: Order, pkg: Parcel) {
  if (locked.value || shop.error || order.status !== "paid") return;
  const pickup = order.delivery === "pickup";
  if (pkg.state !== (pickup ? "ready" : "sent")) return;
  const message = pickup
    ? "¿Has comprobado el pedido y lo has entregado en mano?"
    : "¿Tienes confirmación de entrega del transportista?";
  if (!confirm(message + " Esta acción cierra el paquete.")) return;
  await shop.save("package", {
    id: pkg.id,
    order_id: order.id,
    version: pkg.version,
    items: pkg.items.map(({ sku, qty }) => ({ sku, qty })),
    carrier: pkg.carrier || null,
    tracking: pkg.tracking || null,
    state: pickup ? "collected" : "delivered",
  });
}

// Se imprime un único albarán en un documento aislado. No se copia el panel ni
// se envían datos de clientes a un generador de PDF o a un servicio externo.
let frame: HTMLIFrameElement | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
function removeSlip() {
  clearTimeout(timer);
  frame?.remove();
  frame = undefined;
}
onBeforeUnmount(removeSlip);
function printSlip(o: Order, pkg: Parcel, index: number) {
  if (o.status !== "paid") return;
  removeSlip();
  frame = document.createElement("iframe");
  frame.title = "Albarán interno de preparación";
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText =
    "position:fixed;left:-200vw;top:0;width:650px;height:900px;border:0;pointer-events:none";
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win?.print) throw new Error();
    doc.title = "La Guarida · Albarán de preparación";
    doc.body.style.cssText = "font:14px/1.5 system-ui,sans-serif;color:#111;overflow-wrap:anywhere";
    const add = (tag: "h1" | "h2" | "p" | "div", text: string) => {
      const field = doc.createElement(tag);
      field.textContent = text;
      doc.body.appendChild(field);
    };
    add("h1", "La Guarida TCG · Albarán interno");
    add(
      "p",
      (shop.demo ? "DEMOSTRACIÓN · " : "") + "Sin valor de franqueo. No sustituye a la etiqueta oficial.",
    );
    add("div", "Pedido " + o.id);
    add("div", "Paquete " + (index + 1) + " · " + pkg.id + " · v" + pkg.version);
    add("p", kind(o) + " · " + states[pkg.state]);
    if (o.delivery === "ship" && o.address && !shop.demo) {
      const a = o.address;
      add("h2", "Destino");
      add("div", a.name);
      add("div", [a.line1, a.line2].filter(Boolean).join(" · "));
      add("div", a.postalCode + " " + a.city + " · " + a.province + " · " + a.country);
    }
    if (pkg.tracking) add("p", pkg.carrier + " · " + pkg.tracking);
    add("h2", "Contenido del paquete");
    for (const line of pkg.items)
      add("p", "□  " + line.qty + " × " + title(o, line.sku) + " · " + line.sku);
    const owner = frame;
    const close = () => {
      if (frame === owner) removeSlip();
    };
    win.addEventListener("afterprint", close, { once: true });
    timer = setTimeout(close, 120_000);
    win.print();
  } catch {
    removeSlip();
    shop.notify("El navegador no ha podido imprimir el albarán.");
  }
}
</script>

<template>
  <div class="parcel-desk">
    <div class="adm-tools">
      <h2>Pedidos y paquetes</h2>
      <label class="adm-search">
        <Search :size="18" />
        <input
          v-model="query"
          type="search"
          aria-label="Buscar pedido, destinatario o seguimiento"
          placeholder="Pedido, nombre o seguimiento"
        />
      </label>
      <label>
        <select v-model="mode" aria-label="Filtrar pedidos">
          <option value="all">Todos los pedidos</option>
          <option value="pending">Por gestionar</option>
          <option value="ship">Con envío</option>
          <option value="pickup">Recogida en tienda</option>
          <option value="review">Pagos en revisión</option>
        </select>
      </label>
      <button v-if="!shop.demo" type="button" class="adm-btn" :disabled="locked" @click="refresh">
        <RefreshCw :size="16" /> Actualizar
      </button>
    </div>

    <p v-if="!results.length" class="adm-empty">No hay pedidos con estos filtros.</p>
    <details v-for="order in results" :key="order.id" class="adm-record">
      <summary>
        <span class="adm-copy">
          <strong>#{{ order.id.slice(0, 8).toUpperCase() }} · {{ kind(order) }}</strong>
          <span>{{ date.format(new Date(order.created_at)) }}</span>
          <span v-if="order.status === 'paid'"
            >{{ order.packages.length }} {{ order.packages.length === 1 ? "paquete" : "paquetes" }} ·
            {{ left(order) }} uds. por asignar</span
          >
        </span>
        <span class="adm-metrics"
          ><b>{{ money(order.total) }}</b
          >{{ payments[order.status] }}</span
        >
        <ChevronDown :size="19" />
      </summary>

      <div class="adm-inside">
        <p>Pedido {{ order.id }}</p>
        <ul class="items">
          <li v-for="item in order.items" :key="item.sku">
            <span>{{ item.qty }} × {{ item.name }}</span
            ><span>{{ money(item.price * item.qty) }}</span>
          </li>
          <li v-if="order.discount">
            <span>Descuento {{ order.coupon }}</span
            ><span>−{{ money(order.discount) }}</span>
          </li>
          <li v-if="order.delivery === 'ship'">
            <span>Portes</span><span>{{ money(order.shipping) }}</span>
          </li>
        </ul>
        <p v-if="order.status !== 'paid'">Solo se pueden preparar pedidos con el pago confirmado.</p>
        <template v-else>
          <aside v-if="order.delivery === 'ship'" class="destination">
            <b>Destino</b>
            <p v-if="shop.demo">Dirección ficticia · Calle del Dragón, 7 · Guadalajara</p>
            <p v-else-if="order.address">
              {{ order.address.name }} · {{ order.address.line1 }} {{ order.address.line2 }} ·
              {{ order.address.postalCode }} {{ order.address.city }} ({{ order.address.province }}) ·
              {{ order.address.country }} · {{ order.address.phone }}
            </p>
            <p v-else>Falta la dirección. Comprueba los datos antes de enviar.</p>
            <p v-if="order.certified">
              Se requiere envío certificado. Comprueba que el servicio admite el contenido, el destino y el
              peso de cada bulto.
            </p>
            <a
              class="adm-link"
              href="https://mioficina.correos.es/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Tramitar etiqueta oficial en Correos <ExternalLink :size="14" />
            </a>
            <p>
              Se gestiona aparte. No se comparten datos automáticamente. Guarda aquí el código que te
              facilite el transportista.
            </p>
          </aside>

          <section v-for="(pkg, index) in order.packages" :key="pkg.id" class="parcel">
            <b>Paquete {{ index + 1 }} · {{ states[pkg.state] }}</b>
            <div v-for="line in pkg.items" :key="line.sku">
              {{ line.qty }} × {{ title(order, line.sku) }}
            </div>
            <p v-if="pkg.carrier">{{ pkg.carrier }} {{ pkg.tracking }}</p>
            <div class="adm-controls">
              <button
                v-if="pkg.state === 'preparing'"
                type="button"
                class="adm-btn adm-primary"
                :disabled="locked"
                @click="edit(order, pkg)"
              >
                {{ order.delivery === "ship" ? "Editar y enviar" : "Editar y preparar" }}
              </button>
              <button
                v-if="pkg.state === 'ready' || pkg.state === 'sent'"
                type="button"
                class="adm-btn adm-primary"
                :disabled="locked"
                @click="finish(order, pkg)"
              >
                {{ pkg.state === "ready" ? "Confirmar recogida" : "Confirmar entrega" }}
              </button>
              <button
                type="button"
                class="adm-btn"
                :disabled="locked"
                @click="printSlip(order, pkg, index)"
              >
                <Printer :size="16" /> Imprimir albarán
              </button>
            </div>
          </section>
          <div v-if="left(order) > 0" class="adm-controls">
            <button type="button" class="adm-btn adm-primary" :disabled="locked" @click="edit(order)">
              <PackagePlus :size="17" /> Nuevo paquete
            </button>
            <span>{{ left(order) }} uds. pendientes</span>
          </div>
        </template>
      </div>
    </details>

    <dialog
      ref="editor"
      class="adm-popup"
      aria-labelledby="parcel-title"
      @close="draft = undefined"
      @cancel="locked && $event.preventDefault()"
    >
      <form v-if="draft && selected" @submit.prevent="submit(false)">
        <div class="adm-dialog-title">
          <h2 id="parcel-title">{{ draft.id ? "Editar paquete" : "Nuevo paquete" }}</h2>
          <button
            type="button"
            aria-label="Cerrar editor"
            class="adm-btn adm-icon"
            :disabled="locked"
            @click="editor?.close()"
          >
            <X :size="20" />
          </button>
        </div>
        <fieldset class="adm-fields" :disabled="locked">
          <p class="adm-wide">
            Pedido #{{ selected.id.slice(0, 8).toUpperCase() }} · {{ kind(selected) }}. Usa 0 para reservar
            esas unidades para otro paquete.
          </p>
          <label v-for="line in draft.lines" :key="line.sku" class="adm-wide parcel-qty">
            <span
              >{{ line.name }}<small>{{ line.sku }} · Máximo {{ line.limit }}</small></span
            >
            <input
              v-model.number="line.qty"
              type="number"
              min="0"
              :max="line.limit"
              step="1"
              inputmode="numeric"
              required
            />
          </label>
          <template v-if="selected.delivery === 'ship'">
            <label
              >Transportista<input
                v-model="draft.carrier"
                maxlength="80"
                placeholder="Correos"
                autocomplete="off"
            /></label>
            <label
              >Número de seguimiento<input v-model="draft.tracking" maxlength="120" autocomplete="off"
            /></label>
          </template>
          <p v-if="!draft.id" class="adm-wide">
            Crea el paquete y vuelve a abrirlo para confirmar
            {{ selected.delivery === "ship" ? "el envío" : "que se puede recoger" }}.
          </p>
          <p v-if="warning" class="adm-wide warning" role="alert">{{ warning }}</p>
        </fieldset>
        <div class="adm-dialog-actions">
          <button type="submit" class="adm-btn" :class="{ 'adm-primary': !draft.id }" :disabled="locked">
            {{ draft.id ? "Guardar cambios" : "Crear paquete" }}
          </button>
          <button
            v-if="draft.id"
            type="button"
            class="adm-btn adm-primary"
            :disabled="locked"
            @click="submit(true)"
          >
            {{ selected.delivery === "ship" ? "Marcar como enviado" : "Listo para recoger" }}
          </button>
        </div>
      </form>
    </dialog>
  </div>
</template>

<style scoped>
.items {
  list-style: none;
  padding: 0;
  margin: 0.8rem 0;
}
.items li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.35rem 1rem;
}
.items li span:last-child {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.parcel,
.destination {
  border-top: 1px solid var(--adm-line);
  margin-top: 0.9rem;
  padding-top: 0.85rem;
}
.destination .adm-link {
  display: inline-flex;
  gap: 0.35rem;
  align-items: center;
  margin: 0.55rem 0 0.25rem;
}
.parcel-desk .adm-record b {
  white-space: normal;
}
.adm-fields p {
  margin: 0;
  color: var(--adm-muted);
}
.adm-fields .warning {
  color: #ffb49a;
}
.adm-fields .parcel-qty {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 5.2rem;
  align-items: center;
}
.parcel-qty small {
  display: block;
  color: var(--adm-muted);
}
.adm-controls span {
  font-size: 0.88rem;
  color: var(--adm-muted);
}
</style>
