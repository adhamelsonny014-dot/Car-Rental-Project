// SSG: the same text for every visitor and it only changes with a new release, so it is built once.
export const dynamic = 'force-static';
export const metadata = { title: 'Payments FAQ' };

const FAQ: [string, string][] = [
  ['When am I charged?', 'When you create a booking, the rental total is requested from your payment provider. It is shown as pending until the provider confirms it, usually within a few seconds.'],
  ['When is my booking confirmed?', 'As soon as the payment is captured. If the payment fails, the booking stays pending and you can pay again.'],
  ['What is the deposit policy?', 'The amount charged at booking is held against your rental. Extra charges (add-ons, fines, damage deductibles) are billed separately, each with its own invoice.'],
  ['How do refunds work?', 'Cancelling a confirmed booking asks the provider for a refund to the original card. The payment shows "refunded" once the provider confirms it.'],
  ['Do I get an invoice?', 'Yes. Every captured payment gets an invoice with the VAT breakdown, under Dashboard, Payments & invoices.'],
  ['What currency and VAT apply?', 'All amounts are in Egyptian pounds (EGP) and include 14% VAT. See the current tax rates page for the live rate.'],
];

export default function PaymentsFaqPage() {
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-3xl font-semibold">Payments, deposits and refunds</h1>
      {FAQ.map(([q, a]) => (
        <section key={q}>
          <h2 className="text-lg font-medium">{q}</h2>
          <p className="opacity-80">{a}</p>
        </section>
      ))}
    </article>
  );
}
