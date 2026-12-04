import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveOrganizationScope, intersectOrganizationScopes, filterCsvToSourceIds, filterJsonToSourceIds, validateImportedDataset, resolveImportedRowUnits, validateIndicatorContract, validateIndicatorEvidence, validateDatasetEvidence } from '../src/index.js';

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
  const csv = 'NUMMER_INSTELLING,NAAM_INSTELLING\r\n1001,School A\r\n2002,School B\r\n';
  const filtered = filterCsvToSourceIds(csv, ['1001']);
  assert.ok(filtered);
  assert.equal(filtered.rows, 1);
  assert.match(filtered.csv, /School A/);
  assert.doesNotMatch(filtered.csv, /School B/);
});

test('CSV filtering fails closed when there is no recognizable institution key', () => {
  assert.equal(filterCsvToSourceIds('NAAM,GEMEENTE\r\nSchool A,Ninove\r\n', ['1001']), null);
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

test('Datawijsheid import accepts consistent scalar tables for structural review', () => {
  const result = validateImportedDataset([
    { SCHOOLJAAR: '2025-2026', NUMMER_INSTELLING: '1001', AANTAL: '42' },
    { SCHOOLJAAR: '2025-2026', NUMMER_INSTELLING: '1002', AANTAL: '51' }
  ]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.headers, ['SCHOOLJAAR', 'NUMMER_INSTELLING', 'AANTAL']);
  assert.equal(result.rowCount, 2);
  assert.deepEqual(result.errors, []);
});

test('Datawijsheid import rejects duplicate headers after normalization', () => {
  const result = validateImportedDataset([{ 'Instellingsnummer': '1001', 'Instellings nummer': '1002' }]);
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /uniek/i);
});

test('Datawijsheid import rejects inconsistent row schemas and nested values', () => {
  const inconsistent = validateImportedDataset([{ A: '1', B: '2' }, { A: '3' }]);
  assert.equal(inconsistent.ok, false);
  assert.match(inconsistent.errors.join(' '), /afwijkende kolomstructuur/i);
  const nested = validateImportedDataset([{ A: { value: 1 } }]);
  assert.equal(nested.ok, false);
  assert.match(nested.errors.join(' '), /gegevenstype/i);
});

test('Datawijsheid import rejects oversized tables and cells', () => {
  const tooMany = validateImportedDataset(Array.from({ length: 5001 }, () => ({ A: 'x' })));
  assert.equal(tooMany.ok, false);
  assert.match(tooMany.errors.join(' '), /5.000/);
  const tooLarge = validateImportedDataset([{ A: 'x'.repeat(10001) }]);
  assert.equal(tooLarge.ok, false);
  assert.match(tooLarge.errors.join(' '), /10.000/);
});

test('Datawijsheid import maps official institution numbers to their actual school and campus', () => {
  const rows = [
    { NUMMER_INSTELLING: '1001', LEERLINGEN: '120' },
    { NUMMER_INSTELLING: '1002', LEERLINGEN: '85' }
  ];
  const mappings = [
    { source_id: '1001', organization_unit_id: 'school-a' },
    { source_id: '1002', organization_unit_id: 'campus-a2' }
  ];
  const result = resolveImportedRowUnits(rows, Object.keys(rows[0]), mappings, ['school-a', 'campus-a1', 'campus-a2'], 'school-a');
  assert.equal(result.ok, true);
  assert.deepEqual(result.organizationUnitIds, ['school-a', 'campus-a2']);
});

test('Datawijsheid import rejects unknown or out-of-scope source IDs', () => {
  const rows = [{ NUMMER_INSTELLING: '9999', LEERLINGEN: '12' }];
  const result = resolveImportedRowUnits(rows, Object.keys(rows[0]), [{ source_id: '1001', organization_unit_id: 'school-a' }], ['school-a'], 'school-a');
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /ontbreken officiële bronkoppelingen/i);
});

