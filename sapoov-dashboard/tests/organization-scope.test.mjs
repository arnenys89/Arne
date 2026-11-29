import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveOrganizationScope, intersectOrganizationScopes, filterCsvToSourceIds, filterJsonToSourceIds } from '../src/index.js';

const units = [
  { id: 'umbrella', parent_id: null, unit_type: 'koepel', name: 'Koepel' },
  { id: 'board-east', parent_id: 'umbrella', unit_type: 'schoolbestuur', name: 'Bestuur Oost' },
  { id: 'school-a', parent_id: 'board-east', unit_type: 'school', name: 'School A' },
  { id: 'campus-a1', parent_id: 'school-a', unit_type: 'locatie', name: 'Campus A1' },
  { id: 'campus-a2', parent_id: 'school-a', unit_type: 'locatie', name: 'Campus A2' },
  { id: 'school-b', parent_id: 'board-east', unit_type: 'school', name: 'School B' },
  { id: 'campus-b1', parent_id: 'school-b', unit_type: 'locatie', name: 'Campus B1' },
  { id: 'board-west', parent_id: 'umbrella', unit_type: 'schoolbestuur', name: 'Bestuur West' },
  { id: 'school-c', parent_id: 'board-west', unit_type: 'school', name: 'School C' }
];

test('schoolbinding kan bovenliggende niveaus openen zonder gegevens van zuster-scholen', () => {
  const scope = resolveOrganizationScope(units, ['school-a'], 'board-east');
  assert.deepEqual(scope.roots, ['school-a']);
  assert.deepEqual(scope.unitIds, ['school-a', 'campus-a1', 'campus-a2']);
  assert.equal(resolveOrganizationScope(units, ['school-a'], 'school-b'), null);
  assert.equal(resolveOrganizationScope(units, ['school-a'], 'campus-b1'), null);
});

test('schoolbinding laat de eigen school en eigen vestigingsplaatsen toe', () => {
  const school = resolveOrganizationScope(units, ['school-a'], 'school-a');
  const campus = resolveOrganizationScope(units, ['school-a'], 'campus-a1');
  assert.deepEqual(school.unitIds, ['school-a', 'campus-a1', 'campus-a2']);
  assert.deepEqual(campus.roots, ['campus-a1']);
  assert.deepEqual(campus.unitIds, ['campus-a1']);
});

test('bestuursbinding omvat alle scholen onder het bestuur maar geen ander bestuur', () => {
  const board = resolveOrganizationScope(units, ['board-east'], 'umbrella');
  assert.deepEqual(board.roots, ['board-east']);
  assert.ok(board.unitIds.includes('school-a'));
  assert.ok(board.unitIds.includes('school-b'));
  assert.ok(!board.unitIds.includes('school-c'));
  assert.equal(resolveOrganizationScope(units, ['board-east'], 'board-west'), null);
});

test('toepassingsscope kan een globale schoolbinding nooit verruimen', () => {
  const membership = resolveOrganizationScope(units, ['school-a'], 'board-east');
  const broadAppGrant = resolveOrganizationScope(units, ['board-east'], 'board-east');
  const effective = intersectOrganizationScopes(units, membership, broadAppGrant);
  assert.deepEqual(effective.roots, ['school-a']);
  assert.ok(!effective.unitIds.includes('school-b'));
});

test('toepassingsscope kan het bereik verder beperken', () => {
  const membership = resolveOrganizationScope(units, ['board-east'], 'board-east');
  const appGrant = resolveOrganizationScope(units, ['school-a'], 'board-east');
  const effective = intersectOrganizationScopes(units, membership, appGrant);
  assert.deepEqual(effective.roots, ['school-a']);
  assert.ok(!effective.unitIds.includes('school-b'));
});

test('onverwante globale en toepassingsscopes geven geen toegang', () => {
  const membership = resolveOrganizationScope(units, ['school-a'], 'board-east');
  const appGrant = resolveOrganizationScope(units, ['school-b'], 'board-east');
  assert.equal(intersectOrganizationScopes(units, membership, appGrant), null);
});

test('koepelbinding omvat alle besturen en scholen binnen de koepel', () => {
  const scope = resolveOrganizationScope(units, ['umbrella'], 'umbrella');
  assert.ok(scope.unitIds.includes('board-east'));
  assert.ok(scope.unitIds.includes('board-west'));
  assert.ok(scope.unitIds.includes('school-c'));
});

test('superadmin kan alle organisatie-eenheden openen', () => {
  const scope = resolveOrganizationScope(units, [], 'umbrella', true);
  assert.equal(scope.unitIds.length, units.length);
});

test('CSV source filtering keeps only authorized institution numbers', () => {
  const csv = 'NUMMER_INSTELLING,NAAM_INSTELLING\\r\\n1001,School A\\r\\n2002,School B\\r\\n';
  const filtered = filterCsvToSourceIds(csv, ['1001']);
  assert.ok(filtered);
  assert.equal(filtered.rows, 1);
  assert.match(filtered.csv, /School A/);
  assert.doesNotMatch(filtered.csv, /School B/);
});

test('CSV filtering fails closed when there is no recognizable institution key', () => {
  assert.equal(filterCsvToSourceIds('NAAM,GEMEENTE\\r\\nSchool A,Ninove\\r\\n', ['1001']), null);
});

test('JSON filtering removes unassigned schools even in nested envelopes', () => {
  const state = { matched: 0 };
  const payload = {
    total: 2,
    results: [
      { school: { instellingsnummer: '1001', naam: 'School A' }, label: 'private label A' },
      { school: { instellingsnummer: '2002', naam: 'School B' }, label: 'private label B' }
    ],
    schoolNames: ['School A', 'School B']
  };
  const filtered = filterJsonToSourceIds(payload, ['1001'], state);
  assert.equal(state.matched, 1);
  assert.equal(filtered.results.length, 1);
  assert.equal(filtered.results[0].school.naam, 'School A');
  assert.equal('label' in filtered.results[0], false);
  assert.equal('schoolNames' in filtered, false);
});
