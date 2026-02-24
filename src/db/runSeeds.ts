import db from './knex';

db.seed
  .run()
  .then(() => {
    console.log('Seeds completed.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Seeds failed:', err);
    process.exit(1);
  });
