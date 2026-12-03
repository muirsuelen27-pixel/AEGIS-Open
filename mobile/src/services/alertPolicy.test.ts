import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {createDemo} from '../demo.ts';
import {newAlertCount} from './alertPolicy.ts';

test('only a new batch with unreviewed alerts can notify', () => {
  const batch = createDemo().batch;
  assert.equal(newAlertCount(null, batch), 0);
  assert.equal(newAlertCount(batch.batch_id, batch), 0);
  assert.equal(newAlertCount(9000, batch), batch.report!.alerts.length - batch.reviewed.length);
  assert.equal(newAlertCount(9000, {...batch, reviewed: batch.report!.alerts.map(a => a.alert_id)}), 0);
});
