<script setup lang="ts">
import { Coins, Shield } from '@lucide/vue';
import { useShop } from '../lib/shop';
const shop = useShop(),
  register = ref(false),
  email = ref(''),
  password = ref(''),
  alias = ref('');
async function enter() {
  const ok = await shop.login(email.value, password.value, register.value);
  if (ok || shop.confirmationPending) password.value = '';
}
</script>
<template>
  <section v-if="!shop.signed" class="register">
    <img class="crest" src="/favicon.svg" alt="" />
    <div v-if="shop.confirmationPending && email" class="stack" role="status">
      <h2>Revisa tu correo</h2>
      <p>
        Abre el enlace que te hemos enviado para confirmar tu cuenta. Si ya lo has hecho, vuelve a entrar.
      </p>
      <button class="btn red" :disabled="shop.busy" @click="shop.resend(email)">Reenviar confirmación</button>
      <button
        class="textlink"
        :disabled="shop.busy"
        @click="
          shop.confirmationPending = false;
          register = false;
        "
      >
        Volver a entrar
      </button>
    </div>
    <form v-else class="stack" @submit.prevent="enter">
      <h2>{{ register ? 'Crea tu cuenta' : 'Entrar en La Guarida' }}</h2>
      <label
        >Correo electrónico<input
          v-model.trim="email"
          type="email"
          class="field"
          autocomplete="email"
          required
      /></label>
      <label
        >Contraseña<input
          v-model="password"
          type="password"
          class="field"
          :autocomplete="register ? 'new-password' : 'current-password'"
          minlength="8"
          required
      /></label>
      <button class="btn red" :disabled="shop.busy">{{ register ? 'Registrarme' : 'Entrar' }}</button>
      <button type="button" class="btn outline" :disabled="shop.busy" @click="shop.google">
        Continuar con Google
      </button>
      <button
        type="button"
        class="textlink"
        :disabled="shop.busy"
        @click="
          register = !register;
          shop.confirmationPending = false;
        "
      >
        {{ register ? 'Ya tengo cuenta' : 'Crear una cuenta' }}
      </button>
    </form>
  </section>
  <section v-else class="stack">
    <div class="actions">
      <a class="btn red" href="#pedidos">Mis pedidos</a
      ><a v-if="shop.c.admin" class="btn outline" href="#admin">Administración</a
      ><button v-if="!shop.demo" class="textlink" @click="shop.logout">Cerrar sesión</button>
    </div>
    <div v-if="shop.c.me" class="profile">
      <div class="pass">
        <div><img src="/favicon.svg" alt="" /><strong>La Guarida</strong></div>
        <span>Carné · {{ shop.c.me.plan || 'Aventurero' }}</span>
        <h2>{{ shop.c.me.name }}</h2>
        <div>
          <span>{{ shop.c.me.id.slice(0, 8) }}</span><b><Coins />{{ shop.c.me.points }} puntos</b>
        </div>
      </div>
      <div class="panel stack">
        <h3>Mi suscripción</h3>
        <p>Plan {{ shop.c.me.plan || 'Aventurero' }}. Esta prueba no genera cargos ni renovaciones.</p>
        <button
          class="btn outline"
          :disabled="shop.busy"
          @click="
            shop.save('plan', {
              plan: shop.c.me.plan === 'Guardián' ? 'Aventurero' : 'Guardián',
              version: shop.c.me.version,
            })
          "
        >
          {{ shop.c.me.plan === 'Guardián' ? 'Volver a Aventurero' : 'Probar plan Guardián' }}
        </button>
      </div>
      <div class="panel">
        <h3>Mis eventos y sorteos</h3>
        <div
          v-for="a in shop.site.activities.filter((a) => shop.c.joined.includes(a.id))"
          :key="a.id"
          class="line"
        >
          {{ a.title }} <b>{{ a.code }}</b>
        </div>
        <p v-if="!shop.c.joined.length">Aquí encontrarás tus inscripciones.</p>
        <a class="textlink" href="#eventos">Ver eventos</a>
      </div>
    </div>
    <div class="register" v-else>
      <img src="/favicon.svg" class="crest" alt="" />
      <h2>Tu carné de socio</h2>
      <p>Reserva plazas, participa en sorteos y consulta tus puntos desde el móvil.</p>
      <form class="stack" @submit.prevent="shop.save('register', { name: alias })">
        <label
          >Alias público de jugador<input
            class="field"
            v-model.trim="alias"
            minlength="2"
            maxlength="40"
            placeholder="Tu nombre en la mesa"
            required /></label
        ><small>Si ganas un sorteo se mostrará tu alias. Usa un alias de prueba.</small>
        <button class="btn red" :disabled="shop.busy"><Shield />Crear mi carné gratis</button>
      </form>
    </div>
  </section>
</template>
