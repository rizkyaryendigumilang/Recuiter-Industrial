/// <reference path="../pb_data/types.d.ts" />

/**
 * Migration 1791647236: Sync frontend UI fields with PocketBase collections.
 * Adds missing profile, job posting, and service catalog fields idempotently.
 */
migrate((app) => {
  const ensureFields = (collectionName, fieldBuilders) => {
    try {
      const coll = app.findCollectionByNameOrId(collectionName);
      const map = coll.fields.asMap();
      let changed = false;
      for (const [name, build] of fieldBuilders) {
        if (!map[name]) {
          coll.fields.add(build());
          changed = true;
        }
      }
      if (changed) {
        app.save(coll);
        console.log(`[migration-1791647236] Updated ${collectionName} schema`);
      }
    } catch (err) {
      console.log(`[migration-1791647236] Notice for ${collectionName}:`, err);
    }
  };

  ensureFields("users", [
    ["phone", () => new TextField({ name: "phone" })],
    ["career_headline", () => new TextField({ name: "career_headline" })],
    ["domicile", () => new TextField({ name: "domicile" })],
    ["expected_salary", () => new TextField({ name: "expected_salary" })],
    ["portfolio_url", () => new TextField({ name: "portfolio_url" })],
    ["company_name", () => new TextField({ name: "company_name" })],
    ["industry", () => new TextField({ name: "industry" })],
    ["company_size", () => new TextField({ name: "company_size" })],
    ["website", () => new TextField({ name: "website" })],
    ["address", () => new TextField({ name: "address" })],
  ]);

  ensureFields("job_postings", [
    ["location", () => new TextField({ name: "location" })],
    ["salary_range", () => new TextField({ name: "salary_range" })],
    ["job_type", () => new TextField({ name: "job_type" })],
  ]);

  ensureFields("services_catalog", [
    ["category", () => new TextField({ name: "category" })],
    ["title", () => new TextField({ name: "title" })],
    ["description", () => new TextField({ name: "description" })],
    ["price", () => new NumberField({ name: "price" })],
    ["is_active", () => new BoolField({ name: "is_active" })],
    ["duration", () => new TextField({ name: "duration" })],
    ["features", () => new JSONField({ name: "features" })],
  ]);
}, (app) => {
  const dropFields = (collectionName, names) => {
    try {
      const coll = app.findCollectionByNameOrId(collectionName);
      const map = coll.fields.asMap();
      let changed = false;
      for (const name of names) {
        if (map[name]) {
          coll.fields.removeByName(name);
          changed = true;
        }
      }
      if (changed) app.save(coll);
    } catch (_) {}
  };

  dropFields("users", ["phone", "career_headline", "domicile", "expected_salary", "portfolio_url", "company_name", "industry", "company_size", "website", "address"]);
  dropFields("job_postings", ["location", "salary_range", "job_type"]);
  dropFields("services_catalog", ["duration", "features"]);
});
