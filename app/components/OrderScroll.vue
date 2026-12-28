<script lang="ts">
import type { Order, Parcel } from "../lib/types";

export type OrderScrollData = Order;

const dates = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const hours = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function when(raw?: string | null, clock = false) {
  if (!raw) return "";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  return (clock ? hours : dates).format(date);
}

function stage(state: string): 0 | 1 | 2 {
  if (state === "delivered" || state === "collected") return 2;
  if (state === "sent" || state === "ready") return 1;
  return 0;
}

// Nunca se usan URLs suministradas desde los campos libres del panel.
function trackingUrl(pkg: Parcel) {
  const carrier = pkg.carrier?.trim().toLowerCase();
  const code = pkg.tracking?.trim();
  if (carrier !== "correos" || !code || !/^[a-z0-9]{8,40}$/i.test(code)) return null;
  return (
    "https://www.correos.es/es/es/herramientas/localizador/envios/detalle?tracking-number=" +
    encodeURIComponent(code)
  );
}
</script>

<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { money } from "../lib/types";
import CourierCart from "./CourierCart.vue";

const props = defineProps<{ order: OrderScrollData; initiallyOpen?: boolean }>();
const expanded = ref(!!props.initiallyOpen);
const panel = useId();
const pickup = computed(() => props.order.delivery === "pickup");
const milestones = computed(() =>
  pickup.value ? ["Preparando", "Listo en tienda", "Recogido"] : ["Preparando", "En camino", "Entregado"],
);
const parcels = computed(() =>
  props.order.packages.map((pkg: Parcel) => ({
    ...pkg,
    step: stage(pkg.state),
    dates: [pkg.created_at, pkg.sent_at, pkg.delivered_at],
    url: trackingUrl(pkg),
  })),
);
const remaining = computed(() => {
  const packed = new Map<string, number>();
  for (const pkg of parcels.value) {
    for (const line of pkg.items) packed.set(line.sku, (packed.get(line.sku) ?? 0) + line.qty);
  }
  return props.order.items.reduce((n, item) => n + Math.max(0, item.qty - (packed.get(item.sku) ?? 0)), 0);
});
const headline = computed(() => {
  switch (props.order.status) {
    case "expired":
      return "Reserva caducada";
    case "reserved":
      return "Pago pendiente";
    case "review":
      return "Pago en revisión";
    case "paid":
      break;
    default:
      return "Estado por confirmar";
  }
  if (!parcels.value.length) return "Pago confirmado";
  const first = parcels.value[0]!.step;
  if (parcels.value.every((p) => p.step === 0)) return "En preparación";
  if (remaining.value || !parcels.value.every((p) => p.step === first)) return "Entrega parcial en curso";
  return milestones.value[first];
});
const itemNames = computed(() => new Map(props.order.items.map((item) => [item.sku, item.name])));
</script>

