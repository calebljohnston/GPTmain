import assert from 'node:assert/strict';
import test from 'node:test';
import {fieldOrderLandmarks,fieldOrderTargets} from './field-direct.mjs';
import {positionForecast} from './order-forecast.mjs';
import {rollSetIndices,startFieldCompany} from './roll-rules.mjs';
import {freshHQ} from './rules.mjs';

const layout={point:22,depth:5};
test('world destinations and buttons use the same two registered road coordinates',()=>{
  const run=startFieldCompany(freshHQ(),0,54),indices=rollSetIndices(run,false);
  const report=positionForecast(run,indices);
  const destinations=fieldOrderLandmarks(report,layout),controls=fieldOrderTargets(report,layout);
  const positions=s=>[...s.matchAll(/--rf-order-x:([\d.]+)%;--rf-order-depth:([\d.]+)/g)].map(m=>m.slice(1));
  assert.equal(report.fieldChoices.length,2);
  assert.deepEqual(positions(destinations),positions(controls));
  assert.notDeepEqual(positions(controls)[0],positions(controls)[1]);
  assert.equal((controls.match(/data-do="fieldOrder"/g)||[]).length,2);
  assert.match(controls,/1 supply/);
  assert.match(destinations,/rfCoverIntercept/);
});
test('only consequential forecasted orders add interactive targets',()=>{
  const report={orders:[{key:'push'}]};
  assert.equal(fieldOrderTargets(report,layout),'');
  assert.doesNotMatch(fieldOrderLandmarks(report,layout),/rfOrderSite/);
});
