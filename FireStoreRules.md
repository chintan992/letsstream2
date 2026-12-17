# Firestore security rules

The rules live in [`firestore.rules`](./firestore.rules). That file is the single source of truth and
is what `firebase.json` deploys:

```bash
firebase deploy --only firestore:rules
```

This document used to hold a full copy of the rules. The copy drifted: it never gained the `simklSync`
match block, so anyone who deployed from here would have silently broken Simkl sync, and the two files
described different security postures with no way to tell which was live. Do not paste the rules back
into this file — link to it, or add the note to `ENGINEERING_AUDIT_LEDGER.md`.

## What the rules enforce

| Collection(s)                                                                       | Rule                                                                   |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `users`, `userPreferences`, `mediaPreferences`, `featureNotifications`, `simklSync` | owner only, keyed by `{userId}` in the path                            |
| `watchHistory`, `favorites`, `watchlist`                                            | read/delete by `user_id`; create/update must also keep `user_id` equal |
| anything else                                                                       | denied by the catch-all `allow read, write: if false`                  |

`isAuthenticated()` requires `request.auth.token.email_verified == true` on top of `request.auth != null`.
The app never publishes an unverified session, but the check exists in the browser only, and the public
Firebase API key allows a token to be minted for an unverified account through the REST API. The rule is
what actually stops that account from touching data.

## Indexes

`firestore.indexes.json` is deployed by the same command (`--only firestore:indexes`).
