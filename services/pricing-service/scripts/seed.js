// Seed initial seasons, weekend multiplier, and coupons into pricing_db.
const mongoose = require('mongoose');
const path = require('path');

try {
  process.loadEnvFile(path.resolve(__dirname, '../../../.env'));
} catch {
  // Ignore if .env is not present and rely on process.env.
}

async function main() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
  const dbName = process.env.MONGODB_DB || 'pricing_db';
  await mongoose.connect(uri, { dbName });

  const db = mongoose.connection.db;

  await db.collection('pricing_settings').updateOne(
    { key: 'weekend_multiplier' },
    { $setOnInsert: { key: 'weekend_multiplier', value: 1.2, createdAt: new Date(), updatedAt: new Date() } },
    { upsert: true },
  );

  await db.collection('seasons').updateOne(
    { name: 'Summer Peak 2026' },
    {
      $setOnInsert: {
        name: 'Summer Peak 2026',
        from: new Date('2026-06-01T00:00:00.000Z'),
        to: new Date('2026-09-15T23:59:59.999Z'),
        multiplier: 1.25,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  );

  await db.collection('seasons').updateOne(
    { name: 'Winter Holiday 2026' },
    {
      $setOnInsert: {
        name: 'Winter Holiday 2026',
        from: new Date('2026-12-15T00:00:00.000Z'),
        to: new Date('2027-01-10T23:59:59.999Z'),
        multiplier: 1.15,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  );

  await db.collection('coupons').updateOne(
    { code: 'WELCOME10' },
    {
      $setOnInsert: {
        code: 'WELCOME10',
        percentOff: 10,
        validFrom: new Date('2026-01-01T00:00:00.000Z'),
        validTo: new Date('2027-12-31T23:59:59.999Z'),
        maxUses: 500,
        used: 0,
        active: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  );

  await db.collection('coupons').updateOne(
    { code: 'SAVE250' },
    {
      $setOnInsert: {
        code: 'SAVE250',
        amountOff: 250,
        validFrom: new Date('2026-01-01T00:00:00.000Z'),
        validTo: new Date('2027-12-31T23:59:59.999Z'),
        maxUses: 200,
        used: 0,
        active: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  );

  console.log('Seeded pricing_db (weekend_multiplier, 2 seasons, 2 coupons)');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
