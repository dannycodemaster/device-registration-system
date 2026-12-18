import { FormEvent, useState } from 'react';
import {
  acceptTransfer,
  getEffectiveOwner,
  getEffectiveStatus,
  initiateTransfer,
  updateOwnershipState,
  type OwnershipState,
} from './ownership';
import type { RegisteredDevice } from './types';
import type { AuditAction } from '../frontendState';

type OwnershipWorkflowProps = {
  device: RegisteredDevice;
  state: OwnershipState;
  onClose: () => void;
  onAudit: (action: AuditAction, entity: string, details: string) => void;
  onUpdate: (state: OwnershipState) => void;
};

export default function OwnershipWorkflow({
  device,
  state,
  onClose,
  onAudit,
  onUpdate,
}: OwnershipWorkflowProps) {
  const [transferError, setTransferError] = useState('');
  const [confirmationError, setConfirmationError] = useState('');
  const confirmation = state.confirmations[device.id];
  const effectiveOwner = getEffectiveOwner(device, state);
  const effectiveStatus = getEffectiveStatus(device, state);
  const requests = state.transfers.filter(
    (request) => request.deviceId === device.id,
  );

  function apply(update: (current: OwnershipState) => OwnershipState) {
    try {
      const next = updateOwnershipState(update);
      onUpdate(next);
      setConfirmationError('');
      setTransferError('');
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message
          : 'Could not save the ownership workflow.';
      setConfirmationError(message);
    }
  }

  function sendConfirmation() {
    apply((current) => ({
      ...current,
      confirmations: {
        ...current.confirmations,
        [device.id]: {
          status: 'PENDING',
          emailSentAt: new Date().toISOString(),
        },
      },
    }));
    onAudit(
      'OWNERSHIP_CONFIRMED',
      `${device.brand} ${device.model}`,
      `Ownership confirmed for ${effectiveOwner.ownerEmail}.`,
    );
  }

  function selectProof(fileName: string) {
    apply((current) => ({
      ...current,
      confirmations: {
        ...current.confirmations,
        [device.id]: {
          ...current.confirmations[device.id],
          status: 'PENDING',
          proofFileName: fileName,
        },
      },
    }));
  }

  function confirmOwnership() {
    if (!confirmation?.emailSentAt) {
      setConfirmationError('Send the confirmation email before confirming.');
      return;
    }

    apply((current) => ({
      ...current,
      confirmations: {
        ...current.confirmations,
        [device.id]: {
          ...current.confirmations[device.id],
          status: 'ACTIVE',
          confirmedAt: new Date().toISOString(),
        },
      },
    }));
  }

  function handleTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTransferError('');

    const form = new FormData(event.currentTarget);
    const recipient = String(form.get('recipientEmail') ?? '')
      .trim()
      .toLowerCase();
    if (!recipient) {
      setTransferError('Enter the recipient email address.');
      return;
    }

    try {
      const next = initiateTransfer(
        device.id,
        effectiveOwner.ownerEmail,
        recipient,
      );
      onUpdate(next);
      onAudit(
        'TRANSFER_INITIATED',
        `${device.brand} ${device.model}`,
        `Transfer requested from ${effectiveOwner.ownerEmail} to ${recipient}.`,
      );
      event.currentTarget.reset();
    } catch (caught) {
      setTransferError(
        caught instanceof Error
          ? caught.message
          : 'Could not initiate the transfer.',
      );
    }
  }

  function accept(requestId: string) {
    const request = requests.find((item) => item.id === requestId);
    if (!request) {
      return;
    }

    try {
      const next = acceptTransfer(
        request,
        request.toEmail.split('@')[0].replace(/[._-]+/g, ' '),
      );
      onUpdate(next);
      onAudit(
        'TRANSFER_ACCEPTED',
        `${device.brand} ${device.model}`,
        `Transfer accepted by ${request.toEmail}.`,
      );
    } catch (caught) {
      setTransferError(
        caught instanceof Error
          ? caught.message
          : 'Could not accept the transfer.',
      );
    }
  }

  return (
    <section className="ownership-workflow" aria-labelledby="ownership-heading">
      <div className="section-heading">
        <div>
          <h2 id="ownership-heading">Ownership workflow</h2>
          <p className="muted">
            {device.brand} {device.model} · {effectiveOwner.ownerEmail}
          </p>
        </div>
        <button className="button button-secondary" onClick={onClose} type="button">
          Close
        </button>
      </div>

      <div className="ownership-grid">
        <article className="ownership-section">
          <div className="ownership-section-heading">
            <h3>Ownership confirmation</h3>
            <span className={`verification-badge ${effectiveStatus.toLowerCase()}`}>
              {effectiveStatus.toLowerCase()}
            </span>
          </div>
          <p>
            Send an automated confirmation email to the claimed owner. A proof
            of purchase is optional.
          </p>
          <div className="workflow-actions">
            <button
              className="button button-secondary"
              disabled={Boolean(confirmation?.emailSentAt)}
              onClick={sendConfirmation}
              type="button"
            >
              {confirmation?.emailSentAt
                ? 'Confirmation email sent'
                : 'Send confirmation email'}
            </button>
            <label className="proof-upload">
              <span>Proof of purchase</span>
              <input
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(event) =>
                  event.target.files?.[0] &&
                  selectProof(event.target.files[0].name)
                }
                type="file"
              />
            </label>
          </div>
          {confirmation?.proofFileName && (
            <p className="workflow-note">
              Proof selected: {confirmation.proofFileName}
            </p>
          )}
          <button
            className="button button-primary"
            disabled={effectiveStatus === 'ACTIVE'}
            onClick={confirmOwnership}
            type="button"
          >
            {effectiveStatus === 'ACTIVE'
              ? 'Ownership active'
              : 'Confirm ownership'}
          </button>
          {confirmationError && (
            <p className="form-error" role="alert">
              {confirmationError}
            </p>
          )}
        </article>

        <article className="ownership-section">
          <h3>Peer-to-peer transfer</h3>
          <p>
            The current owner can request a transfer. The recipient accepts from
            their unique link.
          </p>
          <form className="transfer-form" onSubmit={handleTransfer}>
            <label className="form-field">
              <span>Recipient email</span>
              <input
                autoComplete="email"
                name="recipientEmail"
                required
                type="email"
              />
            </label>
            <button className="button button-primary" type="submit">
              Initiate transfer
            </button>
          </form>
          {transferError && (
            <p className="form-error" role="alert">
              {transferError}
            </p>
          )}
          {requests.length > 0 && (
            <div className="transfer-history">
              <h4>Transfer records</h4>
              {requests.map((request) => {
                const acceptance = state.acceptances.find(
                  (item) => item.requestId === request.id,
                );
                return (
                  <div className="transfer-record" key={request.id}>
                    <strong>{request.toEmail}</strong>
                    <small>
                      {acceptance ? 'Accepted' : 'Awaiting recipient acceptance'}
                    </small>
                    {!acceptance && (
                      <a
                        href={`#accept-transfer-${request.id}`}
                        onClick={(event) => {
                          event.preventDefault();
                          accept(request.id);
                        }}
                      >
                        Accept transfer link
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
