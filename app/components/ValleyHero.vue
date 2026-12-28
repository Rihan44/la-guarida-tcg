<script setup lang="ts">
import { CalendarDays, ShoppingBag, Volume2, VolumeX } from '@lucide/vue';
import { useShop } from '../lib/shop';
const store = useShop();
const canPlay = useRuntimeConfig().public.hasAudio;
defineProps<{ shop: boolean; events: boolean }>();
const on = ref(false),
  audio = ref<HTMLAudioElement>(),
  hero = ref<HTMLElement>();
let frame = 0;
function scroll() {
  if (!frame)
    frame = requestAnimationFrame(() => {
      const el = hero.value;
      if (el && scrollY < el.offsetHeight + 200)
        el.style.setProperty('--shift', Math.max(0, scrollY) * 0.18 + 'px');
      frame = 0;
    });
}
onMounted(() => {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    window.addEventListener('scroll', scroll, { passive: true });
});
onBeforeUnmount(() => {
  window.removeEventListener('scroll', scroll);
  cancelAnimationFrame(frame);
  audio.value?.pause();
});
async function toggle() {
  const a = audio.value!;
  if (on.value) return a.pause();
  try {
    a.volume = 0.4;
    await a.play();
  } catch {
    store.notify('No se pudo activar el ambiente.');
  }
}
</script>
<template>
  <section class="hero" ref="hero" aria-label="La Guarida TCG">
    <div class="vista">
      <img
        fetchpriority="high"
        src="/art/hero.webp"
        alt="El guerrero de La Guarida frente a las montañas y el castillo"
      />
    </div>
    <div class="halo" />
    <div class="motes" aria-hidden="true">
      <i
        v-for="(_, n) in 34"
        :key="n"
        :style="{
          '--n': n,
          '--x': ((n * 61 + 15) % 98) + '%',
          '--y': 40 + ((n * 31) % 63) + '%',
          '--t': 5 + (n % 7) + 's',
          '--d': -n * 1.83 + 's',
          '--size': 2 + (n % 3) + 'px',
        }"
      />
    </div>
    <div class="wrap hall">
      <div class="pitch">
        <h1>
          La Guarida<span class="tcg"><Floret />TCG<Floret /></span>
        </h1>
        <p>
          Tu tienda de cartas y juegos de mesa<br class="line-break" />
          en Guadalajara.
        </p>
        <div class="actions">
          <a v-if="shop" href="#tienda" class="btn red"><ShoppingBag /> Explorar tienda</a
          ><a v-if="events" href="#eventos" class="btn glass"><CalendarDays /> Ver eventos</a>
        </div>
      </div>
    </div>
    <audio
      v-if="canPlay"
      ref="audio"
      preload="none"
      loop
      src="/valle.mp3"
      @play="on = true"
      @pause="on = false"
    />
    <button
      v-if="canPlay"
      class="sound"
      :aria-label="on ? 'Silenciar ambiente' : 'Escuchar el valle'"
      :aria-pressed="on"
      @click="toggle"
    >
      <Volume2 v-if="on" /><VolumeX v-else />
    </button>
    <div class="tear" />
  </section>
</template>
