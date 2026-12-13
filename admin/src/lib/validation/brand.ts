// Brand form rules. They match the checks on public.brands (M2a) and D23.

import {
  failed,
  requiredText,
  text,
  wholeNumber,
  type FieldErrors,
  type FormSource,
  type Parsed,
} from './form';

export const BRAND_LIMITS = {
  nameMax: 80,
  rewardTextMax: 80,
  cardSlotsMin: 6,
  cardSlotsMax: 12,
  maxDrinksMin: 1,
  maxDrinksMax: 20,
} as const;

export type BrandInput = {
  name: string;
  card_slots: number;
  reward_text: string;
  max_drinks_per_scan: number;
};

export function parseBrandForm(form: FormSource): Parsed<BrandInput> {
  const errors: FieldErrors = {};
  const L = BRAND_LIMITS;

  const name = text(form, 'name');
  const nameError = requiredText(name, 'a name', L.nameMax);
  if (nameError) errors.name = nameError;

  const slots = wholeNumber(text(form, 'card_slots'));
  if (slots === null || slots < L.cardSlotsMin || slots > L.cardSlotsMax) {
    errors.card_slots = `Card slots must be a whole number from ${L.cardSlotsMin} to ${L.cardSlotsMax}.`;
  }

  const rewardText = text(form, 'reward_text');
  const rewardError = requiredText(rewardText, 'the reward text', L.rewardTextMax);
  if (rewardError) errors.reward_text = rewardError;

  const maxDrinksRaw = text(form, 'max_drinks_per_scan');
  const maxDrinks = maxDrinksRaw === '' ? L.maxDrinksMax : wholeNumber(maxDrinksRaw);
  if (maxDrinks === null || maxDrinks < L.maxDrinksMin || maxDrinks > L.maxDrinksMax) {
    errors.max_drinks_per_scan = `Max drinks per scan must be a whole number from ${L.maxDrinksMin} to ${L.maxDrinksMax}.`;
  }

  if (failed(errors) || slots === null || maxDrinks === null) return { ok: false, errors };
  return {
    ok: true,
    data: { name, card_slots: slots, reward_text: rewardText, max_drinks_per_scan: maxDrinks },
  };
}
