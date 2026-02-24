import type { Knex } from 'knex';

const STATUS_ENUM = 'job_status_enum';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`CREATE TYPE ${STATUS_ENUM} AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED')`);

  await knex.schema.createTable('jobs', (table) => {
    table.increments('id').primary();
    table.uuid('uuid').unique().notNullable().defaultTo(knex.raw('gen_random_uuid()'));
    table.integer('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.specificType('status', STATUS_ENUM).notNullable().defaultTo('QUEUED');
    table.string('image_url', 2048).notNullable();
    table.string('webhook_url', 2048);
    table.jsonb('options');
    table.string('result_url', 2048);
    table.jsonb('error');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('completed_at');
    table.timestamp('failed_at');
  });

  await knex.schema.alterTable('jobs', (table) => {
    table.index('user_id');
    table.index('status');
    table.index(['user_id', 'status']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('jobs');
  await knex.raw(`DROP TYPE IF EXISTS ${STATUS_ENUM}`);
}
