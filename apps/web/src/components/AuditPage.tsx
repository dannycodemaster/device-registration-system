import { useMemo, useState } from 'react';
import type { AuditEntry } from '../frontendState';

type AuditPageProps = {
  canExport: boolean;
  entries: AuditEntry[];
};

function downloadCsv(entries: AuditEntry[]) {
  const header = ['Timestamp', 'Actor', 'Action', 'Entity', 'Details'];
  const rows = entries.map((entry) => [
    entry.timestamp,
    entry.actor,
    entry.action,
    entry.entity,
    entry.details,
  ]);
  const csv = [header, ...rows]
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
  anchor.download = 'device-registry-audit-log.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function AuditPage({ canExport, entries }: AuditPageProps) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(
    () =>
      entries.filter((entry) =>
        `${entry.actor} ${entry.action} ${entry.entity} ${entry.details}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [entries, query],
  );

  return (
    <section className="audit-card" aria-labelledby="audit-heading">
      <div className="section-heading">
        <div>
          <h2 id="audit-heading">Immutable audit log</h2>
          <p className="muted">
            Searchable records of actors, timestamps, entities, and actions.
          </p>
        </div>
        {canExport && (
          <button
            className="button button-secondary"
            disabled={filtered.length === 0}
            onClick={() => downloadCsv(filtered)}
            type="button"
          >
            Export CSV
          </button>
        )}
      </div>

      <label className="search-field audit-search">
        <span>Search audit log</span>
        <input
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Actor, action, device, or details"
          value={query}
        />
      </label>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon" aria-hidden="true">⌁</span>
          <h3>No audit records found</h3>
          <p>Actions performed in this frontend session will appear here.</p>
        </div>
      ) : (
        <div className="audit-table-wrap">
          <table className="audit-table">
            <thead>
              <tr>
                <th scope="col">Timestamp</th>
                <th scope="col">Actor</th>
                <th scope="col">Action</th>
                <th scope="col">Entity</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {[...filtered].reverse().map((entry) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.timestamp).toLocaleString()}</td>
                  <td>{entry.actor}</td>
                  <td><span className="audit-action">{entry.action.replaceAll('_', ' ')}</span></td>
                  <td>{entry.entity}</td>
                  <td>{entry.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
