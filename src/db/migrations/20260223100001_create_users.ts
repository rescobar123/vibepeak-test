import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('users', (table) => {
    table.increments('id').primary();
    table.uuid('uuid').unique().notNullable().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('key_hash', 64).notNullable().unique();
    table.string('key_secret').notNullable();
    table.integer('plan_id').unsigned().notNullable().references('id').inTable('plans').onDelete('RESTRICT');
    table.integer('credits').notNullable().defaultTo(0);
    table.timestamps(true, true);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('users');
}
