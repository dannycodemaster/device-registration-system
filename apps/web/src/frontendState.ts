import type { RegisteredDevice } from './devices/types';

export type DemoRole =
  | 'SYSTEM_ADMIN'
  | 'IT_ADMIN'
  | 'ORG_MANAGER'
  | 'DEVICE_OWNER'
  | 'AUDITOR';

export type LifecycleStatus =
  | 'PENDING'
  | 'ACTIVE'
  | 'LOST'
  | 'STOLEN'
  | 'RETIRED'
  | 'INACTIVE';

export type ReportableDeviceStatus = Extract<
  LifecycleStatus,
  'LOST' | 'STOLEN' | 'RETIRED'
>;

export type DeviceStatusReport = {
  id: string;
  deviceId: string;
  deviceName: string;
  identifier: string;
  reportedBy: string;
  reportedAt: string;
  requestedStatus: ReportableDeviceStatus;
  decision: 'PENDING' | 'APPLIED' | 'DISMISSED';
  reviewedAt?: string;
  reviewedBy?: string;
};

export type AuditAction =
  | 'DEVICE_REGISTERED'
  | 'LIFECYCLE_CHANGED'
  | 'DEVICE_STATUS_REPORTED'
  | 'DEVICE_STATUS_REPORT_REVIEWED'
  | 'OWNERSHIP_CONFIRMED'
  | 'CONFLICT_RESOLVED'
  | 'TRANSFER_INITIATED'
  | 'TRANSFER_ACCEPTED'
  | 'DATA_EXPORT'
  | 'DATA_DELETION_REQUESTED';

export type AuditEntry = {
  id: string;
  timestamp: string;
  actor: string;
  action: AuditAction;
  entity: string;
  details: string;
};

export type DeviceMetadata = {
  manufacturer: string;
  os: string;
  osVersion: string;
  imei1?: string;
  imei2?: string;
  macAddress?: string;
  biosUuid?: string;
  carrier?: string;
  organization?: string;
  registrationMode: 'ADMIN' | 'SELF_SERVICE';
  invitationCode?: string;
  lastKnownLocation?: string;
  trackingConsent: boolean;
};

export type NotificationSettings = {
  approvals: boolean;
  conflicts: boolean;
  lifecycleChanges: boolean;
  transferRequests: boolean;
};

export type UserProfile = {
  name: string;
  phone: string;
};

export type FrontendState = {
  lifecycleOverrides: Record<string, LifecycleStatus>;
  deviceStatusReports: DeviceStatusReport[];
  metadata: Record<string, DeviceMetadata>;
  auditEntries: AuditEntry[];
  notificationSettings: NotificationSettings;
  userProfiles: Record<string, UserProfile>;
  deletionRequests: {
    id: string;
    requestedAt: string;
    email: string;
    reason: string;
  }[];
};

const storageKey = 'device-registry-mvp-frontend';

const emptyState = (): FrontendState => ({
  lifecycleOverrides: {},
  deviceStatusReports: [],
  metadata: {},
  auditEntries: [],
  notificationSettings: {
    approvals: true,
    conflicts: true,
    lifecycleChanges: true,
    transferRequests: true,
  },
  userProfiles: {},
  deletionRequests: [],
});

export function loadFrontendState(): FrontendState {
  if (typeof window === 'undefined') {
    return emptyState();
  }

  const raw = window.localStorage.getItem(storageKey);
  if (!raw) {
    return emptyState();
  }

  try {
    const parsed = JSON.parse(raw) as Partial<FrontendState>;
    return {
      ...emptyState(),
      ...parsed,
      notificationSettings: {
        ...emptyState().notificationSettings,
        ...parsed.notificationSettings,
      },
    };
  } catch (caught) {
    console.warn('Could not read frontend workflow state.', caught);
    return emptyState();
  }
}

export function saveFrontendState(state: FrontendState): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  }
}

export function updateFrontendState(
  update: (state: FrontendState) => FrontendState,
): FrontendState {
  const next = update(loadFrontendState());
  saveFrontendState(next);
  return next;
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function appendAudit(
  actor: string,
  action: AuditAction,
  entity: string,
  details: string,
): FrontendState {
  return updateFrontendState((state) => ({
    ...state,
    auditEntries: [
      ...state.auditEntries,
      {
        id: createId('audit'),
        timestamp: new Date().toISOString(),
        actor,
        action,
        entity,
        details,
      },
    ],
  }));
}

export function getLifecycleStatus(
  device: RegisteredDevice,
  state: FrontendState,
): LifecycleStatus {
  return state.lifecycleOverrides[device.id] ?? 'PENDING';
}

export function getDeviceMetadata(
  device: RegisteredDevice,
  state: FrontendState,
): DeviceMetadata {
  return (
    state.metadata[device.id] ?? {
      manufacturer: device.brand,
      os: 'Unknown',
      osVersion: 'Unknown',
      registrationMode: 'ADMIN',
      trackingConsent: false,
    }
  );
}

export const roleLabels: Record<DemoRole, string> = {
  SYSTEM_ADMIN: 'System Administrator',
  IT_ADMIN: 'IT Self-service User',
  ORG_MANAGER: 'Organization Self-service User',
  DEVICE_OWNER: 'Device Owner (Self-service)',
  AUDITOR: 'Auditor (Read-only)',
};

export const rolePermissions: Record<
  DemoRole,
  {
    register: boolean;
    manage: boolean;
    approve: boolean;
    audit: boolean;
    selfService: boolean;
    viewAllDevices: boolean;
    viewReports: boolean;
    export: boolean;
  }
> = {
  SYSTEM_ADMIN: {
    register: true,
    manage: true,
    approve: true,
    audit: true,
    selfService: false,
    viewAllDevices: true,
    viewReports: true,
    export: true,
  },
  IT_ADMIN: {
    register: true,
    manage: false,
    approve: false,
    audit: false,
    selfService: true,
    viewAllDevices: false,
    viewReports: false,
    export: false,
  },
  ORG_MANAGER: {
    register: true,
    manage: false,
    approve: false,
    audit: false,
    selfService: true,
    viewAllDevices: false,
    viewReports: false,
    export: false,
  },
  DEVICE_OWNER: {
    register: true,
    manage: false,
    approve: false,
    audit: false,
    selfService: true,
    viewAllDevices: false,
    viewReports: false,
    export: false,
  },
  AUDITOR: {
    register: false,
    manage: false,
    approve: false,
    audit: true,
    selfService: false,
    viewAllDevices: true,
    viewReports: true,
    export: false,
  },
};
