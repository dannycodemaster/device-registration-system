import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Model, Types } from 'mongoose';
import { RegisterUserDto } from './users.dto.js';
import { User } from './user.schema.js';
import { AccountType } from './user.types.js';

type PublicUser = {
  id: string;
  name: string;
  email: string;
  accountType: AccountType;
  organizationName?: string;
  phone?: string;
  createdAt: Date;
};

function derivePassword(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derivePassword(password, salt);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const [saltHex, hashHex] = storedHash.split(':');
  if (!saltHex || !hashHex || !/^[a-f0-9]{32}$/.test(saltHex)) {
    return false;
  }

  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (expected.length !== 64) {
    return false;
  }

  const actual = await derivePassword(password, salt);
  return timingSafeEqual(actual, expected);
}

function isDuplicateKeyError(error: unknown): error is { code: number } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

function publicUser(user: User & { _id?: unknown }): PublicUser {
  const result: PublicUser = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    accountType: user.accountType,
    createdAt: user.createdAt,
  };
  if (user.organizationName) result.organizationName = user.organizationName;
  if (user.phone) result.phone = user.phone;
  return result;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async list(): Promise<PublicUser[]> {
    const users = await this.userModel
      .find()
      .sort({ createdAt: -1 })
      .exec();
    return users.map((user) => publicUser(user));
  }

  async deleteUser(id: string): Promise<{ id: string }> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('User ID is invalid.');
    }

    const result = await this.userModel.deleteOne({ _id: id }).exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException('User account was not found.');
    }

    return { id };
  }

  async register(input: RegisterUserDto): Promise<PublicUser> {
    const organizationName = input.organizationName?.trim();
    if (
      input.accountType === AccountType.ORGANIZATION &&
      !organizationName
    ) {
      throw new BadRequestException(
        'Organization name is required for organization accounts.',
      );
    }

    try {
      const user = await this.userModel.create({
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        passwordHash: await hashPassword(input.password),
        accountType: input.accountType,
        ...(organizationName ? { organizationName } : {}),
        ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
      });
      return publicUser(user);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictException(
          'An account with this email address already exists.',
        );
      }
      throw error;
    }
  }

  async authenticate(email: string, password: string): Promise<PublicUser> {
    const user = await this.userModel
      .findOne({ email: email.trim().toLowerCase() })
      .select('+passwordHash')
      .exec();

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      throw new UnauthorizedException('Email or password is incorrect.');
    }

    return publicUser(user);
  }
}
