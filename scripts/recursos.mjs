// En una copia pública faltarán algunos recursos reservados al paquete privado.
// Esta rutina cubre los espacios vacíos y nunca reemplaza originales.
import { existsSync, copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../public/', import.meta.url));
const copy = (from, to) => {
  if (!existsSync(root + to)) copyFileSync(root + from, root + to);
};
mkdirSync(root + 'cartas', { recursive: true });
for (const name of ['eelektross', 'lotus', 'shirahoshi', 'masteryi', 'mirrorwing', 'flooded', 'rebuff'])
  copy('art/magic.webp', 'cartas/' + name + '.webp');
for (const name of ['hobbit', 'hobbit3', 'hobbit6', 'hobbit10', 'hobbit-caja'])
  copy('art/pack.webp', 'art/' + name + '.webp');
copy('art/wood.webp', 'art/local.webp');
if (!existsSync(root + 'favicon.svg'))
  writeFileSync(
    root + 'favicon.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 88"><path fill="#253b2d" stroke="#ddba78" stroke-width="3" d="M3 5L35 2L67 5V48Q67 70 35 86Q3 70 3 48Z"/><text x="35" y="52" fill="#ffda8b" text-anchor="middle" font-family="serif" font-size="26">LG</text></svg>',
  );
