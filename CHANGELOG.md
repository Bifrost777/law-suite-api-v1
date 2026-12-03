# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

### [1.28.9](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.28.8...v1.28.9) (2026-09-25)


### Bug Fixes

* **task:** resolve ReferenceError in updateTask and cleanup tax logs ([8282930](https://github.com/viskamnix-code/law-suite-api-v1/commit/8282930a3ba3d45e7699ecf24337fcde4d5778d7))

### [1.28.8](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.28.7...v1.28.8) (2026-08-31)

### [1.28.7](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.28.5...v1.28.7) (2026-08-31)

### [1.28.6](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.28.5...v1.28.6) (2026-08-28)

### [1.28.5](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.28.4...v1.28.5) (2026-08-28)


### Bug Fixes

* resolve DB connection exhaustion by implementing Prisma singleton ([4a80875](https://github.com/viskamnix-code/law-suite-api-v1/commit/4a808758ef8143187978d1d5236ded098b6065fa))

### [1.28.4](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.28.3...v1.28.4) (2026-08-28)

### [1.28.3](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.28.2...v1.28.3) (2026-08-28)

### [1.28.2](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.28.1...v1.28.2) (2026-08-28)

### [1.28.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.28.0...v1.28.1) (2026-08-27)

## [1.28.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.27.3...v1.28.0) (2026-08-27)


### Features

* **notifications:** implement real-time in-app notification system with socket.io, prisma persistence, and protected routes ([d6eaef1](https://github.com/viskamnix-code/law-suite-api-v1/commit/d6eaef182c988ef6dfb394a43e437b2cc1b2b1de))
* **subscription:** include invoice_number in getSubscriptionById response ([4562cf7](https://github.com/viskamnix-code/law-suite-api-v1/commit/4562cf7cfe0e8e0b199365b5e8d4094c87742b41))

### [1.27.3](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.27.2...v1.27.3) (2026-08-27)

### [1.27.2](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.27.0...v1.27.2) (2026-08-27)


### Bug Fixes

* **billing:** use PostgreSQL sequence for invoice numbers & add cancel-subscription permission ([7e5d466](https://github.com/viskamnix-code/law-suite-api-v1/commit/7e5d466d5b6087dbebf1a9197cdb4a798a58e14d))
* **subscription:** return only actively assigned users in GET /subscriptions/:id ([7f328d0](https://github.com/viskamnix-code/law-suite-api-v1/commit/7f328d0b7950445e69bfdcc7aa8c2a7016a52a56))

### [1.27.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.27.0...v1.27.1) (2026-08-26)


### Bug Fixes

* **billing:** use PostgreSQL sequence for invoice numbers & add cancel-subscription permission ([7e5d466](https://github.com/viskamnix-code/law-suite-api-v1/commit/7e5d466d5b6087dbebf1a9197cdb4a798a58e14d))

## [1.27.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.26.0...v1.27.0) (2026-08-26)


### Features

* **reports:** refactor GET /api/v1/reports/revenue for paginated organization breakdown & super admin access ([608af21](https://github.com/viskamnix-code/law-suite-api-v1/commit/608af2127c5de85bcc3f30d49de4f6bef9b49fe8))

## [1.26.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.25.1...v1.26.0) (2026-08-26)


### Features

* **subscription:** support Super Admin access & return period and unit_price in GET /get/:id ([4163b4f](https://github.com/viskamnix-code/law-suite-api-v1/commit/4163b4ff5c323ce7495496e73545854a3cb3aff3))

### [1.25.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.25.0...v1.25.1) (2026-08-26)


### Bug Fixes

* **subscription:** resolve Prisma error on release-license endpoint ([bf90453](https://github.com/viskamnix-code/law-suite-api-v1/commit/bf904536d3e1beef16c1e13957f59d27d6ac0712))

## [1.25.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.24.2...v1.25.0) (2026-08-26)


### Features

* **tenant:** refactor tenant creation transaction and licensing workflow ([f5175af](https://github.com/viskamnix-code/law-suite-api-v1/commit/f5175af9c3652fdb31248108d4cc9327cbe9e9ca))

### [1.24.2](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.24.1...v1.24.2) (2026-08-26)


### Bug Fixes

* **subscription:** add per-subscription license tracking and fix assign/release logic ([9beb140](https://github.com/viskamnix-code/law-suite-api-v1/commit/9beb140755a7b49cbf1360195ab079cce2d9ec34))

### [1.24.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.24.0...v1.24.1) (2026-08-25)

## [1.24.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.23.1...v1.24.0) (2026-08-25)


### Features

* return email password and fix auth changes ([159f498](https://github.com/viskamnix-code/law-suite-api-v1/commit/159f4982ae2bba11ebfa3fdfae75f0fce6e7a2b9))

### [1.23.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.23.0...v1.23.1) (2026-08-25)


### Bug Fixes

* **subscription:** isolate listing counts for subscriptions sharing the same license ID ([95a9bb2](https://github.com/viskamnix-code/law-suite-api-v1/commit/95a9bb2206b2b9417ddf416a0c67d6568dee84a9))

## [1.23.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.22.1...v1.23.0) (2026-08-25)


### Features

* **billing:** generate and link invoice after payment completion across all payment routes ([4164cbb](https://github.com/viskamnix-code/law-suite-api-v1/commit/4164cbbd5b86fe348b8057420b107f7553a299e8))

### [1.22.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.22.0...v1.22.1) (2026-08-25)


### Bug Fixes

* **subscription:** isolate order updates to specific subscription and org license ([75b3893](https://github.com/viskamnix-code/law-suite-api-v1/commit/75b3893a5f85834d336427c36476028090a1468c))

## [1.22.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.21.0...v1.22.0) (2026-08-25)


### Features

* **audit-logs:** support multi-field search and query filtering across all endpoints ([7241b94](https://github.com/viskamnix-code/law-suite-api-v1/commit/7241b94db000a3b3996dd60bcb2649222fbc33e8))
* implement get time entry by id endpoint ([81b723a](https://github.com/viskamnix-code/law-suite-api-v1/commit/81b723a540013763113e7b6bec06066402b57a0d))
* **settings:** implement organization email notification templates with alert toggles and CRUD ([f78db70](https://github.com/viskamnix-code/law-suite-api-v1/commit/f78db7080afebfbbb27c4fb2a85ada4e7147dd15))
* **subscription:** replace tenant_id with organization_id in addOrganizationLicense ([c6b48ad](https://github.com/viskamnix-code/law-suite-api-v1/commit/c6b48aded2b05d8c4188f58600a125bc9aad6efc))

## [1.21.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.20.0...v1.21.0) (2026-08-24)


### Features

* **billing:** standardize get-list queries, sorting, date filtering, and pagination ([166015b](https://github.com/viskamnix-code/law-suite-api-v1/commit/166015b92e9174d428f4ae49706979c8ae914aca))
* **case:** add Case Report endpoint with dynamic section filtering and tenant scoping ([7cd9aff](https://github.com/viskamnix-code/law-suite-api-v1/commit/7cd9aff9fb2ead6b16e4d320efde6ded6acb3e5e))
* **reports:** add GET /api/v1/reports/revenue analytics endpoint ([64a5366](https://github.com/viskamnix-code/law-suite-api-v1/commit/64a5366cf8aac412ecea3401ecf9e069b8216da2))
* **smtp:** add strict tenant SMTP routing, status hierarchy checks, and cron retry handling ([3591472](https://github.com/viskamnix-code/law-suite-api-v1/commit/35914726b0e3dd5b880d0fd22438c922b848487f))
* **time-entries:** add date range, multi-field search, case_id, and user filtering ([940e5af](https://github.com/viskamnix-code/law-suite-api-v1/commit/940e5af723a34fd3445709717e6610a6c0733fd9))

## [1.20.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.19.0...v1.20.0) (2026-08-22)


### Features

* **billing:** implement payment reconciliation endpoints with multi-tenant security and status tracking ([1d5048e](https://github.com/viskamnix-code/law-suite-api-v1/commit/1d5048e5f354e9c8e0a5194dd0adcb973e7fc1da))
* **billing:** overhaul billing system with idempotency, line items, GST calculations, and transaction APIs ([aa9dd0c](https://github.com/viskamnix-code/law-suite-api-v1/commit/aa9dd0cb26d911c6f2acecfa5eb4a4e38f5938d2))
* **settings:** add custom organization SMTP settings and email routing ([143e825](https://github.com/viskamnix-code/law-suite-api-v1/commit/143e8253d7f8b56e52c36a812ceec476774eed17))

## [1.19.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.18.0...v1.19.0) (2026-08-21)


### Features

* add task due-date reminder cron job and client case status change email notifications ([7b58375](https://github.com/viskamnix-code/law-suite-api-v1/commit/7b5837502ac9010034d8a254901f192006b8fe75))
* **hearing:** implement 2-day client hearing date email notification system ([058c693](https://github.com/viskamnix-code/law-suite-api-v1/commit/058c693ffd1258382a0c41d4e2b25dff6a413eb7))
* **security:** scope /clients and /users endpoints to self-only for client users ([20d2f0c](https://github.com/viskamnix-code/law-suite-api-v1/commit/20d2f0cf9250b6cfe50ec352bf8ee7880574e32a))
* **settings:** support title field in organization company settings ([7d6291e](https://github.com/viskamnix-code/law-suite-api-v1/commit/7d6291ead0b0a1519306fd4517dbfa27741e9897))

## [1.18.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.17.0...v1.18.0) (2026-08-20)


### Features

* **auth:** implement email verification OTP flow and user table update ([e3bd586](https://github.com/viskamnix-code/law-suite-api-v1/commit/e3bd586f98d62ec2c385dcd9f4ad1d343392df90))
* **case:** support status update in PUT milestone endpoint ([157fdb1](https://github.com/viskamnix-code/law-suite-api-v1/commit/157fdb182952533c2ce440eddcba92eb60eec7b4))

## [1.17.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.16.1...v1.17.0) (2026-08-20)


### Features

* **audit-logs:** add role_id and role_name fields and role query filtering to GET /firm logs ([90c26c8](https://github.com/viskamnix-code/law-suite-api-v1/commit/90c26c8711092fbebf6bf61edd1a13b5753157e4))

### [1.16.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.16.0...v1.16.1) (2026-08-20)


### Bug Fixes

* **audit-logs:** restrict /firm logs to tenant headers and exclude super admin activity logs ([89afdf3](https://github.com/viskamnix-code/law-suite-api-v1/commit/89afdf37660d6a9770f4743e763f3dec39e02a50))

## [1.16.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.15.1...v1.16.0) (2026-08-20)


### Features

* **audit-logs:** standardize audit actions, add user_email to firm/platform logs, and fix milestone reordering ([079520f](https://github.com/viskamnix-code/law-suite-api-v1/commit/079520f8c2b9946bc3040a9ee238c0312de1e88e))

### [1.15.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.15.0...v1.15.1) (2026-08-20)

## [1.15.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.14.1...v1.15.0) (2026-08-20)


### Features

* **case:** add case milestones management and reorder endpoints ([46ded5a](https://github.com/viskamnix-code/law-suite-api-v1/commit/46ded5a6892bef71853e7cb0ec77659f61167aba))
* **case:** add case milestones management and reorder endpoints ([ed9f740](https://github.com/viskamnix-code/law-suite-api-v1/commit/ed9f740908a2e21ec83cb4cdc972d646c912dda9))


### Bug Fixes

* **settings:** import AUDIT_ACTIONS and add GET company settings by ID ([2eba9ea](https://github.com/viskamnix-code/law-suite-api-v1/commit/2eba9ea84731ba9bff1b061228ca9fd05dde13dc))

### [1.14.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.14.0...v1.14.1) (2026-08-19)

## [1.14.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.13.2...v1.14.0) (2026-08-19)


### Features

* **archived:** add created_at sort support to GET /archived endpoint ([65018b5](https://github.com/viskamnix-code/law-suite-api-v1/commit/65018b576114b987dff9384de87de81aef923661))
* **case,task:** add case milestones CRUD and refactor checklist reorder API ([1e83d61](https://github.com/viskamnix-code/law-suite-api-v1/commit/1e83d61c8d6b3c67e5e26fcb7f5b795591d19b0d))

### [1.13.2](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.13.1...v1.13.2) (2026-08-18)

### [1.13.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.13.0...v1.13.1) (2026-08-18)

## [1.13.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.12.0...v1.13.0) (2026-08-18)


### Features

* **seeders,productivity:** sync existing tenant permissions & finalize productivity metrics API ([69e8a37](https://github.com/viskamnix-code/law-suite-api-v1/commit/69e8a37c77e10c92e943b410a0e104b7204be664))

## [1.12.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.11.0...v1.12.0) (2026-08-18)


### Features

* **case:** implement Case Milestones CRUD and workflow endpoints ([2dcf58c](https://github.com/viskamnix-code/law-suite-api-v1/commit/2dcf58c6cd2fbc178d806cb8d5ee4c3f5c8460a3))

## [1.11.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.10.0...v1.11.0) (2026-08-17)


### Features

* **audit-logs:** add employee access audit log APIs & update plan permission seeders ([41fa18d](https://github.com/viskamnix-code/law-suite-api-v1/commit/41fa18d9bdac64606fc0ff8f035bfe4654437b54))
* **audit-logs:** implement firm & platform activity logs with browser detection ([48b99a7](https://github.com/viskamnix-code/law-suite-api-v1/commit/48b99a74dfca82b5739c73a381f5935c37d5295d))
* implement productivity metrics endpoint with employee scores and trend analysis ([4bdb7c2](https://github.com/viskamnix-code/law-suite-api-v1/commit/4bdb7c240b5fb6a363f8e326500ce637cec4a7f5))
* **task:** add GET /tasks/checklists/:id endpoint to retrieve checklist item by ID ([e8e2f38](https://github.com/viskamnix-code/law-suite-api-v1/commit/e8e2f386085a988d04443b42bf9b9d0d173971d0))


### Bug Fixes

* return only active organization licenses in GET /plans endpoint ([9bd4e69](https://github.com/viskamnix-code/law-suite-api-v1/commit/9bd4e69620c97d5dc7efeb1cb77495813a135f0f))
* **roles:** fallback null license_id to active organization license ([b241be6](https://github.com/viskamnix-code/law-suite-api-v1/commit/b241be6b408f963325e2fc335be9ab13e9ddd9da))

## [1.10.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.9.2...v1.10.0) (2026-08-14)


### Features

* **subscription:** return assigned users for GET /subscriptions/users endpoint ([459721f](https://github.com/viskamnix-code/law-suite-api-v1/commit/459721fcebb941af1d9104be2d31bea5ad335836))

### [1.9.2](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.9.1...v1.9.2) (2026-08-14)

### [1.9.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.9.0...v1.9.1) (2026-08-14)


### Bug Fixes

* prisma ([169e13a](https://github.com/viskamnix-code/law-suite-api-v1/commit/169e13a04cfa94b3e79929ea317c38c9eab11f54))

## [1.9.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.8.0...v1.9.0) (2026-08-14)


### Features

* update getUser access control for Super Admin and Tenant Admin roles ([849c3d5](https://github.com/viskamnix-code/law-suite-api-v1/commit/849c3d511adc73894b93a864456ed019b97d6ede))

## [1.8.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.7.1...v1.8.0) (2026-08-14)


### Features

* add billing period to tenant and planDetails API responses ([969474a](https://github.com/viskamnix-code/law-suite-api-v1/commit/969474ab41cc87ce0fd23a3a9abd8913883dcc4f))
* add document version restore endpoint ([a9f461d](https://github.com/viskamnix-code/law-suite-api-v1/commit/a9f461dab3489a30d4c947169b605590b3c11aab))
* add expired document feature with auto-expiration cron and restoration support ([00ddf6e](https://github.com/viskamnix-code/law-suite-api-v1/commit/00ddf6e16359a1cfe3950d98e93e90bff0649151))
* add subscription billing period to Subscription model and getTenantsRepo API ([8169f96](https://github.com/viskamnix-code/law-suite-api-v1/commit/8169f968413168c78f4b19f25dcf8ff7951a38f0))
* add subscription expiry cron and renewal API endpoints ([fed6b86](https://github.com/viskamnix-code/law-suite-api-v1/commit/fed6b8666e5e0bce405aa6407af36c6a77f817c7))
* **appointments:** implement CRUD, approval/rejection, rescheduling, completion, validation, and audit logging ([45890c5](https://github.com/viskamnix-code/law-suite-api-v1/commit/45890c5ed572d705ded389915720f00ec85a3c9b))
* **auth,subscription:** add OTP resend flow and license seat management ([a5ae0ce](https://github.com/viskamnix-code/law-suite-api-v1/commit/a5ae0cec50de0339fba3dc7b5a6813feb03d530f))
* **auth:** add resend OTP flow for forgot password ([3d94ae4](https://github.com/viskamnix-code/law-suite-api-v1/commit/3d94ae4cee3e14c22523fd588b4dad392d30fc07))
* auto-generate case hearing numbers ([4a5871f](https://github.com/viskamnix-code/law-suite-api-v1/commit/4a5871f57ba9514a50e67d6abccbd3572976e769))
* automate subscription endDate calculation for monthly and yearly plans ([d3df9a2](https://github.com/viskamnix-code/law-suite-api-v1/commit/d3df9a2fc712abac189c841074a781b5bebb9be2))
* **calendar:** add role-based calendar filtering ([3f25aaf](https://github.com/viskamnix-code/law-suite-api-v1/commit/3f25aaf9aa79e573763bedee497eaa8ac0156ef6))
* **case:**  Case- Task Time Entries APIs ([70e2f7b](https://github.com/viskamnix-code/law-suite-api-v1/commit/70e2f7b61627af9ebe6d7d1cb728e97c08b9a6ef))
* **case-documents:** add confidentiality, tags, and document expiration support ([6bb6506](https://github.com/viskamnix-code/law-suite-api-v1/commit/6bb650697231e9336c1112da0fe5b8bdc3ba9679))
* **case-member:** implement complete case member workflow ([51a1c3d](https://github.com/viskamnix-code/law-suite-api-v1/commit/51a1c3dbf1b00516686bd74ee96d48787303c29e))
* **case:** add API to update case status ([c988555](https://github.com/viskamnix-code/law-suite-api-v1/commit/c988555d20f7efd07cb7929db7c7382511961ddd))
* **case:** add case category filter to get cases API ([6850c1c](https://github.com/viskamnix-code/law-suite-api-v1/commit/6850c1c65b81e88cd1b96f2bdb6f68c7b5ced5e8))
* **case:** add case members endpoint and assign roleId during case creation ([5d7c232](https://github.com/viskamnix-code/law-suite-api-v1/commit/5d7c23217af604fd1e1f5b16a0b1470c9608a923))
* **case:** add status history route with permission ([6c90b79](https://github.com/viskamnix-code/law-suite-api-v1/commit/6c90b79e182b90bfb74da7d565660f52233f837f))
* **client:** refactor client CRUD APIs and dynamic role permission syncing ([4db5c42](https://github.com/viskamnix-code/law-suite-api-v1/commit/4db5c424a2dc2c6085ebcbacac17f364ce6a23ae))
* complete tenant onboarding flow with registration and order creation ([72c4363](https://github.com/viskamnix-code/law-suite-api-v1/commit/72c43635003aed4ed55e0a3c7fbcf9fd8a9f715a))
* **document:** introduce dedicated versioning endpoints and refactor update flow ([7e92974](https://github.com/viskamnix-code/law-suite-api-v1/commit/7e9297469dc14dd6f63870d1923d6158ba742c4b))
* **documents:** implement permission-based file streaming and absolute proxy URLs ([c99de79](https://github.com/viskamnix-code/law-suite-api-v1/commit/c99de794aca74bde8fc96246104fed422c24ac23))
* **document:** support deleting specific document version ([ffe4397](https://github.com/viskamnix-code/law-suite-api-v1/commit/ffe4397f09150989e77632465570d2bb0d4145d7))
* enhance archived document restore and archive metadata ([76e3afa](https://github.com/viskamnix-code/law-suite-api-v1/commit/76e3afa9311eecf543428dbe684d2f6caf9102de))
* **export:** add missing task export columns ([d56a9b5](https://github.com/viskamnix-code/law-suite-api-v1/commit/d56a9b52eee91f1f9a196dfa4b5dd09ba90d254a))
* **hearings:** implement CaseHearing module and auto-hearing creation ([7f7146c](https://github.com/viskamnix-code/law-suite-api-v1/commit/7f7146cda17f39d390eb3a4de245836f3eac1a47))
* **hearing:** sync hearing data with case ([a17a9a5](https://github.com/viskamnix-code/law-suite-api-v1/commit/a17a9a56da0d2ae3ac972f98fe9eddd68d02bdd1))
* implement appointment management flow ([07ee767](https://github.com/viskamnix-code/law-suite-api-v1/commit/07ee767532d4b2e166c7c6ab051546129bef3c1a))
* multi-permission authorization middleware and getUser role isolation ([5ad5b5c](https://github.com/viskamnix-code/law-suite-api-v1/commit/5ad5b5caae178c06bb2a858f9bf37b7157d679f6))
* **order:** return license count in order response ([ce7ed3a](https://github.com/viskamnix-code/law-suite-api-v1/commit/ce7ed3a9706434abc09e608d90b1c4d30a72bebf))
* refactor case document management and complete appointment workflow ([2a873de](https://github.com/viskamnix-code/law-suite-api-v1/commit/2a873de567d25e8b3d9b5feb12677d115b3d83f3))
* return license details and GST calculation in registration ([abf2b1f](https://github.com/viskamnix-code/law-suite-api-v1/commit/abf2b1f422f7a2a4d5ed635ca0efc834e3ce46dd))
* return registration details from initiate and register endpoints ([ddeb3b9](https://github.com/viskamnix-code/law-suite-api-v1/commit/ddeb3b9704a24411ca6f64d9b049cd20680d168a))
* **settings:** support category-based allowedExtensions in storage config ([34930b5](https://github.com/viskamnix-code/law-suite-api-v1/commit/34930b5525eecea2e68dbf180b51b71d8cc8f815))
* **subscription:** add organization-license, payment order, and payment verification APIs ([d196eae](https://github.com/viskamnix-code/law-suite-api-v1/commit/d196eae38fc7dbe5ad597bd2573606a37b652d96))
* **subscription:** add standalone endpoint to retrieve subscription details by ID ([3c38bcc](https://github.com/viskamnix-code/law-suite-api-v1/commit/3c38bcc8c26532fffc983f8c0f32b7ba3401fb0a))
* **subscription:** add super admin onboarding payment and expired tenant renewal workflows ([1a8f65b](https://github.com/viskamnix-code/law-suite-api-v1/commit/1a8f65b9f61a969608c5b51214d1762ab1987b92))
* **subscription:** support super admin and organization admin access ([44b7f09](https://github.com/viskamnix-code/law-suite-api-v1/commit/44b7f096c3f58d0b470db106af0207a4f466edb7))
* **subscription:** support super admin cross-tenant listing and organization query filtering; fix get all tenants API typo ([022425e](https://github.com/viskamnix-code/law-suite-api-v1/commit/022425e79499f39d0e0eecdc3cdcfb38498bcce7))
* **subscription:** sync admin plan permissions and enforce license seat management ([41b2ccf](https://github.com/viskamnix-code/law-suite-api-v1/commit/41b2ccffa6e68c6c6c0488bd84d77fab5057801a))
* sync role permissions with active plan subscriptions ([9d8d011](https://github.com/viskamnix-code/law-suite-api-v1/commit/9d8d01128d7efe31eeef5acc2a8d75b5379cfa11))
* **task-category:** add CRUD APIs for task categories ([3ca9015](https://github.com/viskamnix-code/law-suite-api-v1/commit/3ca9015c137bbb6c9576466ab797d62fae3c675f))
* **task-note-comments:** add read, update, and delete APIs ([cceb260](https://github.com/viskamnix-code/law-suite-api-v1/commit/cceb260c0e268fe5ce4eda7fb00c17a1171b7ad5))
* **task-notes:** add comment creation endpoint ([aa1fd64](https://github.com/viskamnix-code/law-suite-api-v1/commit/aa1fd6494e1c54bbf6c566b591679bcaee411378))
* **task-time-entry:** add updatedAt timestamp ([da74b23](https://github.com/viskamnix-code/law-suite-api-v1/commit/da74b23b668c2447c1f9e0782d36cf540865bb96))
* **task-time-entry:** include task and user details in responses ([654ec8d](https://github.com/viskamnix-code/law-suite-api-v1/commit/654ec8d9b5b3c85941c58a3340481d3f06eac42f))
* **task-time:** implement TaskTimeEntry and fix related bugs ([c937b63](https://github.com/viskamnix-code/law-suite-api-v1/commit/c937b63c1b05e1a7b8563222b90010404bd72bf9))
* **task:** add actual cost and reminder sent support ([b78193f](https://github.com/viskamnix-code/law-suite-api-v1/commit/b78193ff3c1a9c9db0cb66d8e20b9bc93dc90401))
* **task:** add conditional response for parent and child tasks ([2ab767a](https://github.com/viskamnix-code/law-suite-api-v1/commit/2ab767a25c09af9b801d9ecdfb4068d779b5d5dc))
* **task:** add get case tasks API ([488d617](https://github.com/viskamnix-code/law-suite-api-v1/commit/488d6179333a7c42c1e5d79b8760c20fc4702d9a))
* **task:** add GET task history by ID endpoint ([bc79b09](https://github.com/viskamnix-code/law-suite-api-v1/commit/bc79b0917bdeaebd9898ae1bb3959719fc2f27ee))
* **task:** add task history, case task details endpoint, and return only parent tasks ([f69356a](https://github.com/viskamnix-code/law-suite-api-v1/commit/f69356a884e70145f0b79f84f9ca46394fa58fa4))
* **task:** implement complete task workflow with notes, comments, and attachments ([ef7334a](https://github.com/viskamnix-code/law-suite-api-v1/commit/ef7334a0d58a98f42290c19242485dac20851bda))
* **task:** implement getTaskSubtasks with parent task details and pagination ([1dbb655](https://github.com/viskamnix-code/law-suite-api-v1/commit/1dbb65555e8e28d0e555e01566bda6395ae117f5))
* **task:** implement task checklist management and remove unused case model code ([6743b2a](https://github.com/viskamnix-code/law-suite-api-v1/commit/6743b2a32761082b97112f170999dddf24008ada))
* **task:** implement task CRUD with assignment, attachments, validation, and audit logging ([454f2aa](https://github.com/viskamnix-code/law-suite-api-v1/commit/454f2aad1f02ce7df43ee569d9cef08959797155))
* **tasks:** add task notes with file attachments and note comments ([36bb621](https://github.com/viskamnix-code/law-suite-api-v1/commit/36bb621219e879fbd4e5ce8b80ba8e7be89354c8))
* **tenant:** add admin and tenant API support ([651bd92](https://github.com/viskamnix-code/law-suite-api-v1/commit/651bd9283cb6ec308ee96fc9068585b837d36ae9))
* **tenant:** add POST /tenants endpoint for super admin tenant creation ([397903d](https://github.com/viskamnix-code/law-suite-api-v1/commit/397903da0646debada52ae45dd049f9734e90cd3))
* **time-entry:** add global time entries API with role-based access ([06e5836](https://github.com/viskamnix-code/law-suite-api-v1/commit/06e58365e055672fd1924e1aa0f4bd84b564b7cc))
* update case and hearing status enums ([efdd541](https://github.com/viskamnix-code/law-suite-api-v1/commit/efdd541ea7db8c1cda6439f0f057c691e85731a4))


### Bug Fixes

* add missing export columns and correct case routes ([36eb9d2](https://github.com/viskamnix-code/law-suite-api-v1/commit/36eb9d2dbcee679f027d0d62ab14a1f1e9b35335))
* add missing import in case controller ([1ff2225](https://github.com/viskamnix-code/law-suite-api-v1/commit/1ff2225e98dda59782087df5969f9064dc861293))
* add missing period column migration to Subscription table ([8a92837](https://github.com/viskamnix-code/law-suite-api-v1/commit/8a92837f67badf73816c2abef1937b303f95f374))
* add role filter to get all users and return remaining days from expires_at in document model ([2663114](https://github.com/viskamnix-code/law-suite-api-v1/commit/2663114d0e38e170ae5fd83112b2abcc331aae50))
* add version count to get case documents API ([f563d50](https://github.com/viskamnix-code/law-suite-api-v1/commit/f563d50b16d84f8ef82e6d5bf0d8499d2028f654))
* **auth:** fix forgot password OTP resend email recipient ([e7c9269](https://github.com/viskamnix-code/law-suite-api-v1/commit/e7c926936f8b7f5ccb2a6c68c162953a21990332))
* **case:** update case members with role IDs and createdBy relation ([e478b96](https://github.com/viskamnix-code/law-suite-api-v1/commit/e478b9694288e58001939d0b14e8457feebb47d3))
* **document-version:** resolve document version API issues ([c74a3c4](https://github.com/viskamnix-code/law-suite-api-v1/commit/c74a3c4b0cccd42e21a06281b49bd2576dcb8988))
* handle undefined request body in document update ([95363ea](https://github.com/viskamnix-code/law-suite-api-v1/commit/95363eab2a20b8f1c29049943f1c296c510a5a64))
* PUT note FormData handling ([f90a3c6](https://github.com/viskamnix-code/law-suite-api-v1/commit/f90a3c664c799fa7e40e857667524d0780ad612b))
* **razorpay:** resolve env loading and order creation error ([b1ec3a0](https://github.com/viskamnix-code/law-suite-api-v1/commit/b1ec3a0f2e29d73a30cf6aa031764ae9909471fd))
* resolve document and document version bugs ([3d182eb](https://github.com/viskamnix-code/law-suite-api-v1/commit/3d182eba5a97f47d32d115f7bc40631229143785))
* resolve document version bugs ([de67e7e](https://github.com/viskamnix-code/law-suite-api-v1/commit/de67e7e307ba4b802484c8f6764bf3b14675bb33))
* resolve get case documents API error ([59163c7](https://github.com/viskamnix-code/law-suite-api-v1/commit/59163c7d03692da84f53de7f3d8aec2093d82032))
* resolve minor bug in task endpoint ([55f4a8e](https://github.com/viskamnix-code/law-suite-api-v1/commit/55f4a8e7bd6fffd40ed7b38387f12dea37ae302b))
* **task:** include actual hours, completed date, and archive status ([7035bd2](https://github.com/viskamnix-code/law-suite-api-v1/commit/7035bd2c770617ddcc657c949565eb2c8c1458d0))
* **task:** return only parent tasks in getTasks API ([528ec18](https://github.com/viskamnix-code/law-suite-api-v1/commit/528ec18838f931520618ad8fde5bb51c5142f867))
* **tenant:** include plan details in GET /tenants API response ([364eebe](https://github.com/viskamnix-code/law-suite-api-v1/commit/364eebec950ea72280e94ed653ef71d9f2a1cb8c))
* **tenant:** update permissions and add columns to tenant listing ([86d6e65](https://github.com/viskamnix-code/law-suite-api-v1/commit/86d6e650a25fdfd86e108cbf0a41181166b5514a))
* **tenant:** update tenant repository and routes ([62b8d5e](https://github.com/viskamnix-code/law-suite-api-v1/commit/62b8d5e879fc1104777318d99d33d11ae8413173))

### [1.7.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.7.0...v1.7.1) (2026-07-08)


### Bug Fixes

* case update ([3f1b6ef](https://github.com/viskamnix-code/law-suite-api-v1/commit/3f1b6efa5335d49bba809bc3c7179c8edcd6d0c7))

## [1.7.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.6.0...v1.7.0) (2026-06-17)


### Features

* fix seeders ([8129c7f](https://github.com/viskamnix-code/law-suite-api-v1/commit/8129c7f27a9535221233e39c828962c6489fba4a))
* implement audit logs extensions and access history management ([d64a68d](https://github.com/viskamnix-code/law-suite-api-v1/commit/d64a68dccc0bd7ade9c4bbf30999aa707a765181))
* implement document folder structure, version control, and trash system ([c6ef7ac](https://github.com/viskamnix-code/law-suite-api-v1/commit/c6ef7ac7e9c3ad845b860ccf47c2ad82e49e4723))
* implement download access control and delete restrictions ([16afb28](https://github.com/viskamnix-code/law-suite-api-v1/commit/16afb28265bdf985f2900b8978f7c936879ae321))
* implement tasks and notes ([4b25c7d](https://github.com/viskamnix-code/law-suite-api-v1/commit/4b25c7dc3e482f2ff1ac2d648e32de924c39a351))
* update user management CRUD routes and validation for new prisma schema ([620727d](https://github.com/viskamnix-code/law-suite-api-v1/commit/620727de07beacbb2885cd70e8b87cd030396383))


### Bug Fixes

* user update and cases flow  schema create ([3eb3e09](https://github.com/viskamnix-code/law-suite-api-v1/commit/3eb3e099317729e46475019758261b170035a601))

## [1.5.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.6.0...v1.5.0) (2026-05-23)


### Features

* fix seeders ([8129c7f](https://github.com/viskamnix-code/law-suite-api-v1/commit/8129c7f27a9535221233e39c828962c6489fba4a))
* implement audit logs extensions and access history management ([d64a68d](https://github.com/viskamnix-code/law-suite-api-v1/commit/d64a68dccc0bd7ade9c4bbf30999aa707a765181))
* implement document folder structure, version control, and trash system ([c6ef7ac](https://github.com/viskamnix-code/law-suite-api-v1/commit/c6ef7ac7e9c3ad845b860ccf47c2ad82e49e4723))
* implement download access control and delete restrictions ([16afb28](https://github.com/viskamnix-code/law-suite-api-v1/commit/16afb28265bdf985f2900b8978f7c936879ae321))
* implement tasks and notes ([4b25c7d](https://github.com/viskamnix-code/law-suite-api-v1/commit/4b25c7dc3e482f2ff1ac2d648e32de924c39a351))

## [1.4.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.6.0...v1.4.0) (2026-05-21)


### Features

* fix seeders ([8129c7f](https://github.com/viskamnix-code/law-suite-api-v1/commit/8129c7f27a9535221233e39c828962c6489fba4a))
* implement audit logs extensions and access history management ([d64a68d](https://github.com/viskamnix-code/law-suite-api-v1/commit/d64a68dccc0bd7ade9c4bbf30999aa707a765181))
* implement document folder structure, version control, and trash system ([c6ef7ac](https://github.com/viskamnix-code/law-suite-api-v1/commit/c6ef7ac7e9c3ad845b860ccf47c2ad82e49e4723))
* implement download access control and delete restrictions ([16afb28](https://github.com/viskamnix-code/law-suite-api-v1/commit/16afb28265bdf985f2900b8978f7c936879ae321))
* implement tasks and notes ([4b25c7d](https://github.com/viskamnix-code/law-suite-api-v1/commit/4b25c7dc3e482f2ff1ac2d648e32de924c39a351))

## [1.6.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.5.0...v1.6.0) (2026-05-07)


### Features

* implement dynamic file validation and physical profile image uploads ([1c04a1b](https://github.com/viskamnix-code/law-suite-api-v1/commit/1c04a1bda35e3e9e8bccf32d7354612f8b539da5))

## [1.5.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.4.0...v1.5.0) (2026-05-06)


### Features

* add subscriptions listing and organization plans APIs with permissions and pagination ([1a5e2ac](https://github.com/viskamnix-code/law-suite-api-v1/commit/1a5e2ac5e0b0e20063364f281ffdbab36d1f5430))

## [1.4.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.3.1...v1.4.0) (2026-05-06)


### Features

* add storage config API + case document uploads + client management ([51a5cf9](https://github.com/viskamnix-code/law-suite-api-v1/commit/51a5cf93204c6e4ca767d9c2ee0df8700b7ff69d))

### [1.3.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.3.0...v1.3.1) (2026-04-28)

## [1.3.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.2.1...v1.3.0) (2026-04-27)


### Features

* add case document & hearing APIs with validation and user relation ([cdcf452](https://github.com/viskamnix-code/law-suite-api-v1/commit/cdcf452167ee55db431e733438feb383a1087e77))

### [1.2.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.2.0...v1.2.1) (2026-04-25)

## [1.2.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.1.4...v1.2.0) (2026-04-24)


### Features

* add audit logging for user login ([aa28240](https://github.com/viskamnix-code/law-suite-api-v1/commit/aa2824001bb618eda1a0c8a89a14c7b8b5deb2ae))


### Bug Fixes

* fix user management apis ([f798a14](https://github.com/viskamnix-code/law-suite-api-v1/commit/f798a143e709082107791d4ded5b92d4f83da118))

### [1.1.4](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.1.3...v1.1.4) (2026-04-24)


### Bug Fixes

* correct role assignment logic and enforce organization validation ([1ae0bfd](https://github.com/viskamnix-code/law-suite-api-v1/commit/1ae0bfd4de0cf107d58376a56cb3de1b59bb8039))

### [1.1.3](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.1.2...v1.1.3) (2026-04-22)

### [1.1.2](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.1.1...v1.1.2) (2026-04-22)


### Bug Fixes

* refresh token update ([cc258f0](https://github.com/viskamnix-code/law-suite-api-v1/commit/cc258f09b03f96e1ad173fdc6557f83317169ebf))

### [1.1.1](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.1.0...v1.1.1) (2026-04-22)


### Bug Fixes

* replace getUser logic with helper for extracting id , role,etc., improve tax repo handling, enhance error handling, and remove plan name normalization ([272426d](https://github.com/viskamnix-code/law-suite-api-v1/commit/272426d620ddb51d822477be8350bbc03d224a28))

## [1.1.0](https://github.com/viskamnix-code/law-suite-api-v1/compare/v1.0.18...v1.1.0) (2026-04-21)


### Features

* replace auth middleware with permission-based authorization and add JWT helper for user context ([f3f2fad](https://github.com/viskamnix-code/law-suite-api-v1/commit/f3f2fad9e5cc008dcedbe4f8fcc67866d0b5b995))
* replace auth middleware with permission-based authorization and add JWT helper for user context ([d683ad0](https://github.com/viskamnix-code/law-suite-api-v1/commit/d683ad0edd95606276ab208c899616ce0d493d4d))


### Bug Fixes

* correct license update flow and include createdBy in response ([48ca612](https://github.com/viskamnix-code/law-suite-api-v1/commit/48ca6122fedf8157637044f23ab891daa1967f35))

### 1.0.1 (2026-02-04)
