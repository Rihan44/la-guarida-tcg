<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from "vue";
import { Check, Copy, Download, ImagePlus, RectangleVertical, Smartphone } from "@lucide/vue";
import {
  art,
  tones,
  paperTones,
  initial,
  example,
  getFocus,
  getImage,
  shopPoster,
  render as drawFantasy,
} from "../lib/poster";

type Item = { image: string; title: string; subtitle: string };
const props = defineProps<{ items: Item[] }>();
const emit = defineEmits<{ notify: [message: string] }>();

const story = ref(false);
const item = ref({ ...initial });
const source = ref("");
const tag = ref("Magic: The Gathering");
const paper = ref(true);
const imprint = ref({ ...example });
const theme = ref(0);
const focus = ref(getFocus(initial.image));
const custom = ref("");
const caption = ref<string | null>(null);
const file = ref<HTMLInputElement>();
const canvas = ref<HTMLCanvasElement>();
const copyBox = ref<HTMLTextAreaElement>();
const picture = shallowRef<HTMLImageElement | null>(null);
const crest = shallowRef<HTMLImageElement | null>(null);
const fontsReady = ref(false);
const saving = ref(false);
const failure = ref("");
const drawn = ref(false);
const live = new AbortController();
const downloads = new Map<string, ReturnType<typeof setTimeout>>();

const backgrounds = computed(() =>
  custom.value ? [...art, { src: custom.value, label: "Tu imagen" }] : art,
);
const canAdjust = computed(() => {
  const img = picture.value;
  return (
    img &&
    img.naturalWidth / img.naturalHeight >
      (paper.value ? 960 / (story.value ? 660 : 537) : story.value ? 0.82 : 1.17)
  );
});
const extraDetails = computed(() =>
  [imprint.value.date, imprint.value.hour, imprint.value.price, item.value.subtitle]
    .filter(Boolean)
    .join(" · "),
);
const captionText = computed({
  get: () =>
    caption.value ??
    [
      ...[
        item.value.title,
        [imprint.value.date, imprint.value.hour].filter(Boolean).join(" · "),
        imprint.value.price,
        item.value.subtitle,
        paper.value && imprint.value.footer,
      ].filter(Boolean),
      "",
      "📍 La Guarida TCG · Guadalajara",
      "#LaGuaridaTCG #TCG #Guadalajara",
    ].join("\n"),
  set: (value: string) => {
    caption.value = value;
  },
});

onMounted(() => {
  const fonts = [
    'italic 700 120px "Poster Barlow"',
    "700 58px Cinzel",
    '700 58px "Cinzel Decorative"',
    '500 40px "DM Sans"',
  ];
  Promise.all([
    getImage("/favicon.svg", live.signal),
    ...fonts.map((f) => document.fonts?.load(f).catch(() => null)),
  ] as const).then(([logo]) => {
    if (live.signal.aborted) return;
    crest.value = logo;
    fontsReady.value = true;
  });

  // Cada selección invalida las cargas anteriores, aunque lleguen fuera de orden.
  watch(
    () => item.value.image,
    async (src, _, onCleanup) => {
      const current = new AbortController();
      onCleanup(() => current.abort());
      picture.value = null;
      failure.value = "";
      drawn.value = false;
      const img = await getImage(src, current.signal);
      if (current.signal.aborted || live.signal.aborted) return;
      if (!img) failure.value = "No se pudo abrir el fondo. Elige otra imagen de hasta 32 megapíxeles.";
      picture.value = img;
    },
    { immediate: true, flush: "sync" },
  );
});

watchEffect(
  () => {
    if (!canvas.value || !picture.value || !fontsReady.value) return;
    try {
      if (paper.value)
        shopPoster(
          canvas.value,
          picture.value,
          item.value,
          tag.value,
          story.value,
          theme.value,
          focus.value,
          imprint.value,
          crest.value,
        );
      else
        drawFantasy(
          canvas.value,
          picture.value,
          crest.value,
          { ...item.value, subtitle: extraDetails.value },
          tag.value,
          story.value,
          theme.value,
          focus.value,
        );
      drawn.value = true;
      failure.value = "";
    } catch {
      drawn.value = false;
      failure.value = "No se pudo crear el diseño en este navegador.";
    }
  },
  { flush: "post" },
);

