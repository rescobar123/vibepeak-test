import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('idempotency_cache', (table) => {
    table.increments('id').primary();
    table.uuid('uuid').unique().notNullable().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('idempotency_key', 255).notNullable();
    table.integer('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.jsonb('response_body').notNullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });

  await knex.schema.alterTable('idempotency_cache', (table) => {
    table.unique(['idempotency_key', 'user_id']);
    table.index('user_id');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('idempotency_cache');
}
