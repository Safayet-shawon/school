# Inventory, purchasing and the shop

Phase 09. The pages of the stores, of every purchase from the request to the payment, and of the
counter. The same pages are used in three workspaces: `/inventory` for the people who work with the
goods, `/finance/payables` for the accountant and `/purchasing` for the head of the school.
`paths.ts` knows where a paper lives in each of them, so no page writes an address by hand.

- `queries.ts` and `reads.ts` name the data for the browser and for the server alike.
- `parts.tsx`, `badges.tsx`, `line-fields.tsx` are the pieces every page is made of.
- `cart.ts` is the arithmetic of the counter, without React, and tested on its own. The API counts
  everything again: the browser never decides what a sale costs.
- `steps` and `mayDecide` in an answer of the API say what this person may do next. A button that is
  missing here is refused there as well.

The rules for stock, cost, approval and the ledger are in `docs/ARCHITECTURE.md` and
`docs/PERMISSIONS.md`.