function discard(url: string) {
  clearTimeout(downloads.get(url));
  downloads.delete(url);
  URL.revokeObjectURL(url);
}
onBeforeUnmount(() => {
  live.abort();
  if (custom.value) URL.revokeObjectURL(custom.value);
  for (const url of downloads.keys()) discard(url);
});

function chooseItem() {
  const next = (source.value !== "" && props.items[Number(source.value)]) || initial;
  const game = [next.title, next.image, next.subtitle].join(" ");
  const pokemon = /pok[eé]mon/i.test(game);
  tag.value = pokemon
    ? "Pokémon"
    : /magic|commander/i.test(game)
      ? "Magic: The Gathering"
      : "La Guarida TCG";
  theme.value = pokemon ? 1 : 0;
  const metadata = next.subtitle.split(/\s+·\s+/);
  const date = metadata.find((v) => /^\d{1,2}\s+(de\s+)?[a-záéíóú]+$/i.test(v)) || "";
  const hour = metadata.find((v) => /^\d{1,2}:\d{2}/.test(v)) || "";
  const price = metadata.find((v) => /^\d+(?:[,.]\d+)?\s*€$/.test(v)) || "";
  const copy = metadata.filter((v) => v !== date && v !== hour && v !== price).join(" · ");
  item.value = {
    title: next.title.slice(0, 72),
    subtitle: copy.slice(0, 110),
    image: /^\/(?:art|cartas)\/[a-z\d_-]+\.(?:webp|png|jpe?g)$/i.test(next.image)
      ? next.image
      : initial.image,
  };
  focus.value = getFocus(item.value.image);
  imprint.value = source.value ? { date, hour, price, footer: "@laguarida.tcg" } : { ...example };
  caption.value = null;
}

