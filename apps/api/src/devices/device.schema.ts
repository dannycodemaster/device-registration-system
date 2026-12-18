import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import {
  DeviceType,
  OwnershipVerificationStatus,
} from './device.types.js';

@Schema({
  collection: 'devices',
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: (_document, result: Record<string, unknown>) => {
      delete result._id;
      delete result.__v;
      if (typeof result.registryId === 'string') {
        result.id = result.registryId;
      }
      return result;
    },
  },
})
export class Device {
  @Prop({
    type: String,
    required: true,
    enum: Object.values(DeviceType),
  })
  type!: DeviceType;

  @Prop({ type: String, required: true, maxlength: 100 })
  brand!: string;

  @Prop({ type: String, required: true, maxlength: 100 })
  model!: string;

  @Prop({
    type: String,
    unique: true,
    sparse: true,
    immutable: true,
    maxlength: 36,
    default: undefined,
  })
  registryId?: string;

  @Prop({
    type: String,
    unique: true,
    sparse: true,
    maxlength: 15,
    default: undefined,
  })
  imei?: string;

  @Prop({
    type: String,
    unique: true,
    sparse: true,
    maxlength: 15,
    default: undefined,
  })
  imei2?: string;

  @Prop({
    type: String,
    unique: true,
    sparse: true,
    maxlength: 120,
    default: undefined,
  })
  serialNumber?: string;

  @Prop({
    type: String,
    unique: true,
    sparse: true,
    maxlength: 120,
    default: undefined,
  })
  assetTag?: string;

  @Prop({
    type: String,
    unique: true,
    sparse: true,
    maxlength: 17,
    default: undefined,
  })
  macAddress?: string;

  @Prop({
    type: String,
    unique: true,
    sparse: true,
    maxlength: 120,
    default: undefined,
  })
  biosUuid?: string;

  @Prop({ type: String, required: true, maxlength: 120 })
  ownerName!: string;

  @Prop({
    type: String,
    required: true,
    lowercase: true,
    maxlength: 255,
  })
  ownerEmail!: string;

  @Prop({ type: String, maxlength: 32 })
  ownerPhone?: string;

  @Prop({ type: Date, required: true })
  registeredAt!: Date;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(OwnershipVerificationStatus),
    default: OwnershipVerificationStatus.PENDING,
  })
  verificationStatus!: OwnershipVerificationStatus;

  createdAt!: Date;
  updatedAt!: Date;
}

export type DeviceDocument = HydratedDocument<Device>;

export const DeviceSchema = SchemaFactory.createForClass(Device);

DeviceSchema.virtual('id').get(function getId() {
  return this.registryId ?? this._id.toString();
});
