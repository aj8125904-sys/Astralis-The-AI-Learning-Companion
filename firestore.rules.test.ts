import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf8');

test('firestore.rules enforces default-deny catch-all and rules_version 2', () => {
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules enforces verified user ownership and denies user collection listing', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
});

test('firestore.rules enforces validation helpers, server timestamps, and Master Gate on subcollections', () => {
  assert.match(rules, /isValidLearnerProfile\(incoming\(\), userId\)/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /parentProfileExists\(userId\)/);
  assert.match(rules, /isBoundedStringList\(/);
});
