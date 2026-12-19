export const VAT_PERCENT = 14;

/** A price that already includes VAT (what the customer paid) split into subtotal + VAT. subtotal + vat === total. */
export function splitIncludingVat(total: number) {
  const subtotal = Math.round(total / (1 + VAT_PERCENT / 100));
  return { subtotal, vat: total - subtotal, total };
}

/** A price before VAT with VAT added on top. subtotal + vat === total. */
export function addVat(subtotal: number) {
  const vat = Math.round((subtotal * VAT_PERCENT) / 100);
  return { subtotal, vat, total: subtotal + vat };
}

export const taxRates = () => ({
  currency: 'EGP',
  pricesIncludeVat: true,
  rates: [{ code: 'VAT', name: 'Value added tax', percent: VAT_PERCENT, appliesTo: 'Car rental payments and additional charges' }],
});
