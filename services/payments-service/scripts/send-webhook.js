// Sends a signed webhook like the payment provider does, to test the handler.
//   node services/payments-service/scripts/send-webhook.js <paymentId> --amount 900 [--type deposit.captured]
//        [--bad-signature] [--twice] [--url http://localhost:8080/api/webhooks/payments]
// Reads PAYMENT_WEBHOOK_SECRET from the root .env. Test steps are in docs/members/m3-report.md.
const { createHmac } = require('crypto');
const path = require('path');
try { process.loadEnvFile(path.join(__dirname, '../../../.env')); } catch {}

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const paymentId = args.find((a) => /^[a-f0-9]{24}$/.test(a));
if (!paymentId) throw new Error('Usage: node send-webhook.js <paymentId> [--type ...] [--amount N] [--bad-signature] [--twice]');
if (!process.env.PAYMENT_WEBHOOK_SECRET) throw new Error('Set PAYMENT_WEBHOOK_SECRET (root .env)');
if (!/^\d+$/.test(value('amount', ''))) throw new Error('Pass --amount <the payment amount in EGP>: the handler checks it');

const type = value('type', 'deposit.captured');
const body = JSON.stringify({
  id: `${paymentId}:${type === 'refund.settled' ? 'refund' : type === 'payment.failed' ? 'failed' : 'capture'}`,
  type,
  paymentId,
  amount: Number(value('amount')),
  at: new Date().toISOString(),
});
const secret = flag('bad-signature') ? 'wrong-secret' : process.env.PAYMENT_WEBHOOK_SECRET;
const signature = createHmac('sha256', secret).update(body).digest('hex');
const url = value('url', `${process.env.GATEWAY_URL ?? 'http://localhost:8080'}/api/webhooks/payments`);

(async () => {
  for (let i = 0; i < (flag('twice') ? 2 : 1); i++) {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': signature }, body });
    console.log(`#${i + 1} HTTP ${res.status}`, await res.text());
  }
})();
