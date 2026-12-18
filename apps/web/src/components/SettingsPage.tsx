import { FormEvent, useState } from 'react';
import {
  appendAudit,
  roleLabels,
  type DemoRole,
  type FrontendState,
  type NotificationSettings,
} from '../frontendState';

type SettingsPageProps = {
  actor: string;
  role: DemoRole;
  state: FrontendState;
  onStateChange: (state: FrontendState) => void;
};

export default function SettingsPage({
  actor,
  role,
  state,
  onStateChange,
}: SettingsPageProps) {
  const [message, setMessage] = useState('');

  function toggleNotification(key: keyof NotificationSettings) {
    const next = {
      ...state,
      notificationSettings: {
        ...state.notificationSettings,
        [key]: !state.notificationSettings[key],
      },
    };
    onStateChange(next);
  }

  function requestDeletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const reason = String(form.get('reason') ?? '').trim();
    if (!email || !reason) {
      setMessage('Complete the email and deletion reason.');
      return;
    }

    const next = appendAudit(
      actor,
      'DATA_DELETION_REQUESTED',
      email,
      reason,
    );
    const withRequest = {
      ...next,
      deletionRequests: [
        ...next.deletionRequests,
        {
          id: `deletion-${Date.now()}`,
          requestedAt: new Date().toISOString(),
          email,
          reason,
        },
      ],
    };
    onStateChange(withRequest);
    event.currentTarget.reset();
    setMessage('Deletion request recorded for privacy review.');
  }

  return (
    <section className="settings-card" aria-labelledby="settings-heading">
      <div className="section-heading">
        <div>
          <h2 id="settings-heading">Governance & privacy</h2>
          <p className="muted">
            RBAC, notifications, consent, and GDPR controls.
          </p>
        </div>
        <span className="quiet-badge">{roleLabels[role]}</span>
      </div>

      <div className="settings-grid">
        <article>
          <h3>Role-based access control</h3>
          <p>
            Least-privilege roles govern registration, approval, management,
            and audit access.
          </p>
          <ul>
            {Object.entries(roleLabels).map(([value, label]) => (
              <li className={value === role ? 'current-role' : ''} key={value}>
                {label}
                {value === role && <span>Current role</span>}
              </li>
            ))}
          </ul>
        </article>

        <article>
          <h3>Email notifications</h3>
          <p>Configure alerts for operational events.</p>
          {(
            [
              ['approvals', 'Registration approvals'],
              ['conflicts', 'Duplicate conflicts'],
              ['lifecycleChanges', 'Lifecycle changes'],
              ['transferRequests', 'Transfer requests'],
            ] as const
          ).map(([key, label]) => (
            <label className="toggle-row" key={key}>
              <span>{label}</span>
              <input
                checked={state.notificationSettings[key]}
                onChange={() => toggleNotification(key)}
                type="checkbox"
              />
            </label>
          ))}
        </article>

        <article>
          <h3>Tracking consent & privacy</h3>
          <p>
            Location tracking is disabled by default and requires explicit
            runtime consent. This MVP does not collect GPS coordinates.
          </p>
          <div className="privacy-note">
            <strong>Privacy by design</strong>
            <span>Default opt-out · Data minimization · Retention review</span>
          </div>
        </article>

        <article>
          <h3>Data subject deletion request</h3>
          <p>Submit a GDPR deletion request for privacy review.</p>
          <form className="deletion-form" onSubmit={requestDeletion}>
            <label className="form-field">
              <span>Account email</span>
              <input name="email" required type="email" />
            </label>
            <label className="form-field">
              <span>Deletion reason</span>
              <textarea name="reason" required rows={3} />
            </label>
            <button className="button button-secondary" type="submit">
              Request deletion
            </button>
          </form>
          {message && <p className="workflow-note">{message}</p>}
        </article>
      </div>
    </section>
  );
}
