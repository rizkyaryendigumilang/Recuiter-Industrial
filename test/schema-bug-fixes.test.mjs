import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Schema Sync & End-to-End Bug Fixes Regression Suite', () => {
  test('1. Migration 1791647236 syncs users, job_postings, and services_catalog fields', () => {
    const migPath = path.resolve('backend/pb_migrations/1791647236_sync_frontend_schema_fields.js');
    assert.ok(fs.existsSync(migPath), 'Schema sync migration 1791647236 must exist');
    const content = fs.readFileSync(migPath, 'utf8');

    for (const field of ['phone', 'career_headline', 'domicile', 'company_name', 'location', 'salary_range', 'job_type', 'duration', 'features']) {
      assert.ok(content.includes(`"${field}"`), `Migration must define field "${field}"`);
    }
  });

  test('2. PocketBase hook preserves PDF parsed_skills and handles fallback test questions', () => {
    const hookPath = path.resolve('backend/pb_hooks/main.pb.js');
    const content = fs.readFileSync(hookPath, 'utf8');

    assert.ok(
      content.includes('existingSkills') || content.includes('hasExistingSkills'),
      'Candidate resume hook must check existing parsed_skills before overwriting with filename heuristic'
    );
    assert.ok(
      content.includes('matchedQuestions'),
      'POST /api/submit-test hook must count matchedQuestions so fallback q1..q5 do not zero out scores'
    );
  });

  test('3. Frontend API fetches use basePath-aware apiUrl helper', () => {
    const utilsPath = path.resolve('frontend/src/lib/utils.ts');
    const utilsContent = fs.readFileSync(utilsPath, 'utf8');
    assert.ok(utilsContent.includes('export function apiUrl'), 'utils.ts must export apiUrl helper');

    const filesUsingApiFetch = [
      'frontend/src/app/candidate/page.tsx',
      'frontend/src/app/test/[jobId]/page.tsx',
      'frontend/src/lib/offline-queue.ts',
      'frontend/src/lib/auth-context.tsx',
      'frontend/src/components/employer/candidate-notification-modal.tsx',
      'frontend/src/app/settings/page.tsx',
    ];

    for (const file of filesUsingApiFetch) {
      const content = fs.readFileSync(path.resolve(file), 'utf8');
      assert.equal(
        /fetch\(['"]\/api\//.test(content),
        false,
        `${file} must not hardcode raw fetch('/api/...') without apiUrl()`
      );
    }
  });

  test('4. Next.js /api/submit-test bridges to PocketBase hook and avoids broken candidate direct PATCH', () => {
    const routeContent = fs.readFileSync(path.resolve('frontend/src/app/api/submit-test/route.ts'), 'utf8');
    assert.ok(
      routeContent.includes('${pbUrl}/api/submit-test'),
      '/api/submit-test must forward authenticated submissions to PocketBase hook /api/submit-test'
    );

    const testPageContent = fs.readFileSync(path.resolve('frontend/src/app/test/[jobId]/page.tsx'), 'utf8');
    assert.equal(
      testPageContent.includes("getFirstListItem(`job_id = \"${jobId}\"`)"),
      false,
      'handlePauliComplete must not query job_applications without candidate ownership filter'
    );
  });

  test('5. Apply form captures phone number and Candidate Results queries candidate_assessments', () => {
    const applyContent = fs.readFileSync(path.resolve('frontend/src/app/apply/[jobId]/page.tsx'), 'utf8');
    assert.ok(
      applyContent.includes('setPhone') && applyContent.includes('phone'),
      'Apply form must bind and persist candidate WhatsApp phone number'
    );

    const resultsContent = fs.readFileSync(path.resolve('frontend/src/app/candidate/results/page.tsx'), 'utf8');
    assert.ok(
      resultsContent.includes("collection('candidate_assessments')"),
      'Candidate results page must query candidate_assessments collection'
    );
  });

  test('6. Notification webhook checks response status and Calendar ICS supports PB server auth', () => {
    const modalContent = fs.readFileSync(path.resolve('frontend/src/components/employer/candidate-notification-modal.tsx'), 'utf8');
    assert.ok(
      modalContent.includes('res.ok'),
      'Candidate notification dispatch must check res.ok instead of showing false success on 401/404'
    );

    const icsContent = fs.readFileSync(path.resolve('frontend/src/app/api/calendar/interviews.ics/route.ts'), 'utf8');
    assert.ok(
      icsContent.includes('PB_ADMIN_EMAIL'),
      'Calendar ICS feed must authenticate server PocketBase client via PB_ADMIN_EMAIL/PASSWORD when configured'
    );
  });

  test('7. Services catalog filter supports Pilar labels and Admin exposes job/question management', () => {
    const servicesContent = fs.readFileSync(path.resolve('frontend/src/app/services/page.tsx'), 'utf8');
    assert.ok(
      servicesContent.includes('pilar c') || servicesContent.includes('Pilar C'),
      'Services page filter must match both category slugs and Admin Pilar labels'
    );

    const adminContent = fs.readFileSync(path.resolve('frontend/src/app/admin/page.tsx'), 'utf8');
    assert.ok(
      adminContent.includes('handleSaveJob') && adminContent.includes('handleSaveQuestion'),
      'Admin panel must wire up Job and Test Question CRUD handlers'
    );
  });
});
