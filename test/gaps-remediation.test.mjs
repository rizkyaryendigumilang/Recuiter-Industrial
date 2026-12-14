import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Platform Shortcomings & Production Readiness Remediation Suite', () => {
  test('1. utils helpers: apiUrl and getSupportWhatsAppNumber normalize inputs cleanly', async () => {
    const { apiUrl, getSupportWhatsAppNumber } = await import('../frontend/src/lib/utils.ts');

    const prevBase = process.env.NEXT_PUBLIC_BASE_PATH;
    const prevWa = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;

    try {
      delete process.env.NEXT_PUBLIC_BASE_PATH;
      assert.equal(apiUrl('/api/submit-test'), '/recruiter/api/submit-test');

      process.env.NEXT_PUBLIC_BASE_PATH = '';
      assert.equal(apiUrl('/api/submit-test'), '/api/submit-test');

      process.env.NEXT_PUBLIC_WHATSAPP_NUMBER = '0812-9988-7766';
      assert.equal(getSupportWhatsAppNumber(), '6281299887766');
    } finally {
      if (prevBase === undefined) delete process.env.NEXT_PUBLIC_BASE_PATH;
      else process.env.NEXT_PUBLIC_BASE_PATH = prevBase;

      if (prevWa === undefined) delete process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
      else process.env.NEXT_PUBLIC_WHATSAPP_NUMBER = prevWa;
    }
  });

  test('2. PwaRegistrar & Settings wire applyAppearancePreferences for dark/density/fontSize', () => {
    const pwaContent = fs.readFileSync(path.resolve('frontend/src/components/pwa-registrar.tsx'), 'utf8');
    const settingsContent = fs.readFileSync(path.resolve('frontend/src/app/settings/page.tsx'), 'utf8');
    const cssContent = fs.readFileSync(path.resolve('frontend/src/app/globals.css'), 'utf8');

    assert.ok(pwaContent.includes('applyAppearancePreferences'), 'PwaRegistrar must apply saved theme on mount');
    assert.ok(settingsContent.includes('applyAppearancePreferences'), 'Settings must immediately apply appearance changes');
    assert.ok(cssContent.includes('data-font-size'), 'globals.css must support font-size attribute scaling');
  });

  test('3. Production guards block payment simulation & fake biometric login in production', () => {
    const bookingContent = fs.readFileSync(path.resolve('frontend/src/app/booking/[serviceId]/page.tsx'), 'utf8');
    const loginContent = fs.readFileSync(path.resolve('frontend/src/app/login/page.tsx'), 'utf8');

    assert.ok(
      bookingContent.includes("process.env.NODE_ENV !== 'production'") &&
        bookingContent.includes("process.env.NODE_ENV === 'production'"),
      'Booking payment approval simulation must be disabled in production'
    );
    assert.ok(
      loginContent.includes('isProduction && !pb.authStore.isValid'),
      'Biometric login shortcut must not issue demo access in production'
    );
  });

  test('4. Employer job creation validates & decrements credit_balance', () => {
    const employerContent = fs.readFileSync(path.resolve('frontend/src/app/employer/page.tsx'), 'utf8');
    assert.ok(
      employerContent.includes('!employer.retainer_active && Number(employer.credit_balance ?? 0) <= 0'),
      'Employer handleCreateJob must enforce credit_balance when retainer is inactive'
    );
    assert.ok(
      employerContent.includes("pb.collection('employers').update(employer.id, { credit_balance:"),
      'Employer handleCreateJob must decrement credit_balance on PocketBase'
    );
  });

  test('5. Settings Billing & Sessions query PocketBase instead of static hardcoded invoices', () => {
    const settingsContent = fs.readFileSync(path.resolve('frontend/src/app/settings/page.tsx'), 'utf8');
    assert.equal(settingsContent.includes('INV-2026-1102'), false, 'Static dummy invoice INV-2026-1102 must be removed');
    assert.equal(settingsContent.includes('182.253.xx.xx'), false, 'Static fake IP session must be removed');
    assert.ok(
      settingsContent.includes("pb.collection('consultation_bookings')") && settingsContent.includes("pb.collection('employers')"),
      'Settings Billing must query live consultation_bookings and employers collections'
    );
  });

  test('6. Mobile shell mirrors offline Kraepelin results into pending_offline_assessments', () => {
    const mobileBuildContent = fs.readFileSync(path.resolve('build-mobile.js'), 'utf8');
    assert.ok(
      mobileBuildContent.includes('pending_offline_assessments'),
      'build-mobile.js must queue offline mobile results in pending_offline_assessments for sync'
    );

    const webhookRoute = fs.readFileSync(path.resolve('frontend/src/app/api/webhooks/status-notification/route.ts'), 'utf8');
    assert.ok(
      webhookRoute.includes('process.env.STATUS_WEBHOOK_URL'),
      'Status notification API must support server-configured STATUS_WEBHOOK_URL dispatch'
    );
  });
});
