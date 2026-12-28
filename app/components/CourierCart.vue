<script setup lang="ts">
import { useId } from "vue";

// Se representa un hito confirmado, nunca una posición GPS ni un plazo ficticio.
defineProps<{ step: 0 | 1 | 2 }>();
const id = useId();
const trees = [
  [-4, 116, 1.7],
  [13, 118, 1.3],
  [26, 121, 0.9],
  [89, 113, 1.1],
  [111, 114, 1.5],
  [127, 114, 0.9],
  [145, 111, 0.66],
  [161, 111, 0.8],
  [396, 114, 0.92],
  [419, 116, 1.54],
  [437, 118, 1.16],
  [525, 114, 0.97],
  [548, 123, 1.86],
  [561, 118, 1.31],
];
</script>

<template>
  <svg
    class="journey"
    viewBox="0 0 560 170"
    aria-hidden="true"
    focusable="false"
    stroke="#382616"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <defs>
      <linearGradient :id="id + '-sky'" x2="0" y2="1">
        <stop stop-color="#96b9af" />
        <stop offset=".7" stop-color="#fff1bc" />
      </linearGradient>
      <g :id="id + '-pine'" stroke="#324832" stroke-width="1.5">
        <path d="M0 0v-12" stroke-width="4" />
        <path d="M0-51-9-31l5-2-9 13 7-2-11 17L0-10 15-6 7-21l5 2-8-14 5 3Z" fill="#466041" />
        <path d="M0-46-5-34l5-4-9 14 9-5-11 18L0-15Z" fill="#839152" stroke="none" />
      </g>
    </defs>

    <!-- El valle, con la torre de guardia y la casa al otro lado. -->
    <path :fill="'url(#' + id + '-sky)'" d="M0 0H560V170H0Z" stroke="none" />
    <circle cx="349" cy="50" r="32" fill="#fadb87" stroke="#dfa955" />
    <g fill="#fff5ce" stroke="#6b6549" stroke-width="1.3">
      <path d="M81 36q5-4 14-4c1-8 14-9 17-3 3-17 33-18 37 0q11-5 15 3l14 4Z" />
      <path d="M292 39q6-5 14-5 6-10 15-3 7-13 18 2 7-2 15 6Z" />
      <path d="M410 25l11-3q4-9 13-4 12-24 26 1 11-2 14 4l10 2Z" />
    </g>
    <g stroke="#536654" stroke-width="1.5">
      <path
        fill="#9caf91"
        d="M0 76l33-14 59 14 59-31 45 32 70-35 42 19 24-7 12 4 41-28 59 42 46-22 70 28v49H0Z"
      />
      <path fill="#fff1ce" d="m349 55 36-25 34 24-20-8 5 10-19-14-13 11 2-9Z" />
      <path
        fill="#789484"
        d="m56 107 57-49 14 8 18-11 20 9 53-45 24 24 16 6 20 28 25-18 18 6 14-4 26 16 51-24 47 43 40 14H56Z"
      />
      <path
        fill="#d9dcb4"
        d="m125 107 93-88-22 39 5 5-31 43ZM203 102l25-48 12 11 4 12 7-11 25 36Z"
        stroke="none"
      />
      <path fill="#fff1d2" d="m169 61 49-42 24 24 16 6 10 16-20-11 3 10-19-20-1 12-13-19-17 20 1-10Z" />
      <path
        fill="none"
        d="M222 50l-5 15-9 9m15-14-9 14m44-11 3 12m-90-1 20-9-14 14m-33-19-14 9 7 3-19 10m286-20-9 12m16-13 8 11"
      />
    </g>
    <path d="M0 98q54-50 144-12t132 7q51-32 112-14t100-7l72 19v41H0Z" fill="#627e48" stroke="#3b5136" />
    <path d="M0 101q87-14 191 1t154-3q112-31 215 5v45H0Z" fill="#b9b462" stroke="#515c37" />
    <path
      d="M154 101q41 3 78 13m121-10q36-12 105-13M300 18l7 3 6-5m-31 9 5 3 4-5m-11-9 5 3 4-6"
      fill="none"
      stroke="#42543e"
    />

    <g transform="translate(24 9)" fill="#dac293">
      <path d="M30 35V0" />
      <path d="M30 1Q42-3 56 5q-15-1-26 6Z" fill="#ad3021" />
      <path d="M14 37h30v65H14Z" />
      <path d="m8 39 22-27 21 27Z" fill="#862f25" />
      <path d="M16 33h14l1-15-7 10Z" fill="#c66b43" stroke="none" />
      <path d="M10 40h40v5H10z" />
      <path d="M-1 97V59h15v11h32V59h13v44H-1Z" />
      <path d="M-5 60V49h6v5h5v-5h6v5h5v-5h4v11Zm44 0V49h6v5h5v-5h6v5h5v-5h5v11Z" />
      <path d="M21 103V90a8 8 0 0 1 16 0v13M28 58v-7h4v7Zm-22 17v-6h3v6Zm44 0v-6h3v6Z" fill="#432b1b" />
      <path d="M30 92v11M1 82h7m30-6h5M21 61h5M43 98h7" fill="none" />
    </g>
    <g transform="translate(449 55)">
      <path d="M1 58V26L21 6h45l17 19v33Z" fill="#f0d496" />
      <path d="M58 14V0h9v17" fill="#a96c45" />
      <path d="m21 5 22 22h45L67 5Z" fill="#962e1f" />
      <path d="M36 16h40M47 22h33" stroke="#e37c4a" />
      <path d="M-3 28 21 4l23 24" fill="none" stroke-width="5" />
      <path d="M2 32H82M21 6v26m-16 0 17-11 16 11m3-4v30M1 58h81" fill="none" stroke-width="3.2" />
      <path d="M14 58V44a7 7 0 0 1 14 0v14Z" fill="#71472f" />
      <path d="M51 37h19v12H51Zm10 0v12m-10-6h19" fill="#ffb238" />
    </g>
    <use
      v-for="([x, y, s], i) in trees"
      :key="i"
      :href="'#' + id + '-pine'"
      :transform="`translate(${x} ${y}) scale(${s})`"
    />
    <path d="M0 123C190 102 302 133 560 116V170H0Z" fill="#e5b977" stroke="#705837" />
    <path
      d="M0 130q116-12 194-4m79 8q156-6 221-2m-302 15 20-1m54 8h41m-250-8 33-2m395 0 26 1M150 123h12"
      fill="none"
      stroke="#ae7846"
    />
    <path d="M0 140q82 4 133 18t105 12H0Zm560-1q-67 1-145 23l-62 8h207Z" fill="#8a923e" stroke="#34492e" />
    <path
      d="M0 134q25 12 53 17l-13-15 33 18-2-9 14 11 37 14H0Zm560 1-38 11 4-11-22 16-21 7 5-16-18 19-28 9h118Z"
      fill="#4c6337"
      stroke="#3a4b29"
    />

    <!-- La caravana ocupa un tramo diferente para cada hito. -->
    <g
      :key="step"
      class="caravan"
      :class="{ moving: step > 0 }"
      :style="{ '--distance': step * 169 + 'px', '--angle': step * 648 + 'deg' }"
    >
      <g transform="translate(17 49) scale(.9)" stroke="#2f2015" stroke-width="2.4">
        <ellipse cx="104" cy="106" rx="102" ry="5" stroke="none" fill="#552e18" opacity=".34" />
        <!-- Patas del lado opuesto, cola y arnés -->
        <g class="leg rear far">
          <path d="M130 67l7 13-4 21h7l4-22-5-13Z" fill="#60361f" />
          <path d="M132 101h9l2 5h-12Z" fill="#2f211a" />
        </g>
        <g class="leg fore far">
          <path d="M161 67l12 13 9 18 6-1-8-21-9-14Z" fill="#60361f" />
          <path d="M181 97l7-2 4 6-9 1Z" fill="#2f211a" />
        </g>
        <path d="M125 49c-23-8-13 25-31 22 11 10 20 1 23-5 0 7 4 7 4 7-5-9 13-13 4-24Z" fill="#382520" />
        <path d="M89 78l68-17" stroke-width="6" />
        <path d="M89 78l68-17" stroke="#bc7542" stroke-width="2" />

        <!-- Caballo alazán -->
        <path
          fill="#b46636"
          d="M131 48q15 4 28 2 6-7 12-21t22-6l12 16q5 9-7 9l-13-8-6 22q-2 10-12 14q-13 3-28-4-15 8-20-4-6-21 12-20Z"
        />
        <path
          d="M125 59q-4 9 3 14l11-5q13 6 20 3l7-10q-1 11-6 14-6 3-21-2q-15 7-20-4-1-7 6-10Z"
          fill="#884121"
          stroke="none"
        />
        <path
          d="M180 31q-10 8-11 24l-10-5q8-10 9-19 3-12 16-12l-1-8 7 7 6-4-2 10q-7 2-14 7Z"
          fill="#40291e"
        />
        <path d="m170 42-7 11 4 3-9 1m17-35-9 4m9-1-12 10" fill="none" />
        <path d="M194 26l10 13-5 5-11-14Z" fill="#fbddad" stroke="none" />
        <path d="m201 35-8 9q13 10 13-3Z" fill="#382a20" />
        <g class="leg rear">
          <path d="M122 68l-1 13-5 19 7 1 6-18 10-12" fill="#a5522c" />
          <path d="M115 100l9 1v5h-12Z" fill="#382a20" />
        </g>
        <g class="leg fore">
          <path d="M167 74l-2 11 2 16h-7l-4-16 2-13" fill="#b46636" />
          <path d="M159 100l9-1 4 7h-13Z" fill="#382a20" />
        </g>
        <path d="m182 26 7 16m-30 6 14 15m-38-11-3 16" stroke="#432e22" stroke-width="5" />
        <path d="m159 48 14 15" stroke="#f1c268" stroke-width="1.8" />
        <circle cx="189.5" cy="29" r="1.8" fill="#301f17" stroke="none" />
        <circle cx="184" cy="33" r="3" fill="#d5aa5e" />
        <path d="m166 58-38 12-55 7" fill="none" stroke-width="4" />

        <g class="bed">
          <!-- Cajas de madera y paquetes atados con cuerda -->
          <path d="M4 35h34v31H4Z" fill="#c08040" />
          <path d="m5 39 31 24M34 39 5 63M8 36v29m26-29v29" stroke="#5b3521" />
          <path d="M33 31h30v29H33Z" fill="#f0b666" />
          <path d="M34 42h27M48 32v26" stroke="#8f3022" stroke-width="4" />
          <path d="M11 17h27v18H11Z" fill="#e8c384" />
          <path d="M11 24h27m-13-6v15" />
          <path d="M25 17q-16-8-6-9 3 0 6 9 5-10 8-7 5 5-8 7Z" fill="#b13720" />
          <!-- El mercader con capa verde, botas y riendas -->
          <path d="M71 27Q55 29 52 47l-8 15 28 1 14-21Z" fill="#234533" />
          <path d="M68 43q12 4 22 4l11 22-8 3-12-15H66Z" fill="#85421d" />
          <path d="M87 64l9-4 10 9 8 2-1 5H98Z" fill="#493020" />
          <path d="M74 24q-9 2-14 10l-4 19 21-4 5-16 9 8 13-4-3-7-10 2-8-10Z" fill="#41724a" />
          <path d="M64 37l10 4 8-6m-20 1 11-4" fill="none" />
          <path d="M74 10h11l1 7 4 4-4 1q-2 11-10 4l-5-6Z" fill="#e59c62" />
          <path d="M55 27q9-4 8-11C62 3 79-2 88 11q-9-1-12 5l1 8 6 5-18 1Z" fill="#375d3e" />
          <path d="M69 4q6-5 13 0M63 22l6-9" stroke="#a9ac64" />
          <path d="M73 24q-12 5-28 0l11 8-7 4q15 1 28-8Z" fill="#a93520" />
          <path d="M82 16v1" />
          <path d="M104 35q33 28 80-2M101 35q22 11 66 8" stroke-width="1.8" fill="none" />
          <circle cx="104" cy="35" r="4" fill="#f0b47c" />
          <!-- Chasis -->
          <path d="M0 57h88l-5 26H7Z" fill="#95522f" />
          <path d="M3 68h82M6 76h78" />
          <path d="M0 55h91v6H0ZM8 61h6v21H8Zm33 0h6v21h-6Zm33 0h6v21h-6Z" fill="#d4994d" />
        </g>
        <g v-for="x in [21, 72]" :key="x" :transform="`translate(${x} 89)`">
          <circle r="17" fill="#63371e" stroke-width="2.7" />
          <circle r="13.5" fill="#d59452" />
          <circle r="12" fill="#4a2d1f" />
          <g class="spokes" stroke="#dc9850" stroke-width="2.7">
            <path d="M0-12V12M-12 0H12M-8-8 8 8M-8 8 8-8" />
          </g>
          <circle r="4" fill="#e1ae61" stroke-width="2.4" />
        </g>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.journey {
  display: block;
  width: 100%;
  height: auto;
  border: 1px solid #6b4828;
  border-radius: 0.4rem;
}
.leg.rear {
  transform-origin: 130px 70px;
}
.leg.fore {
  transform-origin: 163px 71px;
}
.caravan {
  transform: translateX(var(--distance));
}
@media (prefers-reduced-motion: no-preference) {
  .moving {
    animation: depart 1.65s cubic-bezier(0.44, 0.05, 0.22, 0.98) both;
  }
  .moving .leg {
    animation: trot 0.5s ease-in-out 3;
  }
  .moving .leg.fore:not(.far),
  .moving .leg.rear.far {
    animation-direction: reverse;
  }
  .moving .bed {
    animation: bump 0.25s ease-in-out 6;
  }
  .moving .spokes {
    animation: turn 1.65s cubic-bezier(0.44, 0.05, 0.22, 0.98) both;
  }
  .moving,
  .moving .leg,
  .moving .bed,
  .moving .spokes {
    animation-delay: 0.3s;
  }
}
@keyframes depart {
  from {
    transform: translateX(0);
  }
}
@keyframes bump {
  50% {
    transform: translateY(-1.5px);
  }
}
@keyframes trot {
  25% {
    transform: rotate(17deg);
  }
  75% {
    transform: rotate(-17deg);
  }
}
@keyframes turn {
  to {
    transform: rotate(var(--angle));
  }
}
</style>
