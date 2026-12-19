import { addVat, splitIncludingVat, taxRates } from './tax';

describe('VAT', () => {
  it('splits a VAT-inclusive total', () => expect(splitIncludingVat(1140)).toEqual({ subtotal: 1000, vat: 140, total: 1140 }));
  it('adds VAT on top of a subtotal', () => expect(addVat(1000)).toEqual({ subtotal: 1000, vat: 140, total: 1140 }));
  it('subtotal + vat always equals the total', () => {
    for (let total = 1; total <= 20000; total++) {
      const s = splitIncludingVat(total);
      expect(s.subtotal + s.vat).toBe(total);
    }
  });
  it('publishes 14% VAT', () => expect(taxRates().rates[0].percent).toBe(14));
});
