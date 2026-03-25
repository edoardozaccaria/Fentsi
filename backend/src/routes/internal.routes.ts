/**
 * Internal routes — only callable server-to-server via X-Internal-Secret header.
 * Never expose these to the public internet without the secret.
 */
import { FastifyInstance } from 'fastify';
import { prisma } from '../config/database';
import { env } from '../config/env';

interface UpgradePlanBody {
  email: string;
  plan: string;
}

export default async function internalRoutes(app: FastifyInstance): Promise<void> {
  /**
   * POST /internal/upgrade-plan
   * Called by the Next.js Stripe webhook after a successful checkout.session.completed event.
   * Updates user.plan and resets ai_credits in the Prisma database.
   */
  app.post<{ Body: UpgradePlanBody }>('/internal/upgrade-plan', async (request, reply) => {
    const secret = request.headers['x-internal-secret'];
    if (!secret || secret !== env.INTERNAL_SECRET) {
      return reply.status(401).send({ error: 'Unauthorized' });
    }

    const { email, plan } = request.body ?? {};

    if (!email || !plan) {
      return reply.status(400).send({ error: 'email and plan are required' });
    }

    const validPlans = ['free', 'pro', 'agency'];
    if (!validPlans.includes(plan)) {
      return reply.status(400).send({ error: `Invalid plan. Must be one of: ${validPlans.join(', ')}` });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return reply.status(404).send({ error: 'User not found' });
    }

    const updated = await prisma.user.update({
      where: { email },
      data: {
        plan: plan as 'free' | 'pro' | 'agency',
        // Pro/Agency get effectively unlimited credits; free plan gets the default 3
        ai_credits: plan === 'free' ? 3 : 9999,
      },
      select: { id: true, email: true, plan: true, ai_credits: true },
    });

    app.log.info({ userId: updated.id, plan }, '[internal] Plan upgraded via Stripe webhook');

    return reply.send({ user: updated });
  });
}
