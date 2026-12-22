import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chemicalEvidenceGaps,validDashboardDate,safetyDashboardDate} from '../src/components/safety/riskChemicalQueries.js';
test('invalid or future SDS dates and missing uploads are not treated as complete',()=>{
 const today='2026-12-22';
 assert.deepEqual(chemicalEvidenceGaps({},today),['Manufacturer','Hazard class','Actual revision date','Uploaded source SDS']);
 const complete={manufacturer:'Recorded supplier',hazard_class:'Recorded class',sds_revision_date:today,sds_file_uri:'private://fixture'};
 assert.deepEqual(chemicalEvidenceGaps(complete,today),[]);
 assert.deepEqual(chemicalEvidenceGaps({...complete,sds_revision_date:'2027-01-01'},today),['Actual revision date']);
 assert.equal(validDashboardDate('2026-02-31'),false);
 assert.equal(safetyDashboardDate('not a date'),'Date not confirmed');
});
