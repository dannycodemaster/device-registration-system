import { FormEvent, useEffect, useState } from 'react';
import {
  deleteUser as deleteUserAccount,
  listUsers,
  registerUser,
} from '../users/api';
import type { AccountType, RegisteredUser } from '../users/types';

type RegisteredUsersPageProps = {
  onAddDevice: (user: RegisteredUser) => void;
  onViewDevices: (user: RegisteredUser) => void;
};

export default function RegisteredUsersPage({
  onAddDevice,
  onViewDevices,
}: RegisteredUsersPageProps) {
  const [users, setUsers] = useState<RegisteredUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [adding, setAdding] = useState(false);
  const [accountType, setAccountType] = useState<AccountType>('INDIVIDUAL');
  const [saving, setSaving] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);

  async function refreshUsers(signal?: AbortSignal) {
    try {
      setUsers(await listUsers(signal));
      setError('');
    } catch (caught) {
      if (!signal?.aborted) {
        setError(
          caught instanceof Error
            ? caught.message
            : 'Could not load registered users.',
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void refreshUsers(controller.signal);
    return () => controller.abort();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    setNotice('');

    try {
      await registerUser({
        accountType,
        name: String(form.get('name') ?? '').trim(),
        email: String(form.get('email') ?? '').trim(),
        password: String(form.get('password') ?? ''),
        organizationName: String(form.get('organizationName') ?? '').trim(),
        phone: String(form.get('phone') ?? '').trim(),
      });
      setNotice('Account registered successfully.');
      setAdding(false);
      await refreshUsers();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not register the account.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteUser(user: RegisteredUser) {
    const confirmed = window.confirm(
      `Delete ${user.name} (${user.email})? Their devices and owner details will remain in the inventory.`,
    );
    if (!confirmed) {
      return;
    }

    setDeletingUserId(user.id);
    setError('');
    setNotice('');
    try {
      await deleteUserAccount(user.id);
      setUsers((current) => current.filter((item) => item.id !== user.id));
      setNotice(
        `${user.name} was deleted. Their devices remain in the inventory.`,
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not delete the user account.',
      );
    } finally {
      setDeletingUserId(null);
    }
  }

  return (
    <section aria-labelledby="registered-users-heading" className="activity-card">
      <div className="section-heading">
        <div>
          <h2 id="registered-users-heading">Registered users</h2>
          <p className="muted">
            Manage organization and individual accounts stored in the database.
          </p>
        </div>
        {!adding && (
          <button
            className="button button-secondary"
            onClick={() => setAdding(true)}
            type="button"
          >
            + Add user
          </button>
        )}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}

      {adding && (
        <form className="user-create-form" onSubmit={handleSubmit}>
          <div className="form-grid">
            <label className="form-field">
              <span>Account type <b>*</b></span>
              <select
                onChange={(event) =>
                  setAccountType(event.target.value as AccountType)
                }
                value={accountType}
              >
                <option value="INDIVIDUAL">Individual</option>
                <option value="ORGANIZATION">Organization</option>
              </select>
            </label>
            <label className="form-field">
              <span>{accountType === 'ORGANIZATION' ? 'Contact person' : 'Full name'} <b>*</b></span>
              <input autoComplete="name" maxLength={120} name="name" required />
            </label>
            {accountType === 'ORGANIZATION' && (
              <label className="form-field">
                <span>Organization name <b>*</b></span>
                <input
                  autoComplete="organization"
                  maxLength={150}
                  name="organizationName"
                  required
                />
              </label>
            )}
            <label className="form-field">
              <span>Email address <b>*</b></span>
              <input autoComplete="email" maxLength={255} name="email" required type="email" />
            </label>
            <label className="form-field">
              <span>Temporary password <b>*</b></span>
              <input
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                name="password"
                required
                type="password"
              />
            </label>
            <label className="form-field">
              <span>Phone number</span>
              <input autoComplete="tel" maxLength={32} name="phone" type="tel" />
            </label>
          </div>
          <div className="form-actions">
            <button
              className="button button-secondary"
              onClick={() => {
                setAdding(false);
                setError('');
              }}
              type="button"
            >
              Cancel
            </button>
            <button
              className="button button-primary form-submit"
              disabled={saving}
              type="submit"
            >
              {saving ? 'Saving…' : 'Register user'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="muted">Loading registered users…</p>
      ) : error ? null : users.length === 0 ? (
        <div className="empty-state">
          <h3>No registered users yet</h3>
          <p>Add an organization or individual account to get started.</p>
        </div>
      ) : (
        <div className="user-table-wrap">
          <table className="user-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Account type</th>
                <th scope="col">Email</th>
                <th scope="col">Phone</th>
                <th scope="col">Registered</th>
                <th scope="col">Devices</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <strong>{user.name}</strong>
                    {user.organizationName && <small>{user.organizationName}</small>}
                  </td>
                  <td>{user.accountType === 'ORGANIZATION' ? 'Organization' : 'Individual'}</td>
                  <td>{user.email}</td>
                  <td>{user.phone || '—'}</td>
                  <td>{new Date(user.createdAt).toLocaleDateString()}</td>
                  <td>
                    <div className="user-device-actions">
                      <button
                        aria-label={`View devices for ${user.name}`}
                        className="table-action"
                        disabled={deletingUserId !== null}
                        onClick={() => onViewDevices(user)}
                        type="button"
                      >
                        View devices
                      </button>
                      <button
                        aria-label={`Add device for ${user.name}`}
                        className="table-action"
                        disabled={deletingUserId !== null}
                        onClick={() => onAddDevice(user)}
                        type="button"
                      >
                        Add device
                      </button>
                      <button
                        aria-label={`Delete ${user.name}`}
                        className="table-action user-delete-action"
                        disabled={deletingUserId !== null}
                        onClick={() => void handleDeleteUser(user)}
                        type="button"
                      >
                        {deletingUserId === user.id ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
