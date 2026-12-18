import {
  createId,
  updateFrontendState,
  type DeviceStatusReport,
  type FrontendState,
} from '../frontendState';

type DeviceStatusReportsPageProps = {
  actor: string;
  onStateChange: (state: FrontendState) => void;
  state: FrontendState;
};

function statusLabel(status: DeviceStatusReport['requestedStatus']): string {
  return status === 'RETIRED' ? 'No longer in use' : status.toLowerCase();
}

export default function DeviceStatusReportsPage({
  actor,
  onStateChange,
  state,
}: DeviceStatusReportsPageProps) {
  const pendingReports = state.deviceStatusReports.filter(
    (report) => report.decision === 'PENDING',
  );
  const reviewedReports = state.deviceStatusReports.filter(
    (report) => report.decision !== 'PENDING',
  );

  function reviewReport(
    report: DeviceStatusReport,
    decision: 'APPLIED' | 'DISMISSED',
  ) {
    const reviewedAt = new Date().toISOString();
    const next = updateFrontendState((current) => ({
      ...current,
      lifecycleOverrides:
        decision === 'APPLIED'
          ? {
              ...current.lifecycleOverrides,
              [report.deviceId]: report.requestedStatus,
            }
          : current.lifecycleOverrides,
      deviceStatusReports: current.deviceStatusReports.map((item) =>
        item.id === report.id
          ? { ...item, decision, reviewedAt, reviewedBy: actor }
          : item,
      ),
      auditEntries: [
        ...current.auditEntries,
        {
          id: createId('audit'),
          timestamp: reviewedAt,
          actor,
          action: 'DEVICE_STATUS_REPORT_REVIEWED',
          entity: report.deviceName,
          details:
            decision === 'APPLIED'
              ? `Applied requested status: ${report.requestedStatus}.`
              : `Dismissed requested status: ${report.requestedStatus}.`,
        },
      ],
    }));
    onStateChange(next);
  }

  function renderReport(report: DeviceStatusReport, pending: boolean) {
    return (
      <article className="status-report-item" key={report.id}>
        <div className="status-report-details">
          <div>
            <strong>{report.deviceName}</strong>
            <span>{report.identifier}</span>
          </div>
          <span className={`lifecycle-badge ${report.requestedStatus.toLowerCase()}`}>
            {statusLabel(report.requestedStatus)}
          </span>
        </div>
        <p>
          Reported by <strong>{report.reportedBy}</strong> on{' '}
          {new Date(report.reportedAt).toLocaleString()}
        </p>
        {pending ? (
          <div className="status-report-actions">
            <button
              className="button button-primary form-submit"
              onClick={() => reviewReport(report, 'APPLIED')}
              type="button"
            >
              Apply status
            </button>
            <button
              className="button button-secondary"
              onClick={() => reviewReport(report, 'DISMISSED')}
              type="button"
            >
              Dismiss
            </button>
          </div>
        ) : (
          <p className="status-report-review">
            {report.decision === 'APPLIED' ? 'Applied' : 'Dismissed'}
            {report.reviewedBy && ` by ${report.reviewedBy}`}
            {report.reviewedAt &&
              ` on ${new Date(report.reviewedAt).toLocaleString()}`}
          </p>
        )}
      </article>
    );
  }

  return (
    <section
      aria-labelledby="status-reports-heading"
      className="activity-card status-reports-page"
    >
      <div className="section-heading">
        <div>
          <h2 id="status-reports-heading">Device status reports</h2>
          <p className="muted">
            Review user reports and apply or dismiss the requested status.
          </p>
        </div>
        <span className="quiet-badge">
          {pendingReports.length} pending
        </span>
      </div>

      {pendingReports.length === 0 ? (
        <div className="empty-state">
          <h3>No pending reports</h3>
          <p>User reports for lost, stolen, or unused devices will appear here.</p>
        </div>
      ) : (
        <div className="status-report-list">
          {pendingReports.map((report) => renderReport(report, true))}
        </div>
      )}

      {reviewedReports.length > 0 && (
        <section aria-labelledby="reviewed-status-reports-heading">
          <h3 className="status-report-history-heading" id="reviewed-status-reports-heading">
            Review history
          </h3>
          <div className="status-report-list">
            {[...reviewedReports]
              .reverse()
              .map((report) => renderReport(report, false))}
          </div>
        </section>
      )}
    </section>
  );
}
