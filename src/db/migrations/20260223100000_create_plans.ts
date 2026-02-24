import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('plans', (table) => {
    table.increments('id').primary();
    table.uuid('uuid').unique().notNullable().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('name', 32).notNullable().unique();
    table.integer('max_concurrent_jobs').notNullable();
    table.timestamps(true, true);
  });

  await knex('plans').insert([
    { name: 'basic', max_concurrent_jobs: 1 },
    { name: 'pro', max_concurrent_jobs: 5 },
  ]);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('plans');
}
