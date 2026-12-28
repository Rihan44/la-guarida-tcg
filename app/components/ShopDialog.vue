<script setup lang="ts">
import { X } from '@lucide/vue';
import { useShop } from '../lib/shop';
defineProps<{ label: string }>();
defineEmits(['close']);
const dialog = ref<HTMLDialogElement>(),
  shop = useShop();
let prev = '';
onMounted(() => {
  prev = document.body.style.overflow;
  dialog.value!.showModal();
  document.body.style.overflow = 'hidden';
});
onBeforeUnmount(() => {
  dialog.value?.close();
  document.body.style.overflow = prev;
});
</script>
<template>
  <dialog
    class="window"
    ref="dialog"
    :aria-label="label"
    @click.self="$emit('close')"
    @cancel.prevent="$emit('close')"
  >
    <div class="inner">
      <button aria-label="Cerrar" class="dismiss" @click="$emit('close')"><X :size="21" /></button><slot />
      <div v-if="shop.msg" role="status" class="toast">{{ shop.msg }}</div>
    </div>
  </dialog>
</template>
