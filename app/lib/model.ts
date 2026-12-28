export type Kind = "product" | "card" | "event" | "draw";
export type Item = {
  id: string;
  kind: Kind;
  title: string;
  image: string;
  game: string;
  description: string;
  price: number;
  stock: number;
  date: string;
  code: string;
  url: string;
  demo: boolean;
  winner?: string;
};
export type Member = {
  id: string;
  name: string;
  points: number;
  plan: string;
  history: { note: string; amount: number; date: string }[];
};
export type Order = {
  id: string;
  member: string;
  status: string;
  date: string;
  lines: { id: string; title: string; price: number; qty: number }[];
  total: number;
  demo: boolean;
};
export type State = {
  items: Item[];
  me: Member | null;
  members: Member[];
  orders: Order[];
  participants: Record<string, string[]>;
  admin: boolean;
  signed: boolean;
};
export type Act = (
  action: string,
  payload: Record<string, unknown>,
  message?: string,
) => Promise<boolean>;
export const games = [
  "Magic",
  "Pokémon",
  "One Piece",
  "Riftbound",
  "Lorcana",
  "Yu-Gi-Oh!",
  "Accesorios",
  "Otros",
];
export const price = (v: number) => v.toFixed(2).replace(".", ",") + " €";
export const dateText = (d: string) =>
  d
    ? new Date(d).toLocaleDateString("es-ES", {
        day: "numeric",
        month: "long",
      }) +
      " · " +
      d.slice(11, 16) +
      " h"
    : "";
export const picture = (name: string) => "/art/" + name + ".webp";
export const newItem = (kind: Kind): Item => ({
  kind,
  id: "",
  title: "",
  game: "Magic",
  description: "",
  demo: false,
  stock: kind === "event" ? 32 : 1,
  price: 0,
  image: picture(
    kind === "draw"
      ? "loot"
      : kind === "product"
        ? "box"
        : kind === "card"
          ? "magic"
          : "magic",
  ),
  date: "",
  code: "",
  url: "",
});
export const market = (game: string) =>
  "https://www.cardmarket.com/es/" +
  ({ Pokémon: "Pokemon", "One Piece": "OnePiece", "Yu-Gi-Oh!": "YuGiOh" }[
    game
  ] || game) +
  "/Users/LaGuarida/Offers/Singles";
export const madridNow = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Madrid",
    dateStyle: "short",
    timeStyle: "short",
  })
    .format(new Date())
    .replace(" ", "T");
export const plans = ["Aventurero", "Guardián"];
export const isJoined = (s: State, i: Item) =>
  !!s.me && !!s.participants[i.id]?.includes(s.me.name);
