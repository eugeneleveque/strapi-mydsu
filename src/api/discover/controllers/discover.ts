/**
 * discover controller
 */

import { requireUserId } from '../../../utils/auth';
import redis from '../../../redis';
const ALGO_VERSION = process.env.REDIS_ALGO_VERSION || '2.0.0'; 

// La file du worker Python vit dans la DB 1, les pools dans la DB 0.
const queue = redis.duplicate({ db: 1 });
queue.on('error', (e) => console.error('[redis queue]', e.message));
const QUEUE_KEY = 'queue:recompute';

export default ({ strapi }) => ({
  async find(ctx) {
    const userId = requireUserId(ctx);
    const { results, pagination } = await strapi
      .service('api::discover.discover')
      .findCandidates(userId, ctx.query);

    ctx.body = { data: results, meta: { pagination } };
  },
  async pools(ctx) {
    const userId = requireUserId(ctx); // l'utilisateur connecté, pas un paramètre de l'URL
    const raw = await redis.call('JSON.GET', `${ALGO_VERSION}:pool:${userId}`);

    // Pas encore calculé, ou Redis indisponible.
    ctx.body = JSON.parse(raw);
  },
  async recompute(ctx) {
    const userId = requireUserId(ctx);

    try {
      // Un set : plusieurs appels avant le passage du worker ne font qu'un recalcul.
      await queue.sadd(QUEUE_KEY, userId);
    } catch (error) {
      strapi.log.error(`[discover] mise en file impossible : ${error.message}`);
      return ctx.serviceUnavailable('File de recalcul indisponible.');
    }

    ctx.status = 202;
    ctx.body = { data: { queued: true } };
  },
});
