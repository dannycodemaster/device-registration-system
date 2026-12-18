import { useEffect, useMemo, useState } from 'react';
import { listDevices } from '../devices/api';
import type { RegisteredDevice } from '../devices/types';
import {
  appendAudit,
  getLifecycleStatus,
  type FrontendState,
} from '../frontendState';

type ReportsPageProps = {
  actor: string;
  canExport: boolean;
  state: FrontendState;
  onStateChange: (state: FrontendState) => void;
};

function csvRows(devices: RegisteredDevice[], state: FrontendState) {
  const header = [
    'Device',
    'Type',
    'Identifier',
    'Owner',
    'Owner email',
    'Lifecycle',
    'Registered',
  ];
  const rows = devices.map((device) => [
    `${device.brand} ${device.model}`,
    device.type,
    device.imei ?? device.serialNumber ?? device.assetTag ?? '',
    device.ownerName,
    device.ownerEmail,
    getLifecycleStatus(device, state),
    device.registeredAt,
  ]);
  return [header, ...rows];
}

function downloadCsv(devices: RegisteredDevice[], state: FrontendState) {
  const csv = csvRows(devices, state)
    .map((row) =>
      row
        .map((value) => `"${String(value).replaceAll('"', '""')}"`)
        .join(','),
    )
    .join('\n');
  const url = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv;charset=utf-8' }),
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'device-inventory.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage({
  actor,
  canExport,
  state,
  onStateChange,
}: ReportsPageProps) {
  const [devices, setDevices] = useState<RegisteredDevice[]>([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    listDevices(controller.signal)
      .then(setDevices)
      .catch((caught) => {
        if (!controller.signal.aborted) {
          setError(
            caught instanceof Error
              ? caught.message
              : 'Could not load reporting data.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  const lifecycleCounts = useMemo(
    () =>
      devices.reduce<Record<string, number>>((counts, device) => {
        const status = getLifecycleStatus(device, state);
        counts[status] = (counts[status] ?? 0) + 1;
        return counts;
      }, {}),
    [devices, state],
  );

  function logExport(format: 'CSV' | 'PDF') {
    const next = appendAudit(
      actor,
      'DATA_EXPORT',
      'Device inventory',
      `Exported ${devices.length} devices as ${format}.`,
    );
    onStateChange(next);
  }

  function exportCsv() {
    downloadCsv(devices, state);
    logExport('CSV');
  }

  function exportPdf() {
    logExport('PDF');
    window.print();
  }

  return (
    <section className="reports-card" aria-labelledby="reports-heading">
      <div className="section-heading">
        <div>
          <h2 id="reports-heading">Inventory reports</h2>
          <p className="muted">
            Export searchable inventory data and lifecycle summaries.
          </p>
        </div>
        {canExport && (
          <div className="report-actions">
            <button
              className="button button-secondary"
              disabled={isLoading || devices.length === 0}
              onClick={exportCsv}
              type="button"
            >
              Export CSV
            </button>
            <button
              className="button button-primary"
              disabled={isLoading || devices.length === 0}
              onClick={exportPdf}
              type="button"
            >
              Print / PDF
            </button>
          </div>
        )}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {isLoading && <p className="list-message">Loading report data…</p>}
      {!isLoading && (
        <>
          <div className="report-summary">
            <article>
              <span>Total devices</span>
              <strong>{devices.length}</strong>
            </article>
            {['PENDING', 'ACTIVE', 'LOST', 'STOLEN', 'RETIRED', 'INACTIVE'].map(
              (status) => (
                <article key={status}>
                  <span>{status.toLowerCase()}</span>
                  <strong>{lifecycleCounts[status] ?? 0}</strong>
                </article>
              ),
            )}
          </div>
          <div className="report-preview">
            <h3>Inventory report preview</h3>
            {devices.length === 0 ? (
              <p className="muted">No devices are available for reporting.</p>
            ) : (
              <table className="report-table">
                <thead>
                  <tr>
                    <th scope="col">Device</th>
                    <th scope="col">Owner</th>
                    <th scope="col">Lifecycle</th>
                  </tr>
                </thead>
                <tbody>
                  {devices.slice(0, 10).map((device) => (
                    <tr key={device.id}>
                      <td>{device.brand} {device.model}</td>
                      <td>{device.ownerName}</td>
                      <td>{getLifecycleStatus(device, state)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </section>
  );
}
