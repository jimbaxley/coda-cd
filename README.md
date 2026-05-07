# Campaign Deputy Coda Pack

This workspace contains a Coda Pack for Campaign Deputy using the official Coda Pack SDK and CLI.

## Implemented

- `People` sync table backed by `GET /v1/peoples`
- `GetPerson(personId, fields)` formula backed by `GET /v1/people/{id}`
- `ListPeopleCustomFields()` formula backed by `GET /v1/people/custom-fields`
- `AddPerson(...)` action backed by `POST /v1/people`

## Install

```sh
npm install
```

## Validate and Build

```sh
npx coda validate pack.ts
npx coda build pack.ts
```

## Authenticate

Register the Coda account you want to publish with:

```sh
npx coda register
```

Set the Campaign Deputy bearer token used when testing formulas locally:

```sh
npx coda auth pack.ts
```

The Pack uses bearer-token auth against:

- `https://us.api.campaigndeputy.app`

## Create or Link a Pack in Coda

Create a new Pack in your authenticated Coda account:

```sh
npx coda create pack.ts
```

Or link this workspace to an existing Pack:

```sh
npx coda link . <packIdOrUrl>
```

## Upload

```sh
npx coda upload pack.ts
```

Release a version after upload:

```sh
npx coda release pack.ts
```