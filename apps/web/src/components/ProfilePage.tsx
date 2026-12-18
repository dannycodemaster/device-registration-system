import { FormEvent, useState } from 'react';
import type { UserProfile } from '../frontendState';

type ProfilePageProps = {
  email: string;
  profile: UserProfile;
  onSave: (profile: UserProfile) => void;
};

export default function ProfilePage({
  email,
  profile,
  onSave,
}: ProfilePageProps) {
  const [message, setMessage] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave({
      name: String(form.get('name') ?? '').trim(),
      phone: String(form.get('phone') ?? '').trim(),
    });
    setMessage('Profile updated.');
  }

  return (
    <section className="settings-card" aria-labelledby="profile-heading">
      <div className="section-heading">
        <div>
          <h2 id="profile-heading">My profile</h2>
          <p className="muted">
            Update the contact details used for your self-service device
            registrations.
          </p>
        </div>
      </div>
      <form className="deletion-form" onSubmit={handleSubmit}>
        <label className="form-field">
          <span>Name</span>
          <input
            autoComplete="name"
            defaultValue={profile.name}
            maxLength={120}
            name="name"
            required
          />
        </label>
        <label className="form-field">
          <span>Account email</span>
          <input autoComplete="email" readOnly value={email} />
        </label>
        <label className="form-field">
          <span>Phone</span>
          <input
            autoComplete="tel"
            defaultValue={profile.phone}
            maxLength={32}
            name="phone"
            type="tel"
          />
        </label>
        <button className="button button-primary" type="submit">
          Save profile
        </button>
      </form>
      {message && <p className="workflow-note" role="status">{message}</p>}
    </section>
  );
}