test('Datawijsheid import rejects ambiguous source IDs across source systems', () => {
  const rows = [{ NUMMER_INSTELLING: '1001' }];
  const mappings = [
    { source_id: '1001', organization_unit_id: 'school-a' },
    { source_id: '1001', organization_unit_id: 'campus-a1' }
  ];
  const result = resolveImportedRowUnits(rows, Object.keys(rows[0]), mappings, ['school-a', 'campus-a1'], 'school-a');
  assert.equal(result.ok, false);
  assert.match(result.errors.join(' '), /niet eenduidig/i);
});

test('Datawijsheid import maps internal organization IDs and applies the fallback only in one context', () => {
  const internal = resolveImportedRowUnits([{ ORGANIZATION_UNIT_ID: 'campus-a1' }], ['ORGANIZATION_UNIT_ID'], [], ['school-a', 'campus-a1'], 'school-a');
  assert.equal(internal.ok, true);
  assert.deepEqual(internal.organizationUnitIds, ['campus-a1']);
  const fallback = resolveImportedRowUnits([{ AANTAL: '4' }, { AANTAL: '5' }], ['AANTAL'], [], ['school-a'], 'school-a');
  assert.deepEqual(fallback.organizationUnitIds, ['school-a', 'school-a']);
  const denied = resolveImportedRowUnits([{ AANTAL: '4' }], ['AANTAL'], [], ['school-a', 'campus-a1'], '');
  assert.equal(denied.ok, false);
});


test('indicator contract requires a definition, source, population, unit, period and privacy rule', () => {
  const valid = validateIndicatorContract({code:'LEERLINGEN_TOTAAL',name:'Leerlingenaantal',definition:'Aantal ingeschreven leerlingen op de teldatum.',source_name:'Dataloep',unit:'leerlingen',population:'Alle ingeschreven leerlingen',period_type:'Teldatum 1 oktober',organization_level:'school',aggregation_rule:'sum',value_field:'AANTAL',privacy_rule:'Geen persoonsgegevens publiceren'});
  assert.equal(valid.ok,true);
  assert.deepEqual(valid.errors,[]);
  assert.equal(valid.contract.code,'LEERLINGEN_TOTAAL');
});
test('ratio indicators require explicit numerator and denominator fields', () => {
  const result = validateIndicatorContract({code:'AANWEZIGHEID',name:'Aanwezigheidsgraad',definition:'Aanwezig aandeel.',source_name:'Registratie',unit:'%',population:'Leerlingen',period_type:'Schooljaar',organization_level:'school',aggregation_rule:'ratio',privacy_rule:'Onderdruk kleine aantallen'});
  assert.equal(result.ok,false);
  assert.ok(result.errors.some(error=>error.includes('teller- en noemervariabele')));
});
test('indicator validation cannot be completed without all evidence checks', () => {
  const partial=validateIndicatorEvidence({source_verified:true,schema_verified:true});
  assert.equal(partial.ok,false);
  assert.ok(partial.missing.includes('privacy_verified'));
  const complete=validateIndicatorEvidence({source_verified:true,schema_verified:true,definition_verified:true,population_verified:true,period_verified:true,aggregation_verified:true,organization_mapping_verified:true,privacy_verified:true});
  assert.equal(complete.ok,true);
});


test('dataset content validation requires all nine methodological checks', () => {
  const partial=validateDatasetEvidence({source_verified:true,definition_verified:true,period_verified:true});
  assert.equal(partial.ok,false);
  assert.ok(partial.missing.includes('population_verified'));
  assert.ok(partial.missing.includes('privacy_verified'));
  const complete=validateDatasetEvidence({source_verified:true,definition_verified:true,population_verified:true,period_verified:true,unit_verified:true,completeness_verified:true,organization_mapping_verified:true,aggregation_verified:true,privacy_verified:true});
  assert.equal(complete.ok,true);
});
