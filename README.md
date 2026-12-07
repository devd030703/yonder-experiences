# Yonder Experiences

Built and maintained by Dev Deepak. This site compares the value of current Yonder experiences and lets the community add offers from app screenshots. It was forked from [Dan Billson's original repository](https://github.com/danbillson/yonder-experiences).

## Tools

- Next.js 15
- Tailwind
- shadcn/ui
- recharts
- ultracite

## Contributing

Contributions to [Dev Deepak's repository](https://github.com/devd030703/yonder-experiences) are welcome through pull requests.

_Original sample data_

The original sample data is located in `src/lib/experiences.ts`. The new community flow below is used for current submissions.

## Community screenshot uploads

Visitors can upload a Yonder app screenshot without filling in a form. The image is sent to the server for OCR, processed in memory and not stored. The server extracts the experience name, selected points and pound value, earn rate and expiry, and checks that the displayed spend and earned points agree. A valid offer is saved to a **private Vercel Blob store** and appears immediately in the community list. Duplicate screenshots do not create duplicate entries.

The app infers the expiry year from the upload date in London. An expiry date that has already passed is rejected. Only the selected redemption tier's point cost is known from this screenshot layout; the other tiers are not guessed. Reports are saved under `reports/` in the private Blob store. The owner can open `/admin` to review reports and hide, correct or restore entries.

Set `BLOB_READ_WRITE_TOKEN` for the private Blob store and `ADMIN_PASSWORD` for owner review. The owner signs in with username `owner` and the configured password. Uploads are limited to eight and reports to twenty per IP per hour using private Blob markers. Screenshots must be JPG, PNG or WebP and under 4 MB. The checks validate the displayed numbers, but a convincing altered screenshot could still pass; the owner review page is the correction path.

## Browsing offers

The **All current offers** list combines a text search, a category (All, Dining, Shopping, Other) and an optional points balance, then sorts by best value, soonest expiry or name. "Other" is every category except Dining and Shopping (for example Events and Fit & Well); category matching ignores case. **Reset filters** clears the search, category and balance and restores the best-value sort. The list shows how many offers match out of all current offers. "Best value right now" always shows the best offer overall and is not affected by search, category, balance or sort.

The balance box is optional: leave it blank to see every offer. Offers are only checked for validity when loaded: the offers response must be well formed (an empty description is allowed, as the owner review page can save one) and every redemption tier must give a finite value per 1,000 points, otherwise the whole response is rejected and the last good offers stay on screen.

The optional balance is a non-negative whole number of points (zero is allowed). Blank means no balance filter. It only compares your balance with the **selected redemption tier** of each offer (`redeemValues[0]`), because that is the only tier whose point cost is known from a screenshot. Other tiers are not guessed, so an offer hidden by the balance filter could still be redeemable at another tier in the Yonder app. A negative, fractional, non-numeric or too-large value is explained next to the field and **not applied**: search and category still filter, and no offers are hidden because of it.

If a refresh fails after offers have loaded, the last good offers (including the best offer) stay on screen with a notice that they may be out of date and a Retry button; the notice stays while a retry is in progress. The pure browsing helpers live in `src/lib/browse-offers.ts` and the page view in `src/components/offers-browser.tsx`.

## Checks

```sh
npm test
npm run typecheck
npm run build
```

`npm test` runs `vitest run`. Vitest is a direct dev dependency pinned to `3.2.4` (the version already resolved in `bun.lock`; only the workspace entry was added, no resolutions changed). No DOM library is installed, so the page tests use `react-dom/server` for first-paint output, call the component function with a stand-in for its hooks to run the real search, sort, category, balance and Reset handlers, and test the filter reducer directly. They do **not** type, click or dispatch real browser events; that needs a real DOM and is not covered.

Lint only the files changed or added relative to `HEAD` (tracked changes plus untracked files) with exactly:

```sh
{ git diff --name-only -z --diff-filter=ACM HEAD -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.json' '*.jsonc'; git ls-files --others --exclude-standard -z -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.json' '*.jsonc'; } | xargs -0 ./node_modules/.bin/biome check
```

`npm run lint` (`biome check .`) is diagnostic only: it still reports pre-existing errors in files this feature does not touch, so it is not clean repo-wide and those errors are not hidden or fixed here.
