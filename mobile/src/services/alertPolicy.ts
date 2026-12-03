import type {Batch} from '../models';

export function newAlertCount(previousBatchId: number | null, batch: Batch): number {
  if (previousBatchId === null || batch.batch_id === previousBatchId || !batch.report) return 0;
  return batch.report.alerts.filter(alert => !batch.reviewed.includes(alert.alert_id)).length;
}
