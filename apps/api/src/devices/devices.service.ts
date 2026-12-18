import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model } from 'mongoose';
import { CreateDeviceDto } from './devices.dto.js';
import { Device } from './device.schema.js';
import { OwnershipVerificationStatus } from './device.types.js';

function isDuplicateKeyError(
  error: unknown,
): error is { code: number } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function duplicateKeyFields(error: unknown): string[] {
  if (!isRecord(error)) {
    return [];
  }

  for (const property of ['keyPattern', 'keyValue']) {
    const keyDetails = error[property];
    if (isRecord(keyDetails)) {
      const fields = Object.keys(keyDetails);
      if (fields.length > 0) {
        return fields;
      }
    }
  }

  for (const property of ['message', 'errmsg', 'errMsg']) {
    const message = error[property];
    if (typeof message !== 'string') {
      continue;
    }

    const indexName = message.match(/index:\s*([^\s]+)\s+dup key/i)?.[1];
    if (indexName) {
      const fields = [
        'ownerEmail',
        'id',
        'deviceId',
        'registryId',
        'imei',
        'imei2',
        'serialNumber',
        'assetTag',
        'macAddress',
        'biosUuid',
      ];
      const matchedFields = fields.filter(
        (field) =>
          indexName === field ||
          indexName.startsWith(`${field}_`),
      );
      if (matchedFields.length > 0) {
        return matchedFields;
      }
    }

    const duplicateField = message.match(/dup key:\s*\{\s*([^:\s}]+)\s*:/i)?.[1];
    if (duplicateField) {
      return [duplicateField];
    }
  }

  return [];
}

function duplicateKeyConflict(error: unknown): ConflictException {
  const field = duplicateKeyFields(error)[0];
  const labels: Record<string, string> = {
    deviceId: 'device ID',
    registryId: 'registry ID',
    imei: 'IMEI',
    imei2: 'IMEI 2',
    serialNumber: 'serial number',
    assetTag: 'asset tag',
    macAddress: 'MAC address',
    biosUuid: 'BIOS UUID',
  };
  if (field === 'ownerEmail') {
    return new ConflictException(
      'A legacy unique owner-email index is blocking this device. Restart the API to remove it.',
    );
  }
  if (field === 'id') {
    return new ConflictException(
      'A legacy unique device-id index is blocking this device. Restart the API to remove it.',
    );
  }
  const label = field
    ? labels[field] ??
      field.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)
    : undefined;

  return new ConflictException(
    label
      ? `This ${label} is already registered. Use a unique device identifier.`
      : 'A database uniqueness constraint blocked this registration. Restart the API to refresh its indexes, then retry with unique device identifiers.',
  );
}

@Injectable()
export class DevicesService implements OnModuleInit {
  private readonly logger = new Logger(DevicesService.name);

  constructor(
    @InjectModel(Device.name)
    private readonly deviceModel: Model<Device>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.deviceModel.init();
    await this.removeLegacyUniqueIndexes();
  }

  private async removeLegacyUniqueIndexes(): Promise<boolean> {
    const indexes = await this.deviceModel.collection.indexes();
    const legacyIndexes = indexes.filter((index) => {
      const fields = Object.keys(index.key);
      return (
        index.unique === true &&
        (
          fields.includes('ownerEmail') ||
          fields.includes('id') ||
          fields.includes('deviceId')
        )
      );
    });

    for (const legacyIndex of legacyIndexes) {
      if (!legacyIndex.name) {
        throw new Error('A legacy unique device index has no name.');
      }
      await this.deviceModel.collection.dropIndex(legacyIndex.name);
      this.logger.warn(
        `Removed legacy unique device index "${legacyIndex.name}".`,
      );
    }

    return legacyIndexes.length > 0;
  }

  async list() {
    return this.deviceModel
      .find()
      .sort({ registeredAt: -1, createdAt: -1 })
      .exec();
  }

  async register(input: CreateDeviceDto) {
    const imei = input.imei?.trim();
    const imei2 = input.imei2?.trim();
    const serialNumber = input.serialNumber?.trim().toUpperCase();
    const assetTag = input.assetTag?.trim().toUpperCase();
    const macAddress = input.macAddress
      ?.trim()
      .toUpperCase()
      .replace(/-/g, ':');
    const biosUuid = input.biosUuid?.trim().toUpperCase();

    if (
      !imei &&
      !imei2 &&
      !serialNumber &&
      !assetTag &&
      !macAddress &&
      !biosUuid
    ) {
      throw new BadRequestException(
        'Provide at least one device identifier.',
      );
    }

    const device: Record<string, unknown> = {
      registryId: randomUUID(),
      type: input.type,
      brand: input.brand.trim(),
      model: input.model.trim(),
      ownerName: input.ownerName.trim(),
      ownerEmail: input.ownerEmail.trim().toLowerCase(),
      registeredAt: new Date(`${input.registeredAt}T00:00:00.000Z`),
      verificationStatus: OwnershipVerificationStatus.PENDING,
    };

    if (imei) device.imei = imei;
    if (imei2) device.imei2 = imei2;
    if (serialNumber) device.serialNumber = serialNumber;
    if (assetTag) device.assetTag = assetTag;
    if (macAddress) device.macAddress = macAddress;
    if (biosUuid) device.biosUuid = biosUuid;
    if (input.ownerPhone?.trim()) {
      device.ownerPhone = input.ownerPhone.trim();
    }

    try {
      return await this.deviceModel.create(device);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        const duplicateFields = duplicateKeyFields(error);

        if (duplicateFields.includes('registryId')) {
          device.registryId = randomUUID();
          try {
            return await this.deviceModel.create(device);
          } catch (retryError) {
            if (isDuplicateKeyError(retryError)) {
              throw duplicateKeyConflict(retryError);
            }
            throw retryError;
          }
        }

        if (
          duplicateFields.some(
            (field) =>
              field === 'ownerEmail' ||
              field === 'id' ||
              field === 'deviceId',
          )
        ) {
          const removedLegacyIndexes = await this.removeLegacyUniqueIndexes();
          if (removedLegacyIndexes) {
            try {
              return await this.deviceModel.create(device);
            } catch (retryError) {
              if (isDuplicateKeyError(retryError)) {
                throw duplicateKeyConflict(retryError);
              }
              throw retryError;
            }
          }
        }

        throw duplicateKeyConflict(error);
      }

      throw error;
    }
  }
}
