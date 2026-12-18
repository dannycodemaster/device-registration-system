import { FormEvent, useState } from 'react';
import { createDevice, listDevices } from './api';
import {
  initiateTransfer,
  recordConflictResolution,
  reassignOwnership,
  type ConflictResolution,
} from './ownership';
import {
  appendAudit,
  getDeviceMetadata,
  updateFrontendState,
  type DeviceMetadata,
  type FrontendState,
  type UserProfile,
} from '../frontendState';
import {
  deviceTypes,
  type CreateDeviceInput,
  type RegisteredDevice,
} from './types';

type DeviceRegistrationFormProps = {
  actor: string;
  canResolveConflicts: boolean;
  defaultOwner?: UserProfile & { email: string; organizationName?: string };
  isSelfService: boolean;
  ownerEmail: string;
  ownerProfile: UserProfile;
  onCancel: () => void;
  onRegistered: () => void;
  onStateChange: (state: FrontendState) => void;
  state: FrontendState;
};

type ConflictDetails = {
  existingDevice: RegisteredDevice;
  input: CreateDeviceInput;
  identifier: string;
};

function localDate(): string {
  const today = new Date();
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
  return today.toISOString().slice(0, 10);
}

function createDemoMacAddress(): string {
  const pairs = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(pairs);
  } else {
    for (let index = 0; index < pairs.length; index += 1) {
      pairs[index] = Math.floor(Math.random() * 256);
    }
  }
  pairs[0] = (pairs[0] & 0xfe) | 0x02;
  return Array.from(pairs, (value) =>
    value.toString(16).padStart(2, '0').toUpperCase(),
  ).join(':');
}

function findDuplicate(
  input: CreateDeviceInput,
  devices: RegisteredDevice[],
  frontendState: FrontendState,
  metadata: DeviceMetadata,
): ConflictDetails | null {
  const identifiers = [
    input.imei,
    input.imei2,
    input.serialNumber,
    input.assetTag,
    input.macAddress,
    input.biosUuid,
    metadata.imei1,
    metadata.imei2,
    metadata.macAddress,
    metadata.biosUuid,
  ].filter((item): item is string => Boolean(item));

  for (const existingDevice of devices) {
    const metadata = getDeviceMetadata(existingDevice, frontendState);
    const existingIdentifiers = [
      existingDevice.imei,
      existingDevice.imei2,
      existingDevice.serialNumber,
      existingDevice.assetTag,
      existingDevice.macAddress,
      existingDevice.biosUuid,
      metadata.imei1,
      metadata.imei2,
      metadata.macAddress,
      metadata.biosUuid,
    ].filter((item): item is string => Boolean(item));

    const identifier = identifiers.find((item) =>
      existingIdentifiers.some(
        (existing) => existing.toUpperCase() === item.toUpperCase(),
      ),
    );
    if (identifier) {
      return { existingDevice, input, identifier };
    }
  }

  return null;
}

