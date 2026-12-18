import { useEffect, useState } from 'react';
import digitalSolutionsLogo from '../assets/digital-solutions-logo.png';
import { listDevices } from '../devices/api';
import DeviceRegistrationForm from '../devices/DeviceRegistrationForm';
import DevicesPage from '../devices/DevicesPage';
import { getEffectiveOwner, loadOwnershipState } from '../devices/ownership';
import type { RegisteredDevice } from '../devices/types';
import {
  loadFrontendState,
  getLifecycleStatus,
  roleLabels,
  rolePermissions,
  saveFrontendState,
  type FrontendState,
} from '../frontendState';
import AuditPage from './AuditPage';
import DeviceStatusReportsPage from './DeviceStatusReportsPage';
import type { DemoAdmin } from './LoginPage';
import ProfilePage from './ProfilePage';
import RegisteredUsersPage from './RegisteredUsersPage';
import ReportsPage from './ReportsPage';
import SettingsPage from './SettingsPage';
import type { RegisteredUser } from '../users/types';

type DashboardProps = {
  admin: DemoAdmin;
  onSignOut: () => void;
};

type DashboardPage =
  | 'overview'
  | 'devices'
  | 'register'
  | 'audit'
  | 'reports'
  | 'settings'
  | 'profile'
  | 'users'
  | 'status-reports';

