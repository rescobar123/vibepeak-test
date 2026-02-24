import type { Knex } from 'knex';
import crypto from 'crypto';

export async function seed(knex: Knex): Promise<void> {
  const testKey = 'pk_test_12345';
  const keyHash = crypto.createHash('sha256').update(testKey).digest('hex');
  const keySecret = 'whsec_test_secret_for_webhook_hmac';

  const [basicPlan] = await knex('plans').where('name', 'basic').select('id');
  const [proPlan] = await knex('plans').where('name', 'pro').select('id');

  await knex('users')
    .insert([
      {
        key_hash: keyHash,
        key_secret: keySecret,
        plan_id: basicPlan.id,
        credits: 10,
      },
      {
        key_hash: crypto.createHash('sha256').update('pk_pro_67890').digest('hex'),
        key_secret: 'whsec_pro_secret',
        plan_id: proPlan.id,
        credits: 100,
      },
    ])
    .onConflict('key_hash')
    .ignore();
}
