import { MIN_ITEM_LEVEL_RANGE } from "./filters/min-item-level";

export const DEFAULT_ITEM_LEVEL_CAP = MIN_ITEM_LEVEL_RANGE.max;

const ITEM_LEVEL_CAPS: Readonly<Record<string, number>> = {
  // Labyrinth, Blight, Ritual, Ultimatum, and Contract: Heart of Glory rewards
  "Death's Door": 83,
  "Unyielding Flame": 83,
  Steelworm: 83,
  "The Scales of Justice": 83,
  "Winds of Change": 83,
  "Xirgil's Crank": 83,
  Breathstealer: 83,
  "Cowl of the Thermophile": 83,
  "Cowl of the Cryophile": 83,
  "Cowl of the Ceraunophile": 83,
  Sporeguard: 83,
  "The Stampede": 83,
  Stranglegasp: 83,
  Blackflame: 83,
  "Hand of the Fervent": 83,
  "Qotra's Regulator": 83,
  "Rotblood Promise": 83,
  "Survivor's Guilt": 83,
  "The Hateful Accuser": 83,
  "The Queller of Minds": 83,
  "The Selfish Shepherd": 83,
  "Waxen Soul": 83,
  Gamblesprint: 83,
  "Relic of the Pact": 83,
  "Temptation Step": 83,
  "The Fledgling": 83,

  // Contract: The Slaver King and Contract: Breaking the Unbreakable
  "Chains of Emancipation": 82,

  // Divination cards without an explicit item level
  "Oni-Goroshi": 80,
  "Maw of Mischief": 80,
};

export function getItemLevelCap(name: string): number {
  return ITEM_LEVEL_CAPS[name] ?? DEFAULT_ITEM_LEVEL_CAP;
}

export function getItemLevelDustMultiplier(itemLevelCap: number): number {
  return (itemLevelCap - 64) / 20;
}