<template>
  <article class="order-scroll">
    <button
      class="toggle"
      type="button"
      :aria-expanded="expanded"
      :aria-controls="panel"
      @click="expanded = !expanded"
    >
      <svg class="seal" viewBox="0 0 52 54" fill="none" aria-hidden="true">
        <path d="M12 32 7 52l9-4 5 5 5-18m10-4 9 20-9-3-5 5-6-20" fill="#77211a" stroke="#542216" />
        <path
          d="M26 2c5-3 7 2 11 2s5 5 8 7 1 5 4 9 0 7 0 10-5 5-6 10-6 4-10 6-7 0-11 0-6-4-10-4-4-5-7-8-1-6-2-10 2-6 3-10 5-4 7-7 7-3 13-5Z"
          fill="#99291d"
          stroke="#772114"
          stroke-width="1.5"
        />
        <circle cx="26" cy="24" r="17.5" stroke="#d9794a" stroke-width="2" />
        <circle cx="26" cy="24" r="16" stroke="#691914" stroke-width="2" />
        <path
          d="m26 10 3 6-1 12 6-2v4l-6 1v4l-2 2-2-2v-4l-6-1v-4l6 2-1-12Z"
          stroke="#652217"
          fill="#f3c477"
        />
      </svg>
      <span class="reference">
        <strong>Pedido #{{ order.id.slice(0, 8).toUpperCase() }}</strong>
        <time :datetime="order.created_at">{{ when(order.created_at) }}</time>
      </span>
      <span class="amount">{{ money(order.total) }}</span>
      <span class="status">{{ headline }}</span>
      <svg
        class="arrow"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
      <span class="visually-hidden">{{ expanded ? "Ocultar detalles" : "Ver detalles" }}</span>
    </button>
    <div :id="panel">
      <Transition name="unroll" appear>
        <div v-if="expanded" class="reveal">
          <div class="clip">
            <section class="sheet">
              <div class="ornament" aria-hidden="true">✦</div>
              <h3>
                {{
                  pickup
                    ? "Recogida en tienda"
                    : order.certified
                      ? "Envío certificado"
                      : "Envío a domicilio"
                }}
              </h3>
              <p v-if="order.status === 'review'" class="notice">
                Estamos revisando tu pago. Contacta con la tienda antes de volver a pagar.
              </p>
              <p v-else-if="order.status === 'expired'" class="notice">
                La reserva ha caducado. Vuelve a comprobar la disponibilidad en la tienda.
              </p>
              <p v-else-if="order.status === 'reserved'" class="notice">
                El pago está pendiente de confirmación. Si ya has pagado, no repitas el pago.
              </p>
              <template v-else-if="order.status === 'paid'">
                <CourierCart v-if="!parcels.length && !pickup" :step="0" />
                <p v-if="!parcels.length" class="notice">
                  Hemos recibido tu pedido. Aquí verás cuándo
                  {{ pickup ? "puedes recogerlo en La Guarida." : "sale de La Guarida." }}
                </p>
                <section v-for="(pkg, index) in parcels" :key="pkg.id" class="parcel">
                  <div class="parcel-title">
                    <strong>Paquete {{ index + 1 }} de {{ parcels.length }}</strong>
                    <span>{{ milestones[pkg.step] }}</span>
                  </div>
                  <CourierCart v-if="!pickup" :step="pkg.step" />
                  <ol class="milestones" :aria-label="'Seguimiento del paquete ' + (index + 1)">
                    <li
                      v-for="(label, i) in milestones"
                      :key="label"
                      :aria-current="i === pkg.step ? 'step' : undefined"
                      :class="{ done: i <= pkg.step }"
                    >
                      <span>{{ label }}</span>
                      <time
                        v-if="i <= pkg.step && when(pkg.dates[i])"
                        :datetime="pkg.dates[i] || undefined"
                      >
                        {{ when(pkg.dates[i], true) }}
                      </time>
                    </li>
                  </ol>
                  <div v-if="parcels.length > 1 || remaining" class="contents">
                    <div v-for="line in pkg.items" :key="line.sku">
                      {{ line.qty }} × {{ itemNames.get(line.sku) ?? line.sku }}
                    </div>
                  </div>
                  <div v-if="!pickup && pkg.tracking && pkg.step > 0" class="tracking">
                    <div>
                      <b>{{ pkg.carrier }}</b>
                      <div class="tracking-no">{{ pkg.tracking }}</div>
                    </div>
                    <a
                      v-if="pkg.url"
                      :href="pkg.url"
                      target="_blank"
                      rel="noopener noreferrer"
                      :aria-label="'Seguir paquete ' + (index + 1) + ' en Correos, nueva pestaña'"
                      >Ver en Correos ↗</a
                    >
                  </div>
                  <small v-if="when(pkg.updated_at)" class="updated">
                    Última actualización de la tienda
                    <time :datetime="pkg.updated_at">{{ when(pkg.updated_at, true) }}</time>
                  </small>
                </section>
                <p v-if="parcels.length && remaining" class="notice">
                  {{ remaining === 1 ? "Queda 1 artículo" : "Quedan " + remaining + " artículos" }} por
                  empaquetar.
                </p>
              </template>

              <h4>Resumen del pedido</h4>
              <dl class="statement">
                <template v-for="line in order.items" :key="line.sku">
                  <dt>{{ line.qty }} × {{ line.name }}</dt>
                  <dd>{{ money(line.price * line.qty) }}</dd>
                </template>
                <template v-if="order.discount > 0">
                  <dt>Descuento {{ order.coupon || "" }}</dt>
                  <dd>−{{ money(order.discount) }}</dd>
                </template>
                <dt>{{ pickup ? "Recogida" : "Gastos de envío" }}</dt>
                <dd>{{ money(order.shipping) }}</dd>
                <dt class="total">Total</dt>
                <dd class="total">{{ money(order.total) }}</dd>
              </dl>
              <small class="full-id">Referencia completa · {{ order.id }}</small>
            </section>
          </div>
        </div>
      </Transition>
    </div>
  </article>
