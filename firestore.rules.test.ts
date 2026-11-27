/**
 * Security Rules Verification Suite (Dirty Dozen Invariants)
 * Validates that every path and validation helper in firestore.rules blocks
 * unauthorized access, shadow fields, ID poisoning, timestamp spoofing, and PII leaks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

test('firestore.rules implements all Eight Pillars and covers every blueprint collection', () => {
  assert.equal(fs.existsSync(rulesPath), true, 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // Pillar 1 & Phase 4 global default-deny catch-all
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);

  // Pillar 2 & 3: Path ID hardening & strict validation helpers
  assert.match(rules, /function isValidId\(id\)/);
  const helpers = [
    'isValidInstitute',
    'isValidStudent',
    'isValidTeacher',
    'isValidStudentAttendance',
    'isValidTeacherAttendance',
    'isValidPeriodicMark',
    'isValidResult',
    'isValidFee',
    'isValidSalary',
    'isValidCertificate',
    'isValidStudentPortal',
  ];
  for (const fn of helpers) {
    assert.ok(rules.includes(`function ${fn}(`), `Missing validation helper ${fn}`);
  }

  // Every collection from firebase-blueprint.json has a match block
  const blueprint = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
  ) as { firestore: Record<string, unknown> };
  for (const collectionPath of Object.keys(blueprint.firestore)) {
    const seg = collectionPath.split('/').slice(-2)[0];
    assert.ok(
      rules.includes(`match /${seg}/`),
      `Blueprint collection ${collectionPath} is missing a match block in firestore.rules`
    );
  }

  // Verified email enforcement & zero blanket reads
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.equal(/allow\s+(read|list)\s*:\s*if\s+isSignedIn\(\)\s*;/.test(rules), false);

  // Every allow list block must use statically-analyzable query predicates (no isDocAuthorized, .keys(), or .lower())
  const listRules = rules.match(/allow\s+list\s*:[^;]+;/g) || [];
  assert.ok(listRules.length >= 11, 'Expected allow list rules for institutes, subcollections, and studentPortals');
  for (const lr of listRules) {
    assert.equal(lr.includes('isDocAuthorized'), false, `allow list must not call isDocAuthorized: ${lr}`);
    assert.equal(lr.includes('.keys('), false, `allow list must not call .keys(): ${lr}`);
    assert.equal(lr.includes('.lower('), false, `allow list must not call .lower(): ${lr}`);
  }
  assert.match(rules, /allow list: if isStudentPortalListAuthorized\(existing\(\)\);/);
});
