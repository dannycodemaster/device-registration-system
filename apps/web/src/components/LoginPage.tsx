import { FormEvent, useState } from 'react';
import digitalSolutionsLogo from '../assets/digital-solutions-logo.png';
import type { DemoRole } from '../frontendState';
import { loginUser, registerUser } from '../users/api';
import type { AccountType, RegisteredUser } from '../users/types';

type LoginPageProps = {
  onSignIn: (admin: DemoAdmin) => void;
};

export type DemoAdmin = {
  name: string;
  email: string;
  role: DemoRole;
  accountType?: AccountType;
  organizationName?: string;
  phone?: string;
};

const demoAdmins: DemoAdmin[] = [
  {
    name: 'System Administrator',
    email: 'sysadmin@device-registry.demo',
    role: 'SYSTEM_ADMIN',
  },
  {
    name: 'IT Self-service User',
    email: 'itadmin@device-registry.demo',
    role: 'IT_ADMIN',
  },
  {
    name: 'Organization Self-service User',
    email: 'manager@device-registry.demo',
    role: 'ORG_MANAGER',
  },
  {
    name: 'Device Owner',
    email: 'owner@device-registry.demo',
    role: 'DEVICE_OWNER',
  },
  {
    name: 'Read-only Auditor',
    email: 'auditor@device-registry.demo',
    role: 'AUDITOR',
  },
];

const demoPassword = 'danny@123';

export default function LoginPage({ onSignIn }: LoginPageProps) {
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [accountType, setAccountType] = useState<AccountType>('INDIVIDUAL');
  const [submitting, setSubmitting] = useState(false);

  function registeredAccount(user: RegisteredUser): DemoAdmin {
    return {
      name: user.name,
      email: user.email,
      role: user.accountType === 'ORGANIZATION' ? 'ORG_MANAGER' : 'DEVICE_OWNER',
      accountType: user.accountType,
      organizationName: user.organizationName,
      phone: user.phone,
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim().toLowerCase();
    const password = String(form.get('password') ?? '');

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const user = await registerUser({
          accountType,
          name: String(form.get('name') ?? '').trim(),
          email,
          password,
          organizationName: String(form.get('organizationName') ?? '').trim(),
          phone: String(form.get('phone') ?? '').trim(),
        });
        setError('');
        onSignIn(registeredAccount(user));
        return;
      }

      const demoAccount = demoAdmins.find((item) => item.email === email);
      if (demoAccount) {
        if (password !== demoPassword) {
          setError('The demo email or password is incorrect.');
          return;
        }
        setError('');
        onSignIn(demoAccount);
        return;
      }

      const user = await loginUser(email, password);
      setError('');
      onSignIn(registeredAccount(user));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not complete the request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-intro" aria-label="Device Registry">
        <div className="brand brand-light">
          <img
            alt=""
            aria-hidden="true"
            className="brand-logo"
            src={digitalSolutionsLogo}
          />
          <span>Device Registry</span>
        </div>
        <div className="intro-copy">
          <span className="eyebrow">ADMINISTRATION PORTAL</span>
          <h1>Clarity and control for every registered device.</h1>
          <p>
            A secure workspace for managing device registrations and
            authorization.
          </p>
        </div>
        <div className="intro-footer">
          <span className="status-dot" />
          Built for authorized administrators
        </div>
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="brand brand-dark">
            <img
              alt=""
              aria-hidden="true"
              className="brand-logo"
              src={digitalSolutionsLogo}
            />
            <span>Device Registry</span>
          </div>
          <span className="eyebrow">
            {mode === 'login' ? 'WELCOME BACK' : 'CREATE AN ACCOUNT'}
          </span>
          <h2>
            {mode === 'login' ? 'Sign in to your account' : 'Register your account'}
          </h2>
          <p className="muted">
            {mode === 'login'
              ? 'Enter your account credentials to continue.'
              : 'Choose an organization or individual account.'}
          </p>

          <form className="login-form" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <label htmlFor="accountType">Account type</label>
                <select
                  id="accountType"
                  name="accountType"
                  onChange={(event) =>
                    setAccountType(event.target.value as AccountType)
                  }
                  value={accountType}
                >
                  <option value="INDIVIDUAL">Individual</option>
                  <option value="ORGANIZATION">Organization</option>
                </select>
                <label htmlFor="name">
                  {accountType === 'ORGANIZATION' ? 'Contact person' : 'Full name'}
                </label>
                <input
                  autoComplete="name"
                  id="name"
                  maxLength={120}
                  name="name"
                  placeholder="Your name"
                  required
                />
                {accountType === 'ORGANIZATION' && (
                  <>
                    <label htmlFor="organizationName">Organization name</label>
                    <input
                      autoComplete="organization"
                      id="organizationName"
                      maxLength={150}
                      name="organizationName"
                      placeholder="Organization name"
                      required
                    />
                  </>
                )}
                <label htmlFor="phone">Phone number (optional)</label>
                <input
                  autoComplete="tel"
                  id="phone"
                  maxLength={32}
                  name="phone"
                  placeholder="+1 555 123 4567"
                  type="tel"
                />
              </>
            )}
            <label htmlFor="email">Email address</label>
            <input
              autoComplete={mode === 'login' ? 'username' : 'email'}
              id="email"
              name="email"
              placeholder="admin@company.com"
              required
              type="email"
            />
            <div className="password-label">
              <label htmlFor="password">Password</label>
            </div>
            <input
              autoComplete="off"
              id="password"
              name="password"
              minLength={mode === 'register' ? 8 : undefined}
              placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'}
              required
              type="password"
            />
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="button button-primary"
              disabled={submitting}
              type="submit"
            >
              {submitting
                ? 'Please wait…'
                : mode === 'login'
                  ? 'Sign in'
                  : 'Create account'}
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <button
            className="preview-link"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
            }}
            type="button"
          >
            {mode === 'login'
              ? 'New here? Register as an organization or individual'
              : 'Already registered? Sign in'}
          </button>
          <div className="login-security">
            <span aria-hidden="true">◇</span>
            {mode === 'login'
              ? 'Access is restricted to authorized accounts'
              : 'Your password is securely hashed before it is stored'}
          </div>
        </div>
        <footer className="panel-footer">
          <span>© 2026 waktech Digital Solutions</span>
          <p>Device Registry</p>
          <span>Secure administration</span>
        </footer>
      </section>
    </main>
  );
}
