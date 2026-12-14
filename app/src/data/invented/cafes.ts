// Invented cafés from the design canvas. Never add a real Lahore business.
import type { Cafe } from '../types';

function cafe(id: string, name: string, shortName: string, area: string): Cafe {
  return { id, name, shortName, area, city: 'Lahore' };
}

export const groveCoffee = cafe('grove-coffee', 'Grove Coffee', 'Grove', 'Gulberg III');
export const lantern = cafe('lantern', 'Lantern', 'Lantern', 'Gulberg III');
export const oakline = cafe('oakline', 'Oakline', 'Oakline', 'Gulberg III');
export const ferrow = cafe('ferrow', 'Ferrow', 'Ferrow', 'Model Town');
export const juniper = cafe('juniper', 'Juniper', 'Juniper', 'Gulberg III');
