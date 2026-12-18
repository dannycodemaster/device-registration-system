import { FormEvent, useEffect, useMemo, useState } from 'react';
import { createDevice, listDevices } from './api';
import { listUsers } from '../users/api';
import type { RegisteredUser } from '../users/types';
import OwnershipWorkflow from './OwnershipWorkflow';
import {
  getEffectiveOwner,
  getEffectiveStatus,
  loadOwnershipState,
  reassignOwnership,
  type OwnershipState,
} from './ownership';
import {
  appendAudit,
  createId,
  getDeviceMetadata,
  getLifecycleStatus,
  updateFrontendState,
  type FrontendState,
  type AuditAction,
  type LifecycleStatus,
  type ReportableDeviceStatus,
} from '../frontendState';
import {
  deviceTypes,
  type CreateDeviceInput,
  type DeviceType,
  type RegisteredDevice,
} from './types';

type DevicesPageProps = {
  actor: string;
  canExport: boolean;
  canManage: boolean;
  canRegister: boolean;
  ownerEmailFilter?: string;
  isSelfService: boolean;
  ownerEmail: string;
  onBackToUsers?: () => void;
  viewAllDevices: boolean;
  onRegister: () => void;
  onStateChange: (state: FrontendState) => void;
  state: FrontendState;
};

const lifecycleStatuses: LifecycleStatus[] = [
  'PENDING',
  'ACTIVE',
  'LOST',
  'STOLEN',
  'RETIRED',
  'INACTIVE',
];

function displayDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, { timeZone: 'UTC' });
}

function identifierFor(device: RegisteredDevice): string {
  return (
    device.imei ??
    device.imei2 ??
    device.serialNumber ??
    device.assetTag ??
    device.macAddress ??
    device.biosUuid ??
    'No identifier'
  );
}

function downloadCsv(devices: RegisteredDevice[], state: FrontendState) {
  const rows = [
    ['Device', 'Type', 'Registry ID', 'Identifier', 'Owner', 'Owner email', 'Lifecycle'],
    ...devices.map((device) => [
      `${device.brand} ${device.model}`,
      device.type,
      device.registryId ?? device.id,
      identifierFor(device),
      device.ownerName,
      device.ownerEmail,
      getLifecycleStatus(device, state),
    ]),
  ];
  const csv = rows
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

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === ',' && !quoted) {
      row.push(value.trim());
      value = '';
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && text[index + 1] === '\n') {
        index += 1;
      }
      row.push(value.trim());
      if (row.some(Boolean)) {
        rows.push(row);
      }
      row = [];
      value = '';
    } else {
      value += character;
    }
  }

  row.push(value.trim());
  if (row.some(Boolean)) {
    rows.push(row);
  }
  return rows;
}

function validDeviceType(value: string): value is DeviceType {
  return deviceTypes.some((item) => item.value === value);
}

function csvToDeviceInput(row: Record<string, string>): CreateDeviceInput {
  const type = row.type?.trim().toUpperCase();
  if (!type || !validDeviceType(type)) {
    throw new Error(`Invalid device type "${row.type ?? ''}".`);
  }

  const input: CreateDeviceInput = {
    type,
    brand: row.brand?.trim() ?? '',
    model: row.model?.trim() ?? '',
    ownerName: row.ownerName?.trim() ?? '',
    ownerEmail: row.ownerEmail?.trim() ?? '',
    registeredAt: row.registeredAt?.trim() ?? '',
  };
  if (row.imei?.trim()) input.imei = row.imei.trim();
  if (row.serialNumber?.trim()) {
    input.serialNumber = row.serialNumber.trim();
  }
  if (row.assetTag?.trim()) input.assetTag = row.assetTag.trim();
  if (row.ownerPhone?.trim()) input.ownerPhone = row.ownerPhone.trim();
  return input;
}

