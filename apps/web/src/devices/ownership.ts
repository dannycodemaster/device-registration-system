import type { RegisteredDevice } from './types';

export type OwnershipStatus = 'PENDING' | 'ACTIVE' | 'REJECTED';

export type ConfirmationState = {
  status: OwnershipStatus;
  emailSentAt?: string;
  proofFileName?: string;
  confirmedAt?: string;
};

export type ConflictResolution =
  | 'REJECTED'
  | 'REASSIGNED'
  | 'TRANSFER_AUTHORIZED';

export type ConflictResolutionRecord = {
  id: string;
  deviceId: string;
  identifier: string;
  existingOwnerEmail: string;
  claimedOwnerEmail: string;
  resolution: ConflictResolution;
  resolvedAt: string;
};

export type TransferRequest = {
  id: string;
  deviceId: string;
  fromEmail: string;
  toEmail: string;
  initiatedAt: string;
};

export type TransferAcceptance = {
  id: string;
  requestId: string;
  deviceId: string;
  toEmail: string;
  acceptedAt: string;
};

export type OwnershipState = {
  confirmations: Record<string, ConfirmationState>;
  conflicts: ConflictResolutionRecord[];
  transfers: TransferRequest[];
  acceptances: TransferAcceptance[];
  ownerOverrides: Record<
    string,
    {
      ownerName: string;
      ownerEmail: string;
      ownerPhone?: string;
      updatedAt: string;
    }
  >;
};

const storageKey = 'device-registry-r2-ownership';

const emptyOwnershipState = (): OwnershipState => ({
  confirmations: {},
  conflicts: [],
  transfers: [],
  acceptances: [],
  ownerOverrides: {},
});

export function loadOwnershipState(): OwnershipState {
  if (typeof window === 'undefined') {
    return emptyOwnershipState();
  }

  const raw = window.localStorage.getItem(storageKey);
  if (!raw) {
    return emptyOwnershipState();
  }

  try {
    return JSON.parse(raw) as OwnershipState;
  } catch (caught) {
    console.warn('Could not read the saved ownership workflow.', caught);
    return emptyOwnershipState();
  }
}

export function saveOwnershipState(state: OwnershipState): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
  }
}

export function updateOwnershipState(
  update: (state: OwnershipState) => OwnershipState,
): OwnershipState {
  const next = update(loadOwnershipState());
  saveOwnershipState(next);
  return next;
}

export function getEffectiveOwner(
  device: RegisteredDevice,
  state: OwnershipState,
) {
  const override = state.ownerOverrides[device.id];
  return override
    ? {
        ...override,
        ownerPhone: override.ownerPhone ?? device.ownerPhone ?? undefined,
      }
    : {
        ownerName: device.ownerName,
        ownerEmail: device.ownerEmail,
        ownerPhone: device.ownerPhone ?? undefined,
        updatedAt: device.updatedAt,
      };
}

export function getEffectiveStatus(
  device: RegisteredDevice,
  state: OwnershipState,
): OwnershipStatus {
  return (
    state.confirmations[device.id]?.status ??
    (device.verificationStatus === 'VERIFIED'
      ? 'ACTIVE'
      : device.verificationStatus === 'REJECTED'
        ? 'REJECTED'
        : 'PENDING')
  );
}

export function recordConflictResolution(
  record: Omit<ConflictResolutionRecord, 'id' | 'resolvedAt'>,
): OwnershipState {
  return updateOwnershipState((state) => ({
    ...state,
    conflicts: [
      ...state.conflicts,
      {
        ...record,
        id: createId('conflict'),
        resolvedAt: new Date().toISOString(),
      },
    ],
  }));
}

export function reassignOwnership(
  deviceId: string,
  ownerName: string,
  ownerEmail: string,
  ownerPhone?: string,
): OwnershipState {
  return updateOwnershipState((state) => ({
    ...state,
    ownerOverrides: {
      ...state.ownerOverrides,
      [deviceId]: {
        ownerName,
        ownerEmail,
        ...(ownerPhone ? { ownerPhone } : {}),
        updatedAt: new Date().toISOString(),
      },
    },
  }));
}

export function initiateTransfer(
  deviceId: string,
  fromEmail: string,
  toEmail: string,
): OwnershipState {
  return updateOwnershipState((state) => ({
    ...state,
    transfers: [
      ...state.transfers,
      {
        id: createId('transfer'),
        deviceId,
        fromEmail,
        toEmail,
        initiatedAt: new Date().toISOString(),
      },
    ],
  }));
}

export function acceptTransfer(
  request: TransferRequest,
  ownerName: string,
): OwnershipState {
  return updateOwnershipState((state) => ({
    ...state,
    acceptances: [
      ...state.acceptances,
      {
        id: createId('acceptance'),
        requestId: request.id,
        deviceId: request.deviceId,
        toEmail: request.toEmail,
        acceptedAt: new Date().toISOString(),
      },
    ],
    ownerOverrides: {
      ...state.ownerOverrides,
      [request.deviceId]: {
        ownerName,
        ownerEmail: request.toEmail,
        updatedAt: new Date().toISOString(),
      },
    },
  }));
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
