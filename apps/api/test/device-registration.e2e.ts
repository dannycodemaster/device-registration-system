import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AppModule } from '../src/app.module.js';
import { Device } from '../src/devices/device.schema.js';
import { User } from '../src/users/user.schema.js';

let apiBaseUrl = '';
let app: INestApplication | undefined;
let deviceModel: Model<Device> | undefined;
let userModel: Model<User> | undefined;
let testImei = '';
let secondTestImei = '';
let retainedDeviceImei = '';
let testMacAddress = '';
let testEmail = '';

before(async () => {
  testImei = `${randomInt(1000000000, 9999999999)}${Date.now().toString().slice(-5)}`;
  secondTestImei = `${randomInt(1000000000, 9999999999)}${Date.now().toString().slice(-5)}`;
  while (secondTestImei === testImei) {
    secondTestImei = `${randomInt(1000000000, 9999999999)}${Date.now().toString().slice(-5)}`;
  }
  retainedDeviceImei = `${randomInt(1000000000, 9999999999)}${Date.now().toString().slice(-5)}`;
  while (
    retainedDeviceImei === testImei ||
    retainedDeviceImei === secondTestImei
  ) {
    retainedDeviceImei = `${randomInt(1000000000, 9999999999)}${Date.now().toString().slice(-5)}`;
  }
  testMacAddress = `02:${Array.from({ length: 5 }, () =>
    randomInt(0, 256).toString(16).padStart(2, '0'),
  ).join(':')}`;
  testEmail = `user-test-${randomInt(100000, 999999)}-${Date.now()}@example.com`;
  const server = await NestFactory.create(AppModule, { logger: false });
  app = server;
  server.setGlobalPrefix('api');
  server.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await server.listen(0, '127.0.0.1');

  const address = server.getHttpServer().address();
  if (!address || typeof address !== 'object') {
    throw new Error('Could not determine the test API address.');
  }

  apiBaseUrl = `http://127.0.0.1:${address.port}/api`;
  deviceModel = server.get<Model<Device>>(getModelToken(Device.name));
  userModel = server.get<Model<User>>(getModelToken(User.name));
});

after(async () => {
  if (userModel && testEmail) {
    await userModel.deleteMany({
      email: { $in: [testEmail, `org-${testEmail}`] },
    });
  }
  if (deviceModel && testImei) {
    await deviceModel.deleteMany({
      $or: [
        { imei: { $in: [testImei, secondTestImei, retainedDeviceImei] } },
        { macAddress: testMacAddress },
      ],
    });
  }
  if (app) {
    await app.close();
  }
});

test('registers organization and individual accounts, authenticates them, and rejects duplicate emails', async () => {
  const individual = {
    accountType: 'INDIVIDUAL',
    name: 'Test Individual',
    email: testEmail,
    password: 'a-secure-test-password',
    phone: '+1 555 123 4567',
  };
  const created = await fetch(`${apiBaseUrl}/users/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(individual),
  });
  assert.equal(created.status, 201);
  const user = (await created.json()) as Record<string, unknown>;
  assert.equal(user.email, testEmail);
  assert.equal(user.accountType, 'INDIVIDUAL');
  assert.equal('passwordHash' in user, false);

  const storedUser = await userModel
    ?.findOne({ email: testEmail })
    .select('+passwordHash')
    .exec();
  assert.ok(storedUser?.passwordHash);
  assert.notEqual(storedUser?.passwordHash, individual.password);

  const authenticated = await fetch(`${apiBaseUrl}/users/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: testEmail.toUpperCase(),
      password: individual.password,
    }),
  });
  assert.equal(authenticated.status, 201);

  const wrongPassword = await fetch(`${apiBaseUrl}/users/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: testEmail, password: 'incorrect' }),
  });
  assert.equal(wrongPassword.status, 401);

  const duplicate = await fetch(`${apiBaseUrl}/users/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(individual),
  });
  assert.equal(duplicate.status, 409);

  const missingOrganizationName = await fetch(
    `${apiBaseUrl}/users/register`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...individual,
        accountType: 'ORGANIZATION',
        email: `org-${testEmail}`,
      }),
    },
  );
  assert.equal(missingOrganizationName.status, 400);

  const organization = await fetch(`${apiBaseUrl}/users/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...individual,
      accountType: 'ORGANIZATION',
      email: `org-${testEmail}`,
      organizationName: 'Test Organization',
    }),
  });
  assert.equal(organization.status, 201);

  const listed = await fetch(`${apiBaseUrl}/users`);
  assert.equal(listed.status, 200);
  const users = (await listed.json()) as Array<Record<string, unknown>>;
  assert.ok(users.some((item) => item.email === testEmail));
  assert.ok(users.some((item) => item.email === `org-${testEmail}`));
  assert.ok(users.every((item) => !('passwordHash' in item)));

  const retainedDevice = await fetch(`${apiBaseUrl}/devices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'PHONE',
      brand: 'Example',
      model: 'User-owned Phone',
      imei: retainedDeviceImei,
      ownerName: 'Test Individual',
      ownerEmail: testEmail,
      registeredAt: new Date().toISOString().slice(0, 10),
    }),
  });
  assert.equal(retainedDevice.status, 201);

  const deleted = await fetch(
    `${apiBaseUrl}/users/${encodeURIComponent(String(user.id))}`,
    { method: 'DELETE' },
  );
  assert.equal(deleted.status, 200);

  const usersAfterDeletion = await fetch(`${apiBaseUrl}/users`);
  assert.equal(usersAfterDeletion.status, 200);
  const remainingUsers = (await usersAfterDeletion.json()) as Array<{
    email: string;
  }>;
  assert.ok(!remainingUsers.some((item) => item.email === testEmail));

  const devicesAfterDeletion = await fetch(`${apiBaseUrl}/devices`);
  assert.equal(devicesAfterDeletion.status, 200);
  const retainedDevices = (await devicesAfterDeletion.json()) as Array<{
    imei: string;
    ownerEmail: string;
  }>;
  assert.ok(
    retainedDevices.some(
      (item) =>
        item.imei === retainedDeviceImei &&
        item.ownerEmail === testEmail,
    ),
  );
});