function background(src: string) {
  item.value.image = src;
  focus.value = getFocus(src);
}
function upload() {
  const selected = file.value?.files?.[0];
  if (!file.value || !selected) return;
  file.value.value = "";
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(selected.type) ||
    selected.size > 12 * 1024 * 1024
  ) {
    emit("notify", "Elige una imagen JPG, PNG o WebP de hasta 12 MB");
    return;
  }
  if (custom.value) URL.revokeObjectURL(custom.value);
  custom.value = URL.createObjectURL(selected);
  background(custom.value);
}
async function copyCaption() {
  try {
    await navigator.clipboard.writeText(captionText.value);
    if (!live.signal.aborted) emit("notify", "Pie de foto copiado");
  } catch {
    if (live.signal.aborted) return;
    copyBox.value?.focus();
    copyBox.value?.select();
    emit("notify", "Selecciona Copiar en el menú de texto");
  }
}
async function download() {
  const preview = canvas.value;
  if (!preview || !drawn.value || saving.value) return;
  const isStory = story.value;
  saving.value = true;
  try {
    const blob = await new Promise<Blob | null>((resolve) => preview.toBlob(resolve, "image/png"));
    if (live.signal.aborted) return;
    if (!blob) throw new Error();
    const link = document.createElement("a");
    link.download = "la-guarida-" + (isStory ? "historia" : "post") + ".png";
    const url = URL.createObjectURL(blob);
    downloads.set(
      url,
      setTimeout(() => discard(url), 30_000),
    );
    link.href = url;
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      link.remove();
    }
    emit("notify", "PNG preparado · " + (isStory ? "1080 × 1920" : "1080 × 1350") + " px");
  } catch {
    if (!live.signal.aborted) emit("notify", "No se pudo exportar la imagen. Prueba con otro fondo.");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="lg-poster" aria-label="Creador de publicaciones de Instagram">
    <div class="lg-poster-preview">
      <div class="lg-poster-switch" role="group" aria-label="Formato">
        <button type="button" :aria-pressed="!story" @click="story = false">
          <RectangleVertical :size="17" /> Post 4∶5
        </button>
        <button type="button" :aria-pressed="story" @click="story = true">
          <Smartphone :size="17" /> Historia 9∶16
        </button>
      </div>
      <canvas
        ref="canvas"
        :class="{ 'lg-poster-story': story }"
        width="1080"
        height="1350"
        :aria-label="'Vista previa de ' + item.title"
        :aria-busy="!drawn && !failure"
      />
      <p v-if="failure" role="alert">{{ failure }}</p>
      <button type="button" class="lg-poster-save" :disabled="!drawn || saving" @click="download">
        <Download :size="18" /> {{ saving ? "Preparando PNG…" : "Descargar PNG" }}
      </button>
      <small>1080 × {{ story ? 1920 : 1350 }} px · Publicación manual en Instagram</small>
    </div>

    <div class="lg-poster-options">
      <div class="lg-poster-switch" role="group" aria-label="Plantilla">
        <button type="button" :aria-pressed="paper" @click="paper = true">La Guarida</button>
        <button type="button" :aria-pressed="!paper" @click="paper = false">Fantasía</button>
      </div>
      <label
        >Cargar una ficha
        <select v-model="source" @change="chooseItem">
          <option value="">Ejemplo de evento</option>
          <option v-for="(entry, index) in items" :key="index" :value="String(index)">
            {{ entry.title }} · {{ entry.subtitle }}
          </option>
        </select>
      </label>
      <div class="lg-poster-fields">
        <label>Etiqueta<input v-model="tag" maxlength="32" placeholder="Sorteo, novedad…" /></label>
        <label>Título<input v-model="item.title" maxlength="72" /></label>
      </div>
      <div class="lg-poster-fields">
        <label>Fecha<input v-model="imprint.date" maxlength="36" placeholder="Viernes 15 enero" /></label>
        <label>Horario<input v-model="imprint.hour" maxlength="30" placeholder="17:00 – 21:00" /></label>
      </div>
      <label
        >Precio o destacado<input v-model="imprint.price" maxlength="34" placeholder="Entrada libre"
      /></label>
      <label>Detalles<input v-model="item.subtitle" maxlength="110" /></label>
      <label v-if="paper">Línea final<input v-model="imprint.footer" maxlength="68" /></label>
      <div>
        <span>Fondo</span>
        <div class="lg-poster-art" role="group" aria-label="Ilustración de fondo">
          <button
            v-for="a in backgrounds"
            :key="a.src"
            type="button"
            :aria-pressed="item.image === a.src"
            :aria-label="a.label"
            :title="a.label"
            @click="background(a.src)"
          >
            <img :src="a.src" alt="" :style="{ objectPosition: getFocus(a.src) + '% center' }" />
            <Check v-if="a.src === item.image" :size="18" />
          </button>
          <button type="button" title="Subir imagen" aria-label="Subir imagen" @click="file?.click()">
            <ImagePlus :size="23" />
          </button>
        </div>
        <input ref="file" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="upload" />
      </div>
      <label v-if="canAdjust" class="lg-poster-position"
        >Encuadre<input v-model.number="focus" type="range" min="0" max="100"
      /></label>
      <div class="lg-poster-palette" role="group" aria-label="Color de los detalles">
        <button
          v-for="({ name, foil }, i) in paper ? paperTones : tones"
          :key="name"
          type="button"
          :aria-pressed="theme === i"
          @click="theme = i"
        >
          <i :style="{ backgroundColor: foil }" />{{ name }}
        </button>
      </div>
      <label>Pie de foto<textarea ref="copyBox" v-model="captionText" rows="5" maxlength="2200" /></label>
      <div class="lg-poster-actions">
        <button type="button" :disabled="!captionText.trim()" @click="copyCaption">
          <Copy :size="17" /> Copiar texto
        </button>
        <button
          type="button"
          class="lg-poster-return"
          @click="canvas?.parentElement?.scrollIntoView({ block: 'start' })"
        >
          Ver diseño
        </button>
        <button v-if="caption !== null" type="button" @click="caption = null">Restaurar texto</button>
      </div>
    </div>
  </section>
</template>
