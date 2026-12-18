# Review Guidelines

Guidance for reviewers (human and automated) on what matters most in this repo.

## Critical areas

- **SQL must be parameterized.** All queries live in `src/database/recipeRepository.js`. Values from the request (params, query string, body) must be passed as `?` bind parameters, never concatenated or interpolated into the SQL string.
- **GET requests must be read-only.** Anything that creates, updates or deletes data must use `POST` (or `PUT`/`PATCH`/`DELETE`). A link or crawler hitting a GET URL should never change state.
- **Validate input on the server.** Client-side constraints (`required`, `<select>` options, etc.) are a convenience only. Routes must validate and reject bad input themselves, e.g. ratings must be whole numbers from 1 to 5.

## Conventions

- Routes stay thin: request parsing and rendering in `src/routes.js`, data access in `src/database/recipeRepository.js`.
- Every new endpoint needs tests in `__tests__/`, including the failure and edge cases (invalid input, missing records), not just the happy path.
- Schema changes go in `src/database/schema.js` and must be mirrored in `__tests__/test-database.js`.

## Ignore

Don't spend review time on these paths:

- `generated/**`
- `**/__snapshots__/**`, `*.snap`
- `**/fixtures/**`
