<img width="1896" height="912" alt="Screenshot 2026-12-18 123857" src="https://github.com/user-attachments/assets/b3ea212b-2433-441a-9786-f0e7a6c01b13" />
<img width="1912" height="912" alt="Screenshot 2026-12-18 124152" src="https://github.com/user-attachments/assets/c6c5d153-508c-44fb-ba69-c7b7f92ce3ec" />
<img width="1905" height="921" alt="Screenshot 2026-12-18 124213" src="https://github.com/user-attachments/assets/153ed683-3aab-4144-a310-bcc884c7f795" />
# Device Registration & Authorized Tracking System

Foundation for the administration interface and API. GPS tracking and production authentication are not implemented.

## Technology

- React, TypeScript, and Vite for the responsive web application.
- NestJS and TypeScript for the REST API.
- MongoDB with Mongoose for document data and schema validation.
- npm workspaces to keep the web app and API organized in one repository.

## Requirements

- Node.js 20.19+ (Node.js 22 LTS recommended).
- npm 10+.
- Docker Desktop (or another Docker Compose installation) to run MongoDB.

## Local setup

Run these commands from the repository root in PowerShell:

```powershell
Copy-Item .env.example .env
npm ci
npm run db:up
npm run dev
```

The web app is available at http://localhost:5173 and the API health endpoint at http://localhost:3000/api/health.

`npm run db:up` starts MongoDB with its port bound to localhost. Mongoose creates the required collections and indexes when the API starts. `npm run dev` starts the API and web development servers together. Stop the database container with `npm run db:down`; this preserves the local database volume.

The checked-in `.env.example` values are for local development only. Never commit `.env`, use these credentials in a deployed environment, or expose the development database port publicly.

## Current scope

- Device registration supports phones, laptops, tablets, and other devices. Brand, model, owner name/email, and registration date are required. IMEI 1, IMEI 2, serial number, asset tag, MAC address, and BIOS UUID are optional individually, but at least one must be provided. New records start in `PENDING` ownership verification.
- Each new device receives a server-generated UUID registry ID with a database-level unique index. IMEI 1, IMEI 2, serial number, asset tag, MAC address, and BIOS UUID also remain unique device identifiers. Serial numbers, asset tags, MAC addresses, and BIOS UUIDs are normalized before saving.
- Owner email and the old virtual `id` are not unique indexes, so one user can register multiple devices. The API removes legacy unique indexes on either field if they remain from an older database schema.
- Individuals and organizations can register accounts from the sign-in screen; the System Administrator can add and review accounts in the Registered users page. Accounts are stored in MongoDB, and passwords are stored as salted scrypt hashes.
- Registered accounts can sign in to the demo interface. Organization registrations use the contact person's name and organization name; individual registrations use the person's full name.
- Self-service users can report a device as lost, stolen, or no longer in use. Reports appear in the System Administrator's Device status reports queue, where they can be applied or dismissed.
- The API is bound to loopback (`127.0.0.1`) because authenticated sessions and server-side authorization are not implemented. Do not expose it beyond local development.
- The UI provides separate local demo identities: `sysadmin@device-registry.demo`, `itadmin@device-registry.demo`, `manager@device-registry.demo`, `owner@device-registry.demo`, and `auditor@device-registry.demo`. All use the demo password `danny@123`.
- The System Administrator can manage the full inventory. The Auditor can view inventory, reports, and audit records without export or change actions. IT, Organization, and Device Owner demo roles can register devices and access only devices linked to their account, plus update their profile and device owner details.
- Self-service users have a My devices tab. From Registered users, the System Administrator can view a specific user's devices or add a device with that user's owner details prefilled.
- The System Administrator can delete a registered user account; that user's device records and owner details remain in the inventory.
- Account password checks are handled by the API, but the browser does not maintain authenticated sessions and API endpoints do not enforce roles. The registered-user listing is therefore only suitable for local demo use. Lifecycle changes, status reports, profile edits, and owner-detail edits are browser demo data shared only within the same browser profile; they are not persisted to MongoDB or delivered across devices. Add authenticated sessions, server-side authorization, and backend status-report storage before deployment.
- GPS collection and device tracking are not implemented.

## Device registration workflow test

After starting MongoDB, run:

```powershell
npm run test:e2e --workspace=@device-registration/api
```

The end-to-end tests cover account registration, password verification, duplicate emails, user listing/deletion, and device registration using one of the supported identifiers. They remove their test records.
