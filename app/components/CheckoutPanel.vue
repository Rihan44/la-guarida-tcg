<script setup lang="ts">
import { Truck, Store, ShieldCheck } from '@lucide/vue';
import { useShop } from '../lib/shop';
import { money, type Address, type Quote } from '../lib/types';
const shop = useShop();
const delivery = ref<'pickup' | 'ship'>('pickup'),
  coupon = ref(''),
  cost = ref<Quote>(),
  reason = ref(''),
  calculating = ref(false);
const address = reactive<Address>({
  name: '',
  line1: '',
  line2: '',
  city: '',
  postalCode: '',
  province: '',
  country: 'ES',
  phone: '',
});
const draft = computed(() => ({
  items: shop.visibleLines.map(({ sku, qty }) => ({ sku, qty })),
  delivery: delivery.value,
  coupon: coupon.value.trim().toUpperCase() || undefined,
}));
watch(
  draft,
  (value, _old, cleanup) => {
    let current = true;
    reason.value = '';
    cost.value = undefined;
    calculating.value = true;
    const t = setTimeout(async () => {
      try {
        const next = await shop.price(value);
        if (current) cost.value = next;
      } catch (e) {
        if (current) reason.value = (e as Error).message;
      } finally {
        if (current) calculating.value = false;
      }
    }, 200);
    cleanup(() => {
      current = false;
      clearTimeout(t);
    });
  },
  { immediate: true, deep: true, flush: 'sync' },
);
async function pay() {
  const price = cost.value;
  if (!price || calculating.value || shop.busy) return;
  const addr = delivery.value === 'ship' ? { ...address } : undefined;
  await shop.submit(draft.value, addr, price);
}
</script>
<template>
  <div v-if="!shop.visibleLines.length" class="panel stack">
    <p>
      Tu cesta está vacía. Si has iniciado un pago, comprueba el estado del pedido antes de volver a comprar.
    </p>
    <div class="actions">
      <a class="btn red" href="#tienda">Ir a la tienda</a
      ><a class="btn outline" href="#pedidos">Mis pedidos</a>
    </div>
  </div>
  <form v-else class="checkout" @submit.prevent="pay">
    <div class="panel stack">
      <h3>Elige la entrega</h3>
      <div class="pills">
        <button type="button" :aria-pressed="delivery === 'pickup'" @click="delivery = 'pickup'">
          <Store :size="18" /> Recogida gratis</button
        ><button type="button" :aria-pressed="delivery === 'ship'" @click="delivery = 'ship'">
          <Truck :size="18" /> Envío
        </button>
      </div>
      <p v-if="delivery === 'pickup'">
        Recoge tu pedido en C. de Rufino Blanco, 9, Guadalajara. Consulta «Mis pedidos» antes de ir.
      </p>
      <template v-else-if="shop.demo"
        ><p>
          En la demo usamos una dirección ficticia de Guadalajara. No introduzcas datos personales.
        </p></template
      >
      <div v-else class="form-grid">
        <label class="wide"
          >Nombre completo<input
            v-model.trim="address.name"
            class="field"
            autocomplete="name"
            required
            maxlength="120"
        /></label>
        <label class="wide"
          >Calle y número<input
            v-model.trim="address.line1"
            class="field"
            autocomplete="address-line1"
            required
            maxlength="160"
        /></label>
        <label
          >Piso o puerta<input
            v-model.trim="address.line2"
            class="field"
            autocomplete="address-line2"
            maxlength="160"
        /></label>
        <label
          >Código postal<input
            v-model.trim="address.postalCode"
            class="field"
            inputmode="numeric"
            pattern="[0-9]{5}"
            autocomplete="postal-code"
            required
        /></label>
        <label
          >Localidad<input
            v-model.trim="address.city"
            class="field"
            autocomplete="address-level2"
            required
            maxlength="100"
        /></label>
        <label
          >Provincia<input
            v-model.trim="address.province"
            class="field"
            autocomplete="address-level1"
            required
            maxlength="100"
        /></label>
        <label
          >Teléfono<input
            v-model.trim="address.phone"
            class="field"
            autocomplete="tel"
            type="tel"
            minlength="9"
            maxlength="20"
            required
        /></label>
        <p>España · Entrega nacional</p>
      </div>
      <label
        >Código de descuento<input
          class="field"
          v-model="coupon"
          :placeholder="shop.demo ? 'Prueba GUARIDA10' : 'Opcional'"
          maxlength="40"
      /></label>
    </div>
    <div class="panel stack">
      <h3>Tu pedido</h3>
      <div v-for="i in shop.visibleLines" :key="i.sku" class="line">
        <span>{{ i.qty }} × {{ i.title }}</span
        ><b>{{ money(i.qty * i.cents) }}</b>
      </div>
      <template v-if="cost">
        <div v-if="cost.discount" class="line">
          <span>Descuento</span><b>−{{ money(cost.discount) }}</b>
        </div>
        <div class="line">
          <span>{{
            delivery === 'pickup' ? 'Recogida' : cost.certified ? 'Envío certificado' : 'Envío'
          }}</span
          ><b>{{ money(cost.shipping) }}</b>
        </div>
        <div class="line">
          <b>Total</b><b>{{ money(cost.total) }}</b>
        </div>
        <small v-if="cost.total < 50">El importe mínimo es de 0,50 €.</small>
      </template>
      <p v-else role="status">{{ calculating ? 'Calculando el total…' : reason }}</p>
      <button class="btn red full" :disabled="shop.busy || !cost || cost.total < 50 || calculating">
        <ShieldCheck /> {{ shop.demo ? 'Simular pago' : 'Pagar en Stripe · Prueba' }}
      </button>
      <small
        >Sin cargos reales.
        {{ shop.demo ? 'Prueba la entrega y los descuentos.' : 'El pago se confirma en el servidor.' }}</small
      >
    </div>
  </form>
</template>