test('registers a device, lists it, rejects missing identifiers and prevents duplicates', async () => {
  const payload = {
    type: 'PHONE',
    brand: 'Example',
    model: 'Phone One',
    imei: testImei,
    ownerName: 'Test Owner',
    ownerEmail: 'DEVICE-TEST@example.com',
    registeredAt: new Date().toISOString().slice(0, 10),
  };

  const created = await fetch(`${apiBaseUrl}/devices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  assert.equal(created.status, 201);

  const device = (await created.json()) as {
    id: string;
    registryId: string;
    imei: string;
    ownerEmail: string;
    verificationStatus: string;
  };
  assert.match(device.registryId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(device.id, device.registryId);
  assert.equal(device.imei, testImei);
  assert.equal(device.ownerEmail, 'device-test@example.com');
  assert.equal(device.verificationStatus, 'PENDING');

  const listed = await fetch(`${apiBaseUrl}/devices`);
  assert.equal(listed.status, 200);
  const devices = (await listed.json()) as Array<{ imei: string }>;
  assert.ok(devices.some((item) => item.imei === testImei));

  const secondDevice = await fetch(`${apiBaseUrl}/devices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      imei: secondTestImei,
      model: 'Phone Two',
    }),
  });
  assert.equal(secondDevice.status, 201);
  const secondDeviceData = (await secondDevice.json()) as {
    registryId: string;
  };
  assert.notEqual(secondDeviceData.registryId, device.registryId);

  const devicesAfterSecondRegistration = await fetch(`${apiBaseUrl}/devices`);
  assert.equal(devicesAfterSecondRegistration.status, 200);
  const devicesForOwner = (
    (await devicesAfterSecondRegistration.json()) as Array<{
      imei: string;
      ownerEmail: string;
    }>
  ).filter((item) => item.ownerEmail === 'device-test@example.com');
  assert.ok(devicesForOwner.some((item) => item.imei === testImei));
  assert.ok(devicesForOwner.some((item) => item.imei === secondTestImei));

  const macAddressOnly = await fetch(`${apiBaseUrl}/devices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      model: 'MAC-only Device',
      imei: undefined,
      macAddress: testMacAddress,
    }),
  });
  assert.equal(macAddressOnly.status, 201);
  const macAddressDevice = (await macAddressOnly.json()) as {
    macAddress: string;
  };
  assert.equal(macAddressDevice.macAddress, testMacAddress.toUpperCase());

  const duplicate = await fetch(`${apiBaseUrl}/devices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  assert.equal(duplicate.status, 409);
  const duplicateError = (await duplicate.json()) as { message: string };
  assert.match(duplicateError.message, /IMEI is already registered/);

  const missingIdentifier = await fetch(`${apiBaseUrl}/devices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...payload, imei: undefined }),
  });
  assert.equal(missingIdentifier.status, 400);

  const invalidDate = await fetch(`${apiBaseUrl}/devices`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...payload, registeredAt: '2026-13-40' }),
  });
  assert.equal(invalidDate.status, 400);
});
