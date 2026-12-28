-- Ficticio. Ejecutar solo en desarrollo y pruebas.
insert into shop.products (sku,name,price,stock,shipping,card) values
 ('hobbit','El Hobbit · 3 sobres',1499,10,495,false),
 ('box','Caja de Entrenador Élite',5495,10,695,false),
 ('pack','Final Fantasy · Sobre de juego',795,10,495,false),
 ('deck','Caja para mazo · Dragón',1895,10,495,false),
 ('dice','Dados de rol · Amatista',995,10,495,false),
 ('hb0','El Hobbit · 6 sobres',2899,10,495,false),
 ('hb1','El Hobbit · 10 sobres',4699,10,495,false),
 ('hb2','El Hobbit · Caja de sobres',13999,10,695,false),
 ('eelektross','Mega Eelektross ex',890,1,150,true),
 ('lotus','Lotus Cobra',700,4,150,true),
 ('shirahoshi','Shirahoshi',200,3,150,true),
 ('masteryi','Master Yi, Tempered',341,2,150,true),
 ('mirrorwing','Mirrorwing Dragon',39,2,150,true),
 ('flooded','Playa anegada',3200,2,150,true),
 ('rebuff','Rechazar a los malvados',538,3,150,true)
on conflict(sku) do nothing;
insert into shop.coupons (code,percent,"limit") values ('GUARIDA10',10,100)
on conflict(code) do nothing;

-- Actividades de prueba generadas por scripts/seed-activities.ts
-- Solo se cargan al inicializar un CMS nuevo. Se conservan las ediciones posteriores.
update shop.site set version=version+1,activities='
[
  {
    "id": "magic",
    "kind": "event",
    "title": "Commander Party",
    "description": "Trae tu mazo de Commander para jugar en mesa multijugador. De 17:00 a 21:00 en La Guarida. Consulta el precio y las plazas con la tienda.",
    "game": "Magic",
    "date": "2027-01-15T17:00",
    "stock": 40,
    "price": 0,
    "code": "",
    "image": "/art/magic.webp"
  },
  {
    "id": "pokemon",
    "kind": "event",
    "title": "Liga Pokémon",
    "description": "Tarde de liga para entrenadores de todos los niveles. Trae tu baraja y juega varias rondas. Incluye un sobre de premio.",
    "game": "Pokémon",
    "date": "2027-01-17T17:00",
    "stock": 32,
    "price": 3,
    "code": "",
    "image": "/art/pokemon.webp"
  },
  {
    "id": "nauctis",
    "kind": "event",
    "title": "Presentación de Nauctis",
    "description": "Fin de semana de presentación. La entrada incluye bebida y sorteos, con un sobre por ronda ganada. Confirma la sesión y el aforo con la tienda.",
    "game": "Magic",
    "date": "2027-01-29T16:30",
    "stock": 32,
    "price": 32,
    "code": "",
    "image": "/art/nauctis.webp"
  },
  {
    "id": "modern",
    "kind": "event",
    "title": "Torneo Modern",
    "description": "Torneo de formato Modern. Prepara tu lista antes del inicio de la primera ronda.",
    "game": "Magic",
    "date": "2027-01-30T10:30",
    "stock": 24,
    "price": 10,
    "code": "",
    "image": "/art/modern.webp"
  },
  {
    "id": "precon",
    "kind": "event",
    "title": "Duelo de preconstruidos",
    "description": "Juega con un mazo preconstruido sin modificar. Habrá sorteo de sobres al final de las rondas.",
    "game": "Magic",
    "date": "2027-01-31T17:00",
    "stock": 16,
    "price": 6,
    "code": "",
    "image": "/art/precon.webp"
  },
  {
    "id": "cofre",
    "kind": "draw",
    "title": "El cofre de La Guarida",
    "description": "Un lote de tres sobres de El Hobbit para un miembro del club. Participación gratuita. Una entrada por persona. Recogida en tienda.",
    "game": "Magic",
    "date": "2027-01-31T20:30",
    "stock": 100,
    "price": 0,
    "code": "",
    "image": "/art/loot.webp"
  }
]
'::jsonb
where singleton and version=1 and activities='[]'::jsonb;
