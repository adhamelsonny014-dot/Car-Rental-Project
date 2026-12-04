// A test access token, signed exactly like auth-service signs them (for Postman / curl while developing).
//   npm run dev-token -- customer            npm run dev-token -- admin <userId>
const { sign } = require('jsonwebtoken');
process.loadEnvFile('.env');
const [role = 'customer', sub = '000000000000000000000001'] = process.argv.slice(2);
if (!['customer', 'staff', 'admin'].includes(role)) throw new Error('role must be customer, staff or admin');
console.log(sign({ sub, role }, process.env.JWT_ACCESS_SECRET, { algorithm: 'HS256', expiresIn: '12h' }));
