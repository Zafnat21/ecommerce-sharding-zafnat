'use strict';

const app = require('./app');
const { SHARD_COUNT, ensureSchema, closeAllPools } = require('./db');

const PORT = Number(process.env.PORT || 3000);

async function main() {
  // Skema juga dipastikan oleh seed script. Di sini kegagalan satu shard
  // tidak mematikan aplikasi, agar /health dan endpoint replika tetap
  // dapat menunjukkan status degradasi saat pengujian kegagalan node.
  const schemaResults = await ensureSchema();
  for (const result of schemaResults) {
    if (result.ok) {
      console.log(`[${result.shard}] skema siap`);
    } else {
      console.error(`[${result.shard}] skema belum siap: ${result.error}`);
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aplikasi berjalan pada http://localhost:${PORT}`);
    console.log(`SHARD_COUNT=${SHARD_COUNT}`);
  });

  async function shutdown(signal) {
    console.log(`${signal} diterima, menutup server...`);
    server.close(async () => {
      await closeAllPools();
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
