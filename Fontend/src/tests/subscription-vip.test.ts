// @ts-ignore
import { describe, it, expect, afterEach } from 'bun:test';
import fs from 'fs';
import path from 'path';
import { subscriptionService } from '../features/subscription/services/subscription.service';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('P04 VIP Subscriptions & Entitlements Contracts', () => {
  it('fetches plans and current subscription from /subscriptions endpoints', async () => {
    const calls: string[] = [];
    globalThis.fetch = async (url: string) => {
      calls.push(String(url));
      if (String(url).includes('/subscriptions/plans')) {
        return new Response(JSON.stringify([{ code: 'Free', name: 'Miễn phí', monthlyPriceVnd: 0 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          plan: 'Basic',
          effectivePlan: 'Basic',
          status: 'ACTIVE',
          walletBalanceVnd: 150000,
          entitlements: { effectivePlan: 'Basic', aiTutorDailyLimit: 50 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const plans = await subscriptionService.getPlans();
    const mySub = await subscriptionService.getMySubscription();

    expect(plans[0].code).toBe('Free');
    expect(mySub.effectivePlan).toBe('Basic');
    expect(calls.some((u) => u.includes('/subscriptions/plans'))).toBe(true);
    expect(calls.some((u) => u.includes('/subscriptions/me'))).toBe(true);
  });

  it('forwards idempotencyKey on upgrade and propagates insufficient-balance 400 error', async () => {
    let sentBody: any = null;
    globalThis.fetch = async (_url: string, init?: RequestInit) => {
      sentBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(
        JSON.stringify({ title: 'Số dư ví không đủ', status: 400, detail: 'Cần 99,000 VND' }),
        { status: 400, headers: { 'Content-Type': 'application/problem+json' } }
      );
    };

    try {
      await subscriptionService.upgrade('Basic', 1, 'fixed-idem-123');
      expect(true).toBe(false);
    } catch (err: any) {
      expect(err.status).toBe(400);
      expect(sentBody.plan).toBe('Basic');
      expect(sentBody.idempotencyKey).toBe('fixed-idem-123');
    }
  });

  it('registers /subscription route and navigation entry', () => {
    const routesSrc = fs.readFileSync(
      path.resolve(__dirname, '../app/router/student.routes.tsx'),
      'utf8'
    );
    const navSrc = fs.readFileSync(
      path.resolve(__dirname, '../config/student-navigation.config.ts'),
      'utf8'
    );
    expect(routesSrc).toContain("path: 'subscription'");
    expect(navSrc).toContain("path: '/subscription'");
  });
});
