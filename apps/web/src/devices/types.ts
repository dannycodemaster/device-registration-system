export const deviceTypes = [
  { value: 'PHONE', label: 'Phone' },
  { value: 'LAPTOP', label: 'Laptop' },
  { value: 'TABLET', label: 'Tablet' },
  { value: 'OTHER', label: 'Other' },
] as const;

export type DeviceType = (typeof deviceTypes)[number]['value'];
export type OwnershipVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export type CreateDeviceInput = {
  type: DeviceType;
  brand: string;
  model: string;
  imei?: string;
  imei2?: string;
  serialNumber?: string;
  assetTag?: string;
  macAddress?: string;
  biosUuid?: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  registeredAt: string;
};

export type RegisteredDevice = {
  id: string;
  registryId?: string;
  type: DeviceType;
  brand: string;
  model: string;
  imei: string | null;
  imei2: string | null;
  serialNumber: string | null;
  assetTag: string | null;
  macAddress: string | null;
  biosUuid: string | null;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string | null;
  registeredAt: string;
  verificationStatus: OwnershipVerificationStatus;
  createdAt: string;
  updatedAt: string;
};