export default function Dashboard({ admin, onSignOut }: DashboardProps) {
  const [page, setPage] = useState<DashboardPage>('overview');
  const [targetUser, setTargetUser] = useState<RegisteredUser | null>(null);
  const [frontendState, setFrontendState] =
    useState<FrontendState>(loadFrontendState);
  const [overviewDevices, setOverviewDevices] = useState<RegisteredDevice[]>(
    [],
  );
  const [overviewError, setOverviewError] = useState('');
  const permissions = rolePermissions[admin.role];
  const profile = frontendState.userProfiles[admin.email] ?? {
    name: admin.name,
    phone: '',
  };
  const currentAdmin = { ...admin, name: profile.name };
  const actor = `${currentAdmin.name} (${roleLabels[admin.role]})`;

  useEffect(() => {
    const controller = new AbortController();
    listDevices(controller.signal)
      .then(setOverviewDevices)
      .catch((caught) => {
        if (!controller.signal.aborted) {
          setOverviewDevices([]);
          setOverviewError(
            caught instanceof Error
              ? caught.message
              : 'Could not load overview data.',
          );
        }
      });
    return () => controller.abort();
  }, []);

  function changeFrontendState(next: FrontendState) {
    saveFrontendState(next);
    setFrontendState(next);
  }

  function changeProfile(nextProfile: { name: string; phone: string }) {
    changeFrontendState({
      ...frontendState,
      userProfiles: {
        ...frontendState.userProfiles,
        [admin.email]: nextProfile,
      },
    });
  }

  function showAllDevices() {
    setTargetUser(null);
    setPage('devices');
  }

  function showUserDevices(user: RegisteredUser) {
    setTargetUser(user);
    setPage('devices');
  }

  function addDeviceForUser(user: RegisteredUser) {
    setTargetUser(user);
    setPage('register');
  }

  function returnToRegisteredUsers() {
    setTargetUser(null);
    setPage('users');
  }

  function registerDeviceFromCurrentPage() {
    if (page !== 'devices') {
      setTargetUser(null);
    }
    setPage('register');
  }

  const title =
    page === 'register'
      ? targetUser
        ? `Register device for ${targetUser.name}`
        : 'Register device'
      : page === 'devices'
        ? targetUser
          ? `${targetUser.name}'s devices`
          : permissions.selfService
            ? 'My devices'
            : 'Devices'
        : page === 'audit'
          ? 'Audit log'
          : page === 'reports'
            ? 'Reports'
            : page === 'settings'
              ? 'Governance & privacy'
              : page === 'profile'
                ? 'My profile'
                : page === 'users'
                  ? 'Registered users'
                  : page === 'status-reports'
                    ? 'Device status reports'
                    : 'Overview';
  const pendingStatusReportCount = frontendState.deviceStatusReports.filter(
    (report) => report.decision === 'PENDING',
  ).length;

  const ownershipState = loadOwnershipState();
  const visibleDevices = permissions.viewAllDevices
    ? overviewDevices
    : overviewDevices.filter(
        (device) =>
            getEffectiveOwner(device, ownershipState).ownerEmail.trim().toLowerCase() ===
            admin.email.trim().toLowerCase(),
      );
  const pendingCount = visibleDevices.filter(
    (device) =>
      getLifecycleStatus(device, frontendState) === 'PENDING',
  ).length;
  const summaryItems = [
    {
      label: permissions.viewAllDevices
        ? 'Registered devices'
        : 'My registered devices',
      value: String(visibleDevices.length),
      note: permissions.viewAllDevices
        ? 'Current backend inventory'
        : 'Devices registered to your account',
    },
    {
      label: 'Awaiting review',
      value: String(pendingCount),
      note: 'Pending lifecycle registrations',
    },
    {
      label: 'Access level',
      value: roleLabels[admin.role],
      note: 'Current demo permissions',
    },
  ];

  return (
    <main className="dashboard-shell">
      <aside className="sidebar">
        <a aria-label="Device Registry home" className="brand brand-dark" href="#">
          <img
            alt=""
            aria-hidden="true"
            className="brand-logo"
            src={digitalSolutionsLogo}
          />
          <span>Device Registry</span>
        </a>
        <span className="nav-section-label">WORKSPACE</span>
        <nav aria-label="Main navigation">
          <button
            aria-current={page === 'overview' ? 'page' : undefined}
            className={`nav-link ${page === 'overview' ? 'active' : ''}`}
            onClick={() => setPage('overview')}
            type="button"
          >
            <span aria-hidden="true">▦</span>
            Overview
          </button>
          {(permissions.selfService || permissions.manage) && (
            <button
              aria-current={page === 'profile' ? 'page' : undefined}
              className={`nav-link ${page === 'profile' ? 'active' : ''}`}
              onClick={() => setPage('profile')}
              type="button"
            >
              <span aria-hidden="true">◉</span>
              My profile
            </button>
          )}
          <button
            aria-current={page === 'devices' || page === 'register' ? 'page' : undefined}
            className={`nav-link ${page === 'devices' || page === 'register' ? 'active' : ''}`}
            onClick={showAllDevices}
            type="button"
          >
            <span aria-hidden="true">▣</span>
            {permissions.selfService ? 'My devices' : 'Devices'}
          </button>
          {permissions.register && (
            <button
              aria-current={page === 'register' ? 'page' : undefined}
              className={`nav-link ${page === 'register' ? 'active' : ''}`}
              onClick={registerDeviceFromCurrentPage}
              type="button"
            >
              <span aria-hidden="true">＋</span>
              Register
            </button>
          )}
          {permissions.audit && (
            <button
              aria-current={page === 'audit' ? 'page' : undefined}
              className={`nav-link ${page === 'audit' ? 'active' : ''}`}
              onClick={() => setPage('audit')}
              type="button"
            >
              <span aria-hidden="true">≡</span>
              Audit log
            </button>
          )}
          {permissions.viewReports && (
            <button
              aria-current={page === 'reports' ? 'page' : undefined}
              className={`nav-link ${page === 'reports' ? 'active' : ''}`}
              onClick={() => setPage('reports')}
              type="button"
            >
              <span aria-hidden="true">▤</span>
              Reports
            </button>
          )}
          {permissions.manage && (
            <>
              <button
                aria-current={page === 'status-reports' ? 'page' : undefined}
                className={`nav-link ${page === 'status-reports' ? 'active' : ''}`}
                onClick={() => setPage('status-reports')}
                type="button"
              >
                <span aria-hidden="true">!</span>
                Device status reports
                {pendingStatusReportCount > 0 && (
                  <span className="nav-count">
                    {pendingStatusReportCount}
                  </span>
                )}
              </button>
              <button
                aria-current={page === 'users' ? 'page' : undefined}
                className={`nav-link ${page === 'users' ? 'active' : ''}`}
                onClick={() => {
                  setTargetUser(null);
                  setPage('users');
                }}
                type="button"
              >
                <span aria-hidden="true">♙</span>
                Registered users
              </button>
              <button
                aria-current={page === 'settings' ? 'page' : undefined}
                className={`nav-link ${page === 'settings' ? 'active' : ''}`}
                onClick={() => setPage('settings')}
                type="button"
              >
                <span aria-hidden="true">⚙</span>
                Governance
              </button>
            </>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="admin-chip">
            <span className="avatar">
              {currentAdmin.name.charAt(0).toUpperCase()}
            </span>
            <span>
              <strong>{currentAdmin.name}</strong>
              <small>{admin.email}</small>
            </span>
          </div>
          <button className="sign-out" onClick={onSignOut} type="button">
            <span aria-hidden="true">↪</span>
            Return to sign in
          </button>
        </div>
      </aside>

      <section className="dashboard-main" id="overview">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> {title}</div>
          <div className="topbar-right">
            <span className="environment-badge">
              <span className="status-dot" />
              Setup in progress
            </span>
            <span className="avatar avatar-small">
              {currentAdmin.name.charAt(0).toUpperCase()}
            </span>
          </div>
        </header>

        <div className="dashboard-content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                {permissions.selfService
                  ? 'SELF-SERVICE WORKSPACE'
                  : 'ADMINISTRATOR WORKSPACE'}
              </span>
              <h1>{title}</h1>
              <p className="muted">
                {page === 'register'
                    ? permissions.selfService
                      ? 'Register a device to your account.'
                      : targetUser
                        ? `Add a device for ${targetUser.email}.`
                        : 'Add a device and its owner details to the registry.'
                  : page === 'devices'
                      ? permissions.selfService
                        ? 'View your registered devices and update your details.'
                          : targetUser
                            ? `Review devices assigned to ${targetUser.email}.`
                            : 'Review registered devices and their verification status.'
                      : page === 'profile'
                        ? 'Update your self-service contact details.'
                        : page === 'users'
                          ? 'Add and review registered organization and individual accounts.'
                          : page === 'status-reports'
                            ? 'Review user reports for lost, stolen, or unused devices.'
                    : 'Your device administration workspace at a glance.'}
              </p>
            </div>
            {page !== 'register' && permissions.register && (
              <button
                className="button button-secondary"
                onClick={() => setPage('register')}
                type="button"
              >
                <span aria-hidden="true">＋</span>
                Register device
              </button>
            )}
          </div>

          {page === 'overview' && (
            <>
              {overviewError && (
                <p className="form-error" role="alert">
                  {overviewError}
                </p>
              )}
              <section aria-label="Workspace summary" className="summary-grid">
                {summaryItems.map((item) => (
                  <article className="summary-card" key={item.label}>
                    <span className="summary-label">{item.label}</span>
                    <strong className="summary-value">{item.value}</strong>
                    <span className="summary-note">{item.note}</span>
                  </article>
                ))}
              </section>

              {!permissions.selfService && (
                <section aria-labelledby="activity-heading" className="activity-card">
                  <div className="section-heading">
                    <div>
                      <h2 id="activity-heading">Recent activity</h2>
                      <p className="muted">Updates from your administration workspace</p>
                    </div>
                    <span className="quiet-badge">
                      {frontendState.auditEntries.length} records
                    </span>
                  </div>
                  {frontendState.auditEntries.length === 0 ? (
                    <div className="empty-state">
                      <span className="empty-icon" aria-hidden="true">⌁</span>
                      <h3>Your workspace is ready</h3>
                      <p>
                        Registration, lifecycle, transfer, and export actions
                        will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="overview-activity">
                      {[...frontendState.auditEntries]
                        .reverse()
                        .slice(0, 5)
                        .map((entry) => (
                          <article key={entry.id}>
                            <span>{entry.action.replaceAll('_', ' ')}</span>
                            <strong>{entry.entity}</strong>
                            <small>{entry.details}</small>
                          </article>
                        ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
          {page === 'devices' && (
            <DevicesPage
              actor={actor}
              canExport={permissions.export}
              canManage={permissions.manage}
              canRegister={permissions.register}
              ownerEmailFilter={
                permissions.manage ? targetUser?.email : undefined
              }
              isSelfService={permissions.selfService}
              ownerEmail={targetUser?.email ?? admin.email}
              onBackToUsers={
                targetUser ? returnToRegisteredUsers : undefined
              }
              onRegister={() => setPage('register')}
              onStateChange={changeFrontendState}
              state={frontendState}
              viewAllDevices={permissions.viewAllDevices}
            />
          )}
          {page === 'register' && permissions.register && (
            <DeviceRegistrationForm
              actor={actor}
              canResolveConflicts={permissions.manage}
              defaultOwner={
                targetUser
                  ? {
                      name: targetUser.name,
                      email: targetUser.email,
                      phone: targetUser.phone ?? '',
                      organizationName: targetUser.organizationName,
                    }
                  : undefined
              }
              isSelfService={permissions.selfService}
              ownerEmail={targetUser?.email ?? admin.email}
              ownerProfile={
                targetUser
                  ? {
                      name: targetUser.name,
                      phone: targetUser.phone ?? '',
                    }
                  : profile
              }
              onCancel={() => {
                if (targetUser) {
                  returnToRegisteredUsers();
                } else {
                  setPage('devices');
                }
              }}
              onRegistered={() => setPage('devices')}
              onStateChange={changeFrontendState}
              state={frontendState}
            />
          )}
          {page === 'audit' && permissions.audit && (
            <AuditPage
              canExport={permissions.export}
              entries={frontendState.auditEntries}
            />
          )}
          {page === 'reports' && permissions.viewReports && (
            <ReportsPage
              actor={actor}
              canExport={permissions.export}
              onStateChange={changeFrontendState}
              state={frontendState}
            />
          )}
          {page === 'settings' && permissions.manage && (
            <SettingsPage
              actor={actor}
              onStateChange={changeFrontendState}
              role={admin.role}
              state={frontendState}
            />
          )}
          {page === 'users' && permissions.manage && (
            <RegisteredUsersPage
              onAddDevice={addDeviceForUser}
              onViewDevices={showUserDevices}
            />
          )}
          {page === 'status-reports' && permissions.manage && (
            <DeviceStatusReportsPage
              actor={actor}
              onStateChange={changeFrontendState}
              state={frontendState}
            />
          )}
          {page === 'profile' &&
            (permissions.selfService || permissions.manage) && (
              <ProfilePage
                email={admin.email}
                onSave={changeProfile}
                profile={profile}
              />
            )}
          <p className="dashboard-disclaimer">
            Demo role restrictions are enforced in this interface only. This
            demo is not production authentication or server-side authorization.
          </p>
        </div>
      </section>
    </main>
  );
}
