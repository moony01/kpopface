# Isolated Kpopface comment regression

```sh
node --test _tests/comment-safety/*.test.mjs
```

Use Node 22, local Docker with the preloaded Postgres 17.6.1.166 and PostgREST v14.5 images, Git history containing 0b155b3, and the Supabase JS 2.39.3 UMD bundle at ~/.cache/kft-comment-fixture/supabase-js-2.39.3.cjs. The runner checks the bundle against the Pages SRI. To prepare the bundle on a development machine, use:

```sh
mkdir -p ~/.cache/kft-comment-fixture && curl -fSsL --proto '=https' 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.39.3/dist/umd/supabase.min.js' -o ~/.cache/kft-comment-fixture/supabase-js-2.39.3.cjs
```

The database uses a dedicated Docker network namespace with networking disabled, and PostgREST uses its loopback. Credentials are generated for synthetic fixtures. The historical test model is retained in this directory so the 51 candidate digest remains reproducible. Release tests model the restricted 51 grants and execute the separate 57 operator file before testing both client versions. This directory is excluded from Jekyll. SQL here is fixture data and should not be used by the database operator.

For the independent read-only handoff, use the two local clients at http://127.0.0.1:3817/?client=candidate and http://127.0.0.1:3817/?client=cached:

    node _tests/comment-safety/preview.mjs
    node _tests/comment-safety/verify-preview.mjs

The preview uses the exact operator SQL in the isolated database. Its evidence endpoint identifies both the unchanged 51 UI candidate and the release SQL by SHA-256. It seeds only synthetic records, then accepts GET requests. Only the local REST origin is allowed in the page; the deployment client configuration is replaced with synthetic settings. Check page 2 for parent 1 and replies 2 and 4, and page 1 after returning. The cached client still renders management buttons on the empty parent card; the candidate shows the deleted notice. The validator compares script bytes and read-only GET responses without saving credentials or comment content.
