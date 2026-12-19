// Each invented café's building and paint (D65). The cafés on the boards look as the boards draw
// them (design/source/gen.js, LOOK; design/canvas/CafeIcon.dc.html); the rest are picked so no two
// cafés in one neighbourhood share both, as the team does when it adds a café (board 4.1).
import type { CafeLook } from '../../lib/cafeIcon';

export const LOOKS: Record<string, CafeLook> = {
  // Gulberg III, on the Explore map (boards 5.1 to 5.11).
  'grove-coffee': { building: 'cornerShop', paint: 'bottle' },
  juniper: { building: 'roundCafe', paint: 'mustard' },
  lantern: { building: 'cottage', paint: 'brick' },
  saltbox: { building: 'kiosk', paint: 'denim' },
  nightjar: { building: 'coffeeVan', paint: 'denim' },
  oakline: { building: 'roofTerrace', paint: 'cream' },
  fernhouse: { building: 'gardenCafe', paint: 'brick' },
  tiller: { building: 'pavementCafe', paint: 'olive' },
  sable: { building: 'cornerShop', paint: 'mustard' },
  marigold: { building: 'gardenCafe', paint: 'cream' },
  // Model Town (board 3.9 draws Ferrow).
  ferrow: { building: 'pavementCafe', paint: 'brick' },
  // A chain's cafés share one look, as they share one card.
  'lantern-model-town': { building: 'cottage', paint: 'brick' },
  // Gulberg II, Model Town and DHA Phase 5: in lists and search, not on the boards' map.
  larkspur: { building: 'roofTerrace', paint: 'olive' },
  copperleaf: { building: 'kiosk', paint: 'brick' },
  halfmoon: { building: 'roundCafe', paint: 'denim' },
  pebblestone: { building: 'cottage', paint: 'bottle' },
  thistle: { building: 'gardenCafe', paint: 'mustard' },
  brambling: { building: 'cornerShop', paint: 'cream' },
  dovecote: { building: 'coffeeVan', paint: 'olive' },
  kestrel: { building: 'pavementCafe', paint: 'denim' },
  tidewater: { building: 'roundCafe', paint: 'bottle' },
  wrenfield: { building: 'kiosk', paint: 'mustard' },
  // Garden Town, Cantt and Johar Town (N8): the neighbourhoods challenge's other places.
  'kiln-house': { building: 'cottage', paint: 'cream' },
  quince: { building: 'roofTerrace', paint: 'mustard' },
  owlet: { building: 'coffeeVan', paint: 'brick' },
  bramblegate: { building: 'gardenCafe', paint: 'olive' },
  cinderwick: { building: 'roundCafe', paint: 'cream' },
  hollyhock: { building: 'pavementCafe', paint: 'bottle' },
};

/** A café's look from the table; every invented café is in it. */
export function lookOf(id: string): CafeLook {
  const look = LOOKS[id];
  if (!look) throw new Error(`No look for the invented café ${id}`);
  return look;
}
