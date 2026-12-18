import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { AccountType } from './user.types.js';

@Schema({
  collection: 'users',
  timestamps: true,
})
export class User {
  @Prop({ type: String, required: true, maxlength: 120 })
  name!: string;

  @Prop({
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    maxlength: 255,
  })
  email!: string;

  @Prop({ type: String, required: true, select: false })
  passwordHash!: string;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(AccountType),
  })
  accountType!: AccountType;

  @Prop({ type: String, maxlength: 150 })
  organizationName?: string;

  @Prop({ type: String, maxlength: 32 })
  phone?: string;

  createdAt!: Date;
  updatedAt!: Date;
}

export type UserDocument = HydratedDocument<User>;

export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.virtual('id').get(function getId() {
  return this._id.toString();
});
