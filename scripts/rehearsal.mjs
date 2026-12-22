import { createServer } from 'vite';

process.env.VITE_TRANSPORT_MODE = 'loopback';
const server = await createServer({ server: { host: '127.0.0.1', port: 5186, strictPort: true } });
await server.listen();
console.log('Local two-board rehearsal at http://127.0.0.1:5186/scripts/rehearsal.html');