export default function DevicesPage({
  actor,
  canExport,
  canManage,
  canRegister,
  ownerEmailFilter,
  isSelfService,
  ownerEmail,
  onBackToUsers,
  viewAllDevices,
  onRegister,
  onStateChange,
  state,
}: DevicesPageProps) {
  const [devices, setDevices] = useState<RegisteredDevice[]>([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [ownershipState, setOwnershipState] =
    useState<OwnershipState>(loadOwnershipState);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(
    null,
  );
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [lifecycleFilter, setLifecycleFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isImporting, setIsImporting] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const [ownerUpdateMessage, setOwnerUpdateMessage] = useState('');
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>([]);
  const [ownerDirectoryError, setOwnerDirectoryError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    listDevices(controller.signal)
      .then(setDevices)
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            caught instanceof Error
              ? caught.message
              : 'Could not load registered devices.',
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

  useEffect(() => {
    const controller = new AbortController();
    listUsers(controller.signal)
      .then((users) => {
        setRegisteredUsers(users);
        setOwnerDirectoryError('');
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setOwnerDirectoryError(
            caught instanceof Error
              ? caught.message
              : 'Could not load account names for grouping devices.',
          );
        }
      });
    return () => controller.abort();
  }, []);

  const filteredDevices = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return devices.filter((device) => {
      const metadata = getDeviceMetadata(device, state);
      const owner = getEffectiveOwner(device, ownershipState);
      const currentOwnerEmail = owner.ownerEmail.trim().toLowerCase();
      const selectedOwnerEmail = ownerEmailFilter?.trim().toLowerCase();
      if (
        selectedOwnerEmail
          ? currentOwnerEmail !== selectedOwnerEmail
          : !viewAllDevices &&
            currentOwnerEmail !== ownerEmail.trim().toLowerCase()
      ) {
        return false;
      }
      const searchable = [
        device.brand,
        device.model,
        device.imei,
        device.imei2,
        device.serialNumber,
        device.assetTag,
        device.macAddress,
        device.biosUuid,
        device.registryId,
        device.id,
        metadata.imei1,
        metadata.imei2,
        metadata.macAddress,
        metadata.biosUuid,
        owner.ownerName,
        owner.ownerEmail,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const matchesQuery =
        normalizedQuery.length === 0 ||
        searchable.includes(normalizedQuery);
      const matchesType =
        typeFilter === 'ALL' || device.type === typeFilter;
      const matchesLifecycle =
        lifecycleFilter === 'ALL' ||
        getLifecycleStatus(device, state) === lifecycleFilter;
      return matchesQuery && matchesType && matchesLifecycle;
    });
  }, [
    devices,
    lifecycleFilter,
    ownerEmail,
    ownerEmailFilter,
    ownershipState,
    query,
    state,
    typeFilter,
    viewAllDevices,
  ]);

  const groupedDevices = useMemo(() => {
    const directoryByEmail = new Map(
      registeredUsers.map((user) => [user.email.trim().toLowerCase(), user]),
    );
    const groups = new Map<
      string,
      { ownerName: string; ownerEmail: string; devices: RegisteredDevice[] }
    >();

    for (const device of filteredDevices) {
      const owner = getEffectiveOwner(device, ownershipState);
      const ownerEmail = owner.ownerEmail.trim().toLowerCase();
      const account = directoryByEmail.get(ownerEmail);
      const ownerName =
        account?.accountType === 'ORGANIZATION'
          ? account.organizationName?.trim() || account.name
          : account?.name || owner.ownerName;
      const existing = groups.get(ownerEmail);
      if (existing) {
        existing.devices.push(device);
      } else {
        groups.set(ownerEmail, {
          ownerName,
          ownerEmail: owner.ownerEmail,
          devices: [device],
        });
      }
    }

    return [...groups.values()].sort((left, right) =>
      left.ownerName.localeCompare(right.ownerName),
    );
  }, [filteredDevices, ownershipState, registeredUsers]);

  const selectedDevice =
    filteredDevices.find((device) => device.id === selectedDeviceId) ?? null;
  const shouldGroupDevices =
    viewAllDevices && !ownerEmailFilter && !isSelfService;

  function saveOwnerDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDevice || !isSelfService) {
      return;
    }

    const form = new FormData(event.currentTarget);
    const ownerName = String(form.get('ownerName') ?? '').trim();
    const ownerPhone = String(form.get('ownerPhone') ?? '').trim();
    const next = reassignOwnership(
      selectedDevice.id,
      ownerName,
      ownerEmail,
      ownerPhone,
    );
    setOwnershipState(next);
    setOwnerUpdateMessage('Device owner details updated.');
  }

  function auditLifecycleChange(
    device: RegisteredDevice,
    status: LifecycleStatus,
  ) {
    const next = appendAudit(
      actor,
      'LIFECYCLE_CHANGED',
      `${device.brand} ${device.model}`,
      `Lifecycle changed to ${status}.`,
    );
    onStateChange(next);
  }

  function auditOwnership(
    action: AuditAction,
    entity: string,
    details: string,
  ) {
    const next = appendAudit(actor, action, entity, details);
    onStateChange(next);
  }

  function setLifecycle(
    device: RegisteredDevice,
    status: LifecycleStatus,
  ) {
    const next = updateFrontendState((current) => ({
      ...current,
      lifecycleOverrides: {
        ...current.lifecycleOverrides,
        [device.id]: status,
      },
    }));
    onStateChange(next);
    auditLifecycleChange(device, status);
  }

  function setBulkLifecycle(status: LifecycleStatus) {
    const selectedDevices = devices.filter((device) =>
      selectedIds.has(device.id),
    );
    const next = updateFrontendState((current) => ({
      ...current,
      lifecycleOverrides: {
        ...current.lifecycleOverrides,
        ...Object.fromEntries(
          selectedDevices.map((device) => [device.id, status]),
        ),
      },
    }));
    onStateChange(next);
    const audited = appendAudit(
      actor,
      'LIFECYCLE_CHANGED',
      `${selectedDevices.length} devices`,
      `Bulk lifecycle changed to ${status}.`,
    );
    onStateChange(audited);
    setSelectedIds(new Set());
  }

  function reportDeviceStatus(
    device: RegisteredDevice,
    requestedStatus: ReportableDeviceStatus,
  ) {
    const alreadyPending = state.deviceStatusReports.some(
      (report) =>
        report.deviceId === device.id && report.decision === 'PENDING',
    );
    if (!isSelfService || alreadyPending) {
      return;
    }

    const reportedAt = new Date().toISOString();
    const deviceName = `${device.brand} ${device.model}`;
    const next = updateFrontendState((current) => ({
      ...current,
      deviceStatusReports: [
        ...current.deviceStatusReports,
        {
          id: createId('status-report'),
          deviceId: device.id,
          deviceName,
          identifier: identifierFor(device),
          reportedBy: ownerEmail,
          reportedAt,
          requestedStatus,
          decision: 'PENDING',
        },
      ],
      auditEntries: [
        ...current.auditEntries,
        {
          id: createId('audit'),
          timestamp: reportedAt,
          actor,
          action: 'DEVICE_STATUS_REPORTED',
          entity: deviceName,
          details: `Reported device as ${requestedStatus}.`,
        },
      ],
    }));
    onStateChange(next);
  }

  function toggleSelected(deviceId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(deviceId)) {
        next.delete(deviceId);
      } else {
        next.add(deviceId);
      }
      return next;
    });
  }

  function exportSelected() {
    const selected = devices.filter((device) => selectedIds.has(device.id));
    downloadCsv(selected, state);
    const audited = appendAudit(
      actor,
      'DATA_EXPORT',
      `${selected.length} devices`,
      'Exported selected inventory rows as CSV.',
    );
    onStateChange(audited);
  }

  async function handleCsvImport(file: File) {
    setImportMessage('');
    setError('');
    setIsImporting(true);
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) {
        throw new Error('The CSV file has no device rows.');
      }

      const headers = rows[0].map((header) => header.trim());
      const inputs = rows.slice(1).map((values) => {
        const record = Object.fromEntries(
          headers.map((header, index) => [header, values[index] ?? '']),
        );
        return csvToDeviceInput(record);
      });

      for (const input of inputs) {
        await createDevice(input);
      }

      const refreshed = await listDevices();
      setDevices(refreshed);
      setImportMessage(`Imported ${inputs.length} device rows.`);
      const audited = appendAudit(
        actor,
        'DEVICE_REGISTERED',
        `${inputs.length} devices`,
        `Bulk CSV import completed.`,
      );
      onStateChange(audited);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not import the CSV file.',
      );
    } finally {
      setIsImporting(false);
    }
  }

  function renderDeviceTable(
    tableDevices: RegisteredDevice[],
    showOwnerColumn: boolean,
  ) {
    return (
      <div className="device-table-wrap">
        <table className="device-table">
          <thead>
            <tr>
              {(canManage || canExport) && (
                <th scope="col">
                  <span className="visually-hidden">Select</span>
                </th>
              )}
              <th scope="col">Device</th>
              <th scope="col">Registry ID</th>
              <th scope="col">Identifier</th>
              {showOwnerColumn && <th scope="col">Owner</th>}
              <th scope="col">Lifecycle</th>
              <th scope="col">Verification</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {tableDevices.map((device) => {
              const typeLabel =
                deviceTypes.find((item) => item.value === device.type)?.label ??
                'Other';
              const owner = getEffectiveOwner(device, ownershipState);
              const verification = getEffectiveStatus(device, ownershipState);
              const lifecycle = getLifecycleStatus(device, state);
              return (
                <tr key={device.id}>
                  {(canManage || canExport) && (
                    <td>
                      <input
                        aria-label={`Select ${device.brand} ${device.model}`}
                        checked={selectedIds.has(device.id)}
                        onChange={() => toggleSelected(device.id)}
                        type="checkbox"
                      />
                    </td>
                  )}
                  <td>
                    <strong>{device.brand} {device.model}</strong>
                    <small>{typeLabel}</small>
                  </td>
                  <td>{device.registryId ?? device.id}</td>
                  <td>{identifierFor(device)}</td>
                  {showOwnerColumn && (
                    <td>
                      <strong>{owner.ownerName}</strong>
                      <small>{owner.ownerEmail}</small>
                    </td>
                  )}
                  <td>
                    <span className={`lifecycle-badge ${lifecycle.toLowerCase()}`}>
                      {lifecycle.toLowerCase()}
                    </span>
                  </td>
                  <td>
                    <span className={`verification-badge ${verification.toLowerCase()}`}>
                      {verification.toLowerCase()}
                    </span>
                  </td>
                  <td>
                    <button
                      className="table-action"
                      onClick={() => setSelectedDeviceId(device.id)}
                      type="button"
                    >
                      View details
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <section aria-labelledby="devices-heading" className="devices-card">
      <div className="section-heading">
        <div>
          <h2 id="devices-heading">
            {ownerEmailFilter ? 'User devices' : isSelfService ? 'My devices' : 'Device inventory'}
          </h2>
          <p className="muted">
            {ownerEmailFilter
              ? `Devices registered to ${ownerEmailFilter}.`
              : isSelfService
              ? 'View devices registered to your account and update your owner details.'
              : canManage
                ? 'Search, filter, verify ownership, and manage lifecycle states.'
                : 'Search and review registered device details.'}
          </p>
        </div>
        {ownerEmailFilter && onBackToUsers && (
          <button
            className="button button-secondary"
            onClick={onBackToUsers}
            type="button"
          >
            Back to users
          </button>
        )}
        {canRegister && (
          <button
            className="button button-primary add-device-button"
            onClick={onRegister}
            type="button"
          >
            <span aria-hidden="true">＋</span>
            Register device
          </button>
        )}
        {canManage && (
          <label className="button button-secondary csv-import-button">
            <span aria-hidden="true">⇧</span>
            {isImporting ? 'Importing…' : 'Import CSV'}
            <input
              accept=".csv,text/csv"
              disabled={isImporting}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  void handleCsvImport(file);
                }
                event.target.value = '';
              }}
              type="file"
            />
          </label>
        )}
      </div>

      <div className="inventory-toolbar">
        <label className="search-field">
          <span>Search inventory</span>
          <input
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Brand, model, owner, IMEI, serial, MAC, or BIOS UUID"
            value={query}
          />
        </label>
        <label className="filter-field">
          <span>Device type</span>
          <select
            onChange={(event) => setTypeFilter(event.target.value)}
            value={typeFilter}
          >
            <option value="ALL">All types</option>
            {deviceTypes.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="filter-field">
          <span>Lifecycle</span>
          <select
            onChange={(event) => setLifecycleFilter(event.target.value)}
            value={lifecycleFilter}
          >
            <option value="ALL">All statuses</option>
            {lifecycleStatuses.map((status) => (
              <option key={status} value={status}>
                {status.toLowerCase()}
              </option>
            ))}
          </select>
        </label>
      </div>

      {(canManage || canExport) && selectedIds.size > 0 && (
        <div className="bulk-toolbar">
          <strong>{selectedIds.size} selected</strong>
          {canManage && (
            <>
              <button onClick={() => setBulkLifecycle('LOST')} type="button">
                Mark lost
              </button>
              <button onClick={() => setBulkLifecycle('STOLEN')} type="button">
                Mark stolen
              </button>
              <button onClick={() => setBulkLifecycle('RETIRED')} type="button">
                Retire
              </button>
            </>
          )}
          {canExport && (
            <button onClick={exportSelected} type="button">
              Export selected CSV
            </button>
          )}
        </div>
      )}

      {isLoading && <p className="list-message">Loading devices…</p>}
      {error && (
        <p className="form-error list-message" role="alert">
          {error}
        </p>
      )}
      {importMessage && (
        <p className="import-message" role="status">
          {importMessage}
        </p>
      )}
      {ownerDirectoryError && shouldGroupDevices && (
        <p className="form-error list-message" role="alert">
          {ownerDirectoryError}
        </p>
      )}
      {!isLoading && !error && filteredDevices.length === 0 && (
        <div className="empty-state devices-empty">
          <span className="empty-icon" aria-hidden="true">▣</span>
          <h3>No matching devices</h3>
          <p>
            {isSelfService
              ? 'You have not registered any devices yet.'
              : ownerEmailFilter
                ? 'This user has no devices yet.'
              : 'Adjust the filters or register a new device.'}
          </p>
          {canRegister && (
            <button
              className="button button-secondary"
              onClick={onRegister}
              type="button"
            >
              Register device
            </button>
          )}
        </div>
      )}
      {!isLoading && !error && filteredDevices.length > 0 && (
        <div className="device-groups">
          {shouldGroupDevices ? (
            groupedDevices.map((group) => (
              <section className="device-owner-group" key={group.ownerEmail}>
                <div className="device-owner-heading">
                  <div>
                    <h3>{group.ownerName}</h3>
                    <p>{group.ownerEmail}</p>
                  </div>
                  <span className="device-count-badge">
                    {group.devices.length} {group.devices.length === 1 ? 'device' : 'devices'}
                  </span>
                </div>
                {renderDeviceTable(group.devices, false)}
              </section>
            ))
          ) : (
            renderDeviceTable(filteredDevices, true)
          )}
        </div>
      )}

      {selectedDevice && (
        <section className="device-detail" aria-labelledby="device-detail-heading">
          <div className="section-heading">
            <div>
              <h2 id="device-detail-heading">
                {selectedDevice.brand} {selectedDevice.model}
              </h2>
              <p className="muted">
                Registered {displayDate(selectedDevice.registeredAt)} ·{' '}
                {identifierFor(selectedDevice)}
              </p>
            </div>
            <button
              className="button button-secondary"
              onClick={() => setSelectedDeviceId(null)}
              type="button"
            >
              Close details
            </button>
          </div>
          <div className="device-detail-grid">
            <article>
              <h3>Device metadata</h3>
              {(() => {
                const metadata = getDeviceMetadata(selectedDevice, state);
                return (
                  <dl>
                    <dt>Manufacturer</dt>
                    <dd>{metadata.manufacturer}</dd>
                    <dt>Operating system</dt>
                    <dd>{metadata.os} {metadata.osVersion}</dd>
                    <dt>Carrier</dt>
                    <dd>{metadata.carrier ?? 'Not provided'}</dd>
                    <dt>Organization</dt>
                    <dd>{metadata.organization ?? 'Not assigned'}</dd>
                    <dt>Tracking consent</dt>
                    <dd>{metadata.trackingConsent ? 'Granted' : 'Not granted'}</dd>
                  </dl>
                );
              })()}
            </article>
            <article>
              <h3>Identifiers</h3>
              {(() => {
                const metadata = getDeviceMetadata(selectedDevice, state);
                return (
                  <dl>
                    <dt>Registry ID</dt>
                    <dd>{selectedDevice.registryId ?? selectedDevice.id}</dd>
                    <dt>IMEI 1</dt>
                    <dd>{metadata.imei1 ?? selectedDevice.imei ?? '—'}</dd>
                    <dt>IMEI 2</dt>
                    <dd>{metadata.imei2 ?? '—'}</dd>
                    <dt>Serial number</dt>
                    <dd>{selectedDevice.serialNumber ?? '—'}</dd>
                    <dt>MAC address</dt>
                    <dd>{metadata.macAddress ?? '—'}</dd>
                    <dt>BIOS UUID</dt>
                    <dd>{metadata.biosUuid ?? '—'}</dd>
                  </dl>
                );
              })()}
            </article>
            {canManage && (
              <article>
                <h3>Lifecycle state machine</h3>
                <p className="muted">
                  Current state:{' '}
                  <strong>{getLifecycleStatus(selectedDevice, state)}</strong>
                </p>
                <div className="lifecycle-actions">
                  {lifecycleStatuses.map((status) => (
                    <button
                      className="button button-secondary"
                      disabled={
                        getLifecycleStatus(selectedDevice, state) === status
                      }
                      key={status}
                      onClick={() => setLifecycle(selectedDevice, status)}
                      type="button"
                    >
                      {status.toLowerCase()}
                    </button>
                  ))}
                </div>
              </article>
            )}
          </div>
        </section>
      )}

      {selectedDevice && isSelfService && (
        <form
          className="device-detail"
          onSubmit={saveOwnerDetails}
          aria-labelledby="owner-details-heading"
        >
          <div className="section-heading">
            <div>
              <h2 id="owner-details-heading">
                Update your details for {selectedDevice.brand}{' '}
                {selectedDevice.model}
              </h2>
              <p className="muted">
                The account email is fixed to keep this device linked to you.
              </p>
            </div>
          </div>
          <div className="form-grid">
            <label className="form-field">
              <span>Name</span>
              <input
                autoComplete="name"
                defaultValue={getEffectiveOwner(selectedDevice, ownershipState).ownerName}
                maxLength={120}
                name="ownerName"
                required
              />
            </label>
            <label className="form-field">
              <span>Account email</span>
              <input readOnly value={ownerEmail} />
            </label>
            <label className="form-field">
              <span>Phone</span>
              <input
                autoComplete="tel"
                defaultValue={
                  getEffectiveOwner(selectedDevice, ownershipState).ownerPhone
                }
                maxLength={32}
                name="ownerPhone"
                type="tel"
              />
            </label>
          </div>
          {ownerUpdateMessage && (
            <p className="workflow-note" role="status">{ownerUpdateMessage}</p>
          )}
          <button className="button button-primary" type="submit">
            Save my details
          </button>
        </form>
      )}

      {selectedDevice && isSelfService && (
        <section
          aria-labelledby="status-report-heading"
          className="device-detail status-report-card"
        >
          <div className="section-heading">
            <div>
              <h2 id="status-report-heading">Report a device status</h2>
              <p className="muted">
                Notify the System Administrator if this device is lost, stolen,
                or no longer in use.
              </p>
            </div>
          </div>
          {state.deviceStatusReports.some(
            (report) =>
              report.deviceId === selectedDevice.id &&
              report.decision === 'PENDING',
          ) ? (
            <p className="workflow-note" role="status">
              Your status report is waiting for administrator review.
            </p>
          ) : (
            <div className="status-report-actions">
              <button
                className="button button-secondary"
                onClick={() => reportDeviceStatus(selectedDevice, 'LOST')}
                type="button"
              >
                Report lost
              </button>
              <button
                className="button button-secondary"
                onClick={() => reportDeviceStatus(selectedDevice, 'STOLEN')}
                type="button"
              >
                Report stolen
              </button>
              <button
                className="button button-secondary"
                onClick={() => reportDeviceStatus(selectedDevice, 'RETIRED')}
                type="button"
              >
                No longer in use
              </button>
            </div>
          )}
        </section>
      )}

      {selectedDevice && canManage && (
        <OwnershipWorkflow
          device={selectedDevice}
          onAudit={auditOwnership}
          onClose={() => setSelectedDeviceId(null)}
          onUpdate={setOwnershipState}
          state={ownershipState}
        />
      )}

      {canManage && ownershipState.conflicts.length > 0 && (
        <section className="conflict-log" aria-labelledby="conflict-log-heading">
          <h2 id="conflict-log-heading">Conflict resolution log</h2>
          <p className="muted">
            Administrative decisions recorded by the frontend demo.
          </p>
          <div className="conflict-log-list">
            {ownershipState.conflicts.map((conflict) => (
              <article key={conflict.id}>
                <strong>{conflict.identifier}</strong>
                <span>
                  {conflict.resolution.replaceAll('_', ' ').toLowerCase()}
                </span>
                <small>
                  {conflict.existingOwnerEmail} → {conflict.claimedOwnerEmail}
                </small>
              </article>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
