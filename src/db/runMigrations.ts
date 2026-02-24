import db from './knex';

db.migrate
  .latest()
  .then(() => {
    console.log('Migrations completed.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Migrations failed:', err);
    process.exit(1);
  });