</template>

<style scoped>
.order-scroll {
  --brown: #392214;
  --cherry: #811e16;
  --spruce: #25452e;
  --gold-line: #b48b52;
  --title: Cinzel, Georgia, serif;
  position: relative;
  container-type: inline-size;
  margin: 1.8rem 7px;
  padding: 5px 0;
  color: var(--brown);
  font:
    400 1rem/1.45 "DM Sans",
    sans-serif;
  background:
    linear-gradient(to right, #a65e1a47, transparent 6%, transparent 94%, #a65e1a47),
    #f6e5bb url("/art/paper.webp") center top / 950px auto;
  box-shadow:
    inset 0 0 12px #985c2e69,
    0 4px 12px #341c0a23;
  overflow-wrap: anywhere;
}
.order-scroll *,
.order-scroll *::before,
.order-scroll *::after {
  box-sizing: border-box;
}
.order-scroll::before,
.order-scroll::after {
  content: "";
  position: absolute;
  height: 14px;
  inset-inline: -7px;
  border-radius: 6px;
  border: 1px solid #663a1e;
  background:
    linear-gradient(
      90deg,
      #5f3019 1%,
      #bc7338 1.2%,
      #f7c564 2%,
      #67391c 2.4%,
      transparent 2.6%,
      transparent 97.4%,
      #67391c 97.6%,
      #f7c564 98%,
      #bc7338 98.8%,
      #5f3019 99%
    ),
    linear-gradient(#ac6930, #f8d78e 25%, #f2c981 45%, #bf8540 75%, #814920);
  box-shadow: 0 2px 3px #5027114d;
  pointer-events: none;
}
.order-scroll::before {
  top: -7px;
}
.order-scroll::after {
  bottom: -7px;
}
.toggle {
  display: grid;
  width: 100%;
  grid-template-columns: auto minmax(0, 1fr) auto 1.125rem;
  grid-template-areas: "seal ref amount arrow" "seal status status arrow";
  gap: 0.15rem 0.6rem;
  align-items: center;
  font: inherit;
  color: inherit;
  background: transparent;
  cursor: pointer;
  border: 0;
  text-align: left;
  padding: 0.8rem 4%;
}
.toggle:focus-visible,
.tracking a:focus-visible {
  outline: 3px solid var(--cherry);
  outline-offset: -2px;
}
.seal {
  grid-area: seal;
  width: clamp(32px, 11cqi, 50px);
  filter: drop-shadow(0 2px 1px #6022104f);
}
.reference {
  grid-area: ref;
}
.reference strong {
  display: block;
  font: 700 clamp(0.85rem, 3.8cqi, 1.15rem)/1.3 var(--title);
}
.reference time {
  display: block;
  font-size: 0.82rem;
}
.amount {
  grid-area: amount;
  font-size: 1.04rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.status {
  grid-area: status;
  font-weight: 700;
  font-size: 0.87rem;
  color: var(--spruce);
}
.arrow {
  grid-area: arrow;
  width: 100%;
  color: var(--cherry);
  transition: transform 0.3s ease;
}
.toggle[aria-expanded="true"] .arrow {
  transform: rotate(180deg);
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.reveal {
  display: grid;
  grid-template-rows: 1fr;
}
.unroll-enter-active,
.unroll-leave-active {
  transition: grid-template-rows 0.48s cubic-bezier(0.27, 0.55, 0.3, 1);
}
.unroll-enter-from,
.unroll-leave-to {
  grid-template-rows: 0fr;
}
.clip {
  min-height: 0;
  overflow: hidden;
}
.sheet {
  padding: 0 4% 1rem;
  width: min(100%, 48rem);
  margin: 0 auto;
}
.ornament {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  color: #885020;
}
.ornament::before,
.ornament::after {
  content: "";
  height: 1px;
  flex: 1;
  background: var(--gold-line);
}
.sheet h3,
.sheet h4 {
  font: 700 clamp(1.05rem, 4.3cqi, 1.45rem)/1.3 var(--title);
  color: var(--cherry);
  text-align: center;
  margin: 0.45rem 0 1rem;
}
.sheet h4 {
  font-size: 1.05rem;
  margin-top: 1.4rem;
}
.notice {
  margin: 0.75rem 0;
  text-align: center;
}
.parcel + .parcel {
  margin-top: 1.1rem;
  padding-top: 1rem;
  border-top: 1px dashed var(--gold-line);
}
.parcel-title,
.tracking {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.25rem 0.7rem;
}
.parcel-title {
  margin-bottom: 0.6rem;
  font-size: 0.93rem;
}
.parcel-title span {
  font-weight: 700;
  color: var(--spruce);
}
.milestones {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: 0;
  list-style: none;
  margin: 0.95rem 0;
  text-align: center;
  font-size: clamp(0.78rem, 3.3cqi, 0.94rem);
}
.milestones li {
  position: relative;
  padding-top: 1.25rem;
  color: #684728;
}
.milestones li.done {
  font-weight: 700;
  color: var(--spruce);
}
.milestones li::before,
.milestones li::after {
  content: "";
  position: absolute;
  top: 0.44rem;
}
.milestones li + li::before {
  left: -50%;
  right: 50%;
  height: 2px;
  background: currentColor;
}
.milestones li::after {
  left: 50%;
  width: 0.75rem;
  height: 0.75rem;
  transform: translate(-50%, -40%) rotate(45deg);
  background: #fae7bc;
  border: 2px solid currentColor;
  z-index: 1;
}
.milestones li.done::after {
  background: currentColor;
}
.milestones li[aria-current]::after {
  outline: 2px solid #fae7bc;
  box-shadow: 0 0 0 3px var(--spruce);
}
.milestones time {
  display: block;
  font-weight: 400;
  font-size: 0.78rem;
}
.contents {
  margin-bottom: 0.6rem;
  font-size: 0.9rem;
}
.tracking {
  border: 1px solid #bd9966;
  padding: 0.45rem 0.7rem;
  background: #ffecbf72;
  border-radius: 0.25rem;
  font-size: 0.93rem;
}
.tracking-no {
  letter-spacing: 0.03em;
  user-select: all;
}
.tracking a {
  display: flex;
  align-items: center;
  color: var(--cherry);
  font-weight: 700;
  min-height: 44px;
  text-decoration: underline;
}
.updated,
.full-id {
  display: block;
  font-size: 0.8rem;
  color: #684728;
  margin-top: 0.55rem;
}
.full-id {
  text-align: center;
}
.statement {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.4rem 0;
  margin: 0.65rem 0;
}
.statement dt {
  padding-right: 0.75rem;
}
.statement dd {
  margin: 0;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.statement .total {
  font-weight: 700;
  font-size: 1.08rem;
  border-top: 1px solid var(--gold-line);
  padding-top: 0.5rem;
}
@container (min-width: 34rem) {
  .toggle {
    grid-template-columns: auto minmax(0, 1fr) auto auto 1.4rem;
    grid-template-areas: "seal ref status amount arrow";
    column-gap: 1rem;
  }
}
@container (max-width: 19rem) {
  .toggle {
    grid-template-columns: minmax(0, 1fr) auto 1rem;
    grid-template-areas: "ref amount arrow" "status status arrow";
    gap: 0.15rem 0.35rem;
  }
  .seal {
    display: none;
  }
  .amount {
    font-size: 0.93rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .arrow,
  .unroll-enter-active,
  .unroll-leave-active {
    transition: none;
  }
}
</style>
