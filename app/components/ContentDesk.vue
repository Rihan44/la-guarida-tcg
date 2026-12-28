<script setup lang="ts">
import { useShop } from '../lib/shop';
import type { Site, Page, Activity } from '../lib/types';
import { madridNow, dateText } from '../lib/model';
const props = defineProps<{ section: string }>();
const shop = useShop();
const data = ref<Site>(),
  page = ref<Page>(),
  act = ref<Activity>(),
  isNew = ref(false),
  converting = ref(false);
const kind = props.section === 'Eventos' ? 'event' : 'draw';
const artwork = ['magic', 'pokemon', 'modern', 'loot', 'dragon', 'nauctis', 'precon', 'hero'];
const copy = (): Site => JSON.parse(JSON.stringify(shop.site));
function edit(p?: Page) {
  data.value = copy();
  isNew.value = !p;
  page.value = p
    ? data.value.pages.find((n) => n.slug === p.slug)
    : { title: '', body: '', slug: '', kind: 'text', enabled: false, photos: [] };
  if (!p) data.value.pages.push(page.value!);
}
function editEvent(a?: Activity) {
  data.value = copy();
  act.value = a
    ? data.value.activities.find((n) => n.id === a.id)
    : {
        id: crypto.randomUUID(),
        title: '',
        description: '',
        date: '',
        game: 'Magic',
        kind,
        image: kind === 'event' ? '/art/magic.webp' : '/art/loot.webp',
        stock: kind === 'event' ? 32 : 100,
        price: 0,
        code: '',
      };
  if (!a) data.value.activities.push(act.value!);
}
async function save() {
  if (converting.value || !data.value) return;
  const slugs = data.value.pages.map((p) => p.slug);
  if (
    slugs.some((s) =>
      [
        'inicio',
        'admin',
        'pago',
        'pedidos',
        'cuenta',
        'buscar',
        'mantenimiento',
        'constructor',
        'prototype',
      ].includes(s),
    ) ||
    new Set(slugs).size !== slugs.length
  )
    return shop.notify('Elige otra ruta. Esa ya está reservada.');
  if (new Blob([JSON.stringify(data.value)]).size > 1950000)
    return shop.notify('Demasiadas imágenes. Retira alguna para guardar.');
  if (await shop.save('save', data.value)) {
    act.value = undefined;
    page.value = undefined;
    data.value = undefined;
  }
}
async function photo(e: Event) {
  const input = e.target as HTMLInputElement,
    f = input.files?.[0],
    target = page.value;
  input.value = '';
  if (!f || !target) return;
  if (
    f.size > 5_000_000 ||
    !['image/jpeg', 'image/webp', 'image/png'].includes(f.type) ||
    target.photos.length >= 12
  )
    return shop.notify('Usa JPG, WebP o PNG de hasta 5 MB. Máximo 12 fotos.');
  converting.value = true;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(f);
    if (bitmap.height * bitmap.width > 24000000) throw Error();
    const canvas = document.createElement('canvas'),
      scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let src = canvas.toDataURL('image/webp', 0.78);
    if (src.length > 250000) src = canvas.toDataURL('image/webp', 0.5);
    if (!src.startsWith('data:image/webp') || src.length > 250000) throw Error();
    target.photos.push({ src, alt: '' });
  } catch {
    shop.notify('No se pudo convertir la imagen. Prueba otra más pequeña.');
  } finally {
    bitmap?.close();
    converting.value = false;
  }
}
</script>
<template>
  <div class="adm-tools">
    <h2>{{ section }}</h2>
    <button class="adm-btn adm-primary" @click="section === 'Páginas' ? edit() : editEvent()">
      {{ section === 'Páginas' ? 'Nueva página' : kind === 'event' ? 'Nuevo evento' : 'Nuevo sorteo' }}
    </button>
  </div>
  <form v-if="page" class="desk-box form-grid" @submit.prevent="save">
    <label
      >Título<input v-model.trim="page.title" required maxlength="60" :disabled="page.kind === 'fixed'"
    /></label>
    <label
      >Ruta tras #<input
        v-model.trim="page.slug"
        pattern="[a-z][a-z0-9\-]{1,39}"
        placeholder="torneo-de-invierno"
        required
        :disabled="!isNew"
    /></label>
    <label v-if="page.kind !== 'fixed'"
      >Plantilla<select v-model="page.kind" :disabled="!isNew">
        <option value="text">Pergamino</option>
        <option value="gallery">Galería de fotos</option>
        <option value="inbox">Buzón</option>
      </select></label
    >
    <label class="tick"><input type="checkbox" v-model="page.enabled" /> Visible en la web</label>
    <label class="wide" v-if="page.kind !== 'fixed'"
      >Texto de la página<textarea v-model="page.body" rows="4" maxlength="8000" />
    </label>
    <template v-if="page.kind === 'gallery'">
      <label class="wide"
        >Foto con permiso de publicación<input
          type="file"
          accept="image/jpeg,image/webp,image/png"
          :disabled="converting"
          @change="photo"
      /></label>
      <div v-for="(p, i) in page.photos" :key="i" class="stack">
        <img :src="p.src" :alt="p.alt" width="160" /><label
          >Descripción<input v-model.trim="p.alt" required maxlength="180" /></label
        ><button class="adm-btn" type="button" @click="page.photos.splice(i, 1)">Quitar foto</button>
      </div>
    </template>
    <div class="actions wide">
      <button class="adm-btn adm-primary" :disabled="shop.busy || converting">Guardar página</button
      ><button type="button" class="adm-btn" @click="page = undefined">Cancelar</button>
    </div>
  </form>
  <template v-if="section === 'Páginas'"
    ><div class="desk-row" v-for="p in shop.site.pages" :key="p.slug">
      <div>
        <b>{{ p.title }}</b
        ><small>{{ p.enabled ? 'Visible' : 'Oculta' }} · #{{ p.slug }}</small>
      </div>
      <button class="adm-btn" :aria-label="'Editar ' + p.title" @click="edit(p)">Editar</button>
    </div></template
  >
  <template v-else>
    <form v-if="act" class="desk-box form-grid" @submit.prevent="save">
      <label>Título<input v-model.trim="act.title" required minlength="2" maxlength="110" /></label>
      <label>Juego<input v-model.trim="act.game" maxlength="60" required /></label>
      <label
        >{{ kind === 'event' ? 'Inicio' : 'Cierre' }} · Hora de Madrid<input
          type="datetime-local"
          v-model="act.date"
          required
      /></label>
      <label>Plazas<input type="number" v-model.number="act.stock" min="1" max="5000" required /></label>
      <label v-if="kind === 'event'"
        >Entrada en euros<input
          type="number"
          min="0"
          max="9000"
          step=".01"
          v-model.number="act.price"
          required
      /></label>
      <label v-if="kind === 'event'"
        >Código de Companion<input v-model.trim="act.code" maxlength="40"
      /></label>
      <label
        >Ilustración<select v-model="act.image">
          <option v-for="x in artwork" :key="x" :value="'/art/' + x + '.webp'">{{ x }}</option>
        </select></label
      >
      <label class="wide">Descripción<textarea v-model.trim="act.description" maxlength="3000" /></label>
      <div class="actions wide">
        <button class="adm-btn adm-primary" :disabled="shop.busy">Guardar</button
        ><button class="adm-btn" type="button" @click="act = undefined">Cancelar</button>
      </div>
    </form>
    <div v-for="a in shop.site.activities.filter((a) => a.kind === kind)" :key="a.id" class="desk-row">
      <div>
        <b>{{ a.title }}</b
        ><small
          >{{ dateText(a.date) }} · {{ shop.c.counts[a.id] || 0 }} / {{ a.stock }}
          {{ a.winner ? '· Ganador ' + a.winner : '' }}</small
        >
      </div>
      <button
        v-if="a.kind === 'draw' && !a.winner"
        class="adm-btn"
        :disabled="!shop.c.counts[a.id] || (!shop.demo && a.date > madridNow()) || shop.busy"
        @click="shop.save('draw', { id: a.id })"
      >
        Elegir ganador
      </button>
      <button v-if="!a.winner" class="adm-btn" @click="editEvent(a)">Editar</button>
    </div>
  </template>
</template>