export default function DeviceRegistrationForm({
  actor,
  canResolveConflicts,
  defaultOwner,
  isSelfService,
  ownerEmail,
  ownerProfile,
  onCancel,
  onRegistered,
  onStateChange,
  state,
}: DeviceRegistrationFormProps) {
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [conflict, setConflict] = useState<ConflictDetails | null>(null);
  const [demoMacAddress] = useState(createDemoMacAddress);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    const formData = new FormData(event.currentTarget);
    const read = (field: string) => String(formData.get(field) ?? '').trim();
    const typeValue = read('type');
    const selectedType = deviceTypes.find((item) => item.value === typeValue);
    if (!selectedType) {
      setError('Select a valid device type.');
      return;
    }

    const imei1 = read('imei1');
    const imei2 = read('imei2');
    const macAddress = read('macAddress');
    const biosUuid = read('biosUuid');
    const manufacturer = read('manufacturer');
    const os = read('os');
    const osVersion = read('osVersion');
    const carrier = read('carrier');
    const organization = read('organization');
    const invitationCode = read('invitationCode');
    const registrationMode = isSelfService
      ? 'SELF_SERVICE'
      : read('registrationMode');
    const serialNumber = read('serialNumber');
    const assetTag = read('assetTag');
    if (!imei1 && !imei2 && !serialNumber && !assetTag && !macAddress && !biosUuid) {
      setError('Enter at least one device identifier.');
      return;
    }

    const input: CreateDeviceInput = {
      type: selectedType.value,
      brand: manufacturer,
      model: read('model'),
      ...(imei1 ? { imei: imei1 } : {}),
      ...(imei2 ? { imei2 } : {}),
      ...(serialNumber ? { serialNumber } : {}),
      ...(assetTag ? { assetTag } : {}),
      ...(macAddress ? { macAddress } : {}),
      ...(biosUuid ? { biosUuid } : {}),
      ownerName: isSelfService ? ownerProfile.name : read('ownerName'),
      ownerEmail: isSelfService ? ownerEmail : read('ownerEmail'),
      ...((isSelfService ? ownerProfile.phone : read('ownerPhone'))
        ? {
            ownerPhone: isSelfService
              ? ownerProfile.phone
              : read('ownerPhone'),
          }
        : {}),
      registeredAt: read('registeredAt'),
    };

    const metadata: DeviceMetadata = {
      manufacturer,
      os,
      osVersion,
      ...(imei1 ? { imei1 } : {}),
      ...(imei2 ? { imei2 } : {}),
      ...(macAddress ? { macAddress } : {}),
      ...(biosUuid ? { biosUuid } : {}),
      ...(carrier ? { carrier } : {}),
      ...(organization ? { organization } : {}),
      registrationMode:
        registrationMode === 'SELF_SERVICE' ? 'SELF_SERVICE' : 'ADMIN',
      ...(invitationCode ? { invitationCode } : {}),
      trackingConsent: formData.get('trackingConsent') === 'on',
    };

    setIsSubmitting(true);
    try {
      const devices = await listDevices();
      const duplicate = findDuplicate(input, devices, state, metadata);
      if (duplicate) {
        setConflict(duplicate);
        return;
      }

      const created = await createDevice(input);
      const withMetadata = updateFrontendState((current) => ({
        ...current,
        metadata: {
          ...current.metadata,
          [created.id]: metadata,
        },
      }));
      onStateChange(withMetadata);
      const withAudit = appendAudit(
        actor,
        'DEVICE_REGISTERED',
        `${manufacturer} ${read('model')}`,
        `Created pending registration via ${metadata.registrationMode.toLowerCase()} flow.`,
      );
      onStateChange(withAudit);
      onRegistered();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not register this device. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function resolveConflict(resolution: ConflictResolution) {
    if (!conflict || !canResolveConflicts) {
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      if (resolution === 'REASSIGNED') {
        reassignOwnership(
          conflict.existingDevice.id,
          conflict.input.ownerName,
          conflict.input.ownerEmail,
        );
      }

      if (resolution === 'TRANSFER_AUTHORIZED') {
        initiateTransfer(
          conflict.existingDevice.id,
          conflict.existingDevice.ownerEmail,
          conflict.input.ownerEmail,
        );
      }

      recordConflictResolution({
        deviceId: conflict.existingDevice.id,
        identifier: conflict.identifier,
        existingOwnerEmail: conflict.existingDevice.ownerEmail,
        claimedOwnerEmail: conflict.input.ownerEmail,
        resolution,
      });
      const withAudit = appendAudit(
        actor,
        'CONFLICT_RESOLVED',
        conflict.identifier,
        `Administrative resolution: ${resolution}.`,
      );
      onStateChange(withAudit);
      onRegistered();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not record the conflict resolution.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="registration-card" aria-labelledby="registration-heading">
      <div className="section-heading">
        <div>
          <h2 id="registration-heading">Device details</h2>
          <p className="muted">Fields marked required must be completed.</p>
        </div>
        <span className="quiet-badge">Ownership: pending verification</span>
      </div>

      <form className="device-form" onSubmit={handleSubmit}>
        <div className="form-section">
          <h3>Device information</h3>
          <div className="form-grid">
            {!isSelfService && (
              <>
                <label className="form-field">
                  <span>Registration mode <b aria-hidden="true">*</b></span>
                  <select name="registrationMode" required defaultValue="ADMIN">
                    <option value="ADMIN">Admin registration</option>
                    <option value="SELF_SERVICE">
                      Self-service owner enrollment
                    </option>
                  </select>
                </label>
                <label className="form-field">
                  <span>Invitation code</span>
                  <input
                    autoComplete="off"
                    maxLength={120}
                    name="invitationCode"
                    placeholder="QR or registration code"
                  />
                </label>
              </>
            )}
            <label className="form-field">
              <span>Device type <b aria-hidden="true">*</b></span>
              <select name="type" required defaultValue="PHONE">
                {deviceTypes.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>Manufacturer <b aria-hidden="true">*</b></span>
              <input
                autoComplete="off"
                maxLength={100}
                name="manufacturer"
                placeholder="e.g. Apple"
                required
              />
            </label>
            <label className="form-field">
              <span>Model <b aria-hidden="true">*</b></span>
              <input
                autoComplete="off"
                maxLength={100}
                name="model"
                placeholder="e.g. iPhone 15"
                required
              />
            </label>
            <label className="form-field">
              <span>IMEI 1</span>
              <input
                autoComplete="off"
                inputMode="numeric"
                maxLength={15}
                name="imei1"
                pattern="[0-9]{15}"
                placeholder="15 digits"
                title="Enter exactly 15 digits"
              />
            </label>
            <label className="form-field">
              <span>IMEI 2</span>
              <input
                autoComplete="off"
                inputMode="numeric"
                maxLength={15}
                name="imei2"
                pattern="[0-9]{15}"
                placeholder="15 digits"
                title="Enter exactly 15 digits"
              />
            </label>
            <label className="form-field">
              <span>Serial number</span>
              <input
                autoComplete="off"
                maxLength={120}
                name="serialNumber"
                placeholder="Device serial number"
              />
            </label>
            <label className="form-field">
              <span>Asset tag</span>
              <input
                autoComplete="off"
                maxLength={120}
                name="assetTag"
                placeholder="Organization asset tag"
              />
            </label>
            <label className="form-field">
              <span>MAC address</span>
              <input
                autoComplete="off"
                defaultValue={demoMacAddress}
                maxLength={17}
                name="macAddress"
                placeholder="Auto-generated demo MAC"
              />
            </label>
            <label className="form-field">
              <span>BIOS UUID</span>
              <input
                autoComplete="off"
                maxLength={120}
                name="biosUuid"
                placeholder="Windows BIOS UUID"
              />
            </label>
            <label className="form-field">
              <span>Operating system <b aria-hidden="true">*</b></span>
              <input
                autoComplete="off"
                maxLength={100}
                name="os"
                placeholder="e.g. Android, iOS, Windows"
                required
              />
            </label>
            <label className="form-field">
              <span>OS version <b aria-hidden="true">*</b></span>
              <input
                autoComplete="off"
                maxLength={100}
                name="osVersion"
                placeholder="e.g. 15.4"
                required
              />
            </label>
            <label className="form-field">
              <span>Carrier</span>
              <input
                autoComplete="off"
                maxLength={100}
                name="carrier"
                placeholder="Optional"
              />
            </label>
            <label className="form-field">
              <span>Organization / unit</span>
              <input
                autoComplete="organization"
                defaultValue={defaultOwner?.organizationName ?? ''}
                maxLength={120}
                name="organization"
                placeholder="Optional"
              />
            </label>
          </div>
          <p className="form-help">
            Enter at least one unique identifier. IMEI values must contain
            exactly 15 digits. A unique demo MAC address is generated automatically.
          </p>
        </div>

        <div className="form-section">
          <h3>Owner information</h3>
          <div className="form-grid">
            <label className="form-field">
              <span>Owner name <b aria-hidden="true">*</b></span>
              <input
                autoComplete="name"
                defaultValue={
                  isSelfService
                    ? ownerProfile.name
                    : defaultOwner?.name ?? ''
                }
                maxLength={120}
                name="ownerName"
                readOnly={isSelfService}
                required
              />
            </label>
            <label className="form-field">
              <span>Owner email <b aria-hidden="true">*</b></span>
              <input
                autoComplete="email"
                defaultValue={
                  isSelfService
                    ? ownerEmail
                    : defaultOwner?.email ?? ''
                }
                maxLength={255}
                name="ownerEmail"
                readOnly={isSelfService}
                required
                type="email"
              />
            </label>
            <label className="form-field">
              <span>Owner phone</span>
              <input
                autoComplete="tel"
                defaultValue={
                  isSelfService
                    ? ownerProfile.phone
                    : defaultOwner?.phone ?? ''
                }
                maxLength={32}
                name="ownerPhone"
                placeholder="Optional"
                readOnly={isSelfService}
                type="tel"
              />
            </label>
            <label className="form-field">
              <span>Registration date <b aria-hidden="true">*</b></span>
              <input
                defaultValue={localDate()}
                name="registeredAt"
                required
                type="date"
              />
            </label>
          </div>

          <div className="form-section">
            <h3>Consent & tracking</h3>
            <label className="consent-check">
              <input name="trackingConsent" type="checkbox" />
              <span>
                The owner has explicitly granted consent for future location
                tracking. No location data is collected by this MVP frontend.
              </span>
            </label>
          </div>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {conflict && (
          <section className="conflict-resolution" aria-labelledby="conflict-heading">
            <span className="conflict-alert">Registration paused</span>
            <h3 id="conflict-heading">Duplicate identifier conflict</h3>
            {canResolveConflicts ? (
              <p>
                <strong>{conflict.identifier}</strong> is already linked to{' '}
                {conflict.existingDevice.ownerName} (
                {conflict.existingDevice.ownerEmail}).
              </p>
            ) : (
              <p>
                <strong>{conflict.identifier}</strong> is already registered.
              </p>
            )}
            <p className="muted">
              {canResolveConflicts
                ? 'Choose an administrative action before the registration can continue.'
                : 'This identifier is already registered. Contact a System Administrator for help.'}
            </p>
            {canResolveConflicts && (
              <div className="conflict-actions">
                <button
                  className="button button-secondary"
                  disabled={isSubmitting}
                  onClick={() => resolveConflict('REJECTED')}
                  type="button"
                >
                  Reject
                </button>
                <button
                  className="button button-secondary"
                  disabled={isSubmitting}
                  onClick={() => resolveConflict('REASSIGNED')}
                  type="button"
                >
                  Reassign
                </button>
                <button
                  className="button button-primary"
                  disabled={isSubmitting}
                  onClick={() => resolveConflict('TRANSFER_AUTHORIZED')}
                  type="button"
                >
                  Authorize transfer
                </button>
              </div>
            )}
          </section>
        )}

        <div className="form-actions">
          <button
            className="button button-secondary"
            disabled={isSubmitting}
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
          <button
            className="button button-primary form-submit"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? 'Saving…' : 'Save device'}
          </button>
        </div>
      </form>
    </section>
  );
}
