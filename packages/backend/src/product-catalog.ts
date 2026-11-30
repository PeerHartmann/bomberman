// Product catalog for setup (story 01).
// PROVISIONAL: the real item list and the item count bounds are still open (story 01, open questions).
// Replace these values before the product is used. Tests inject their own catalog and do not use this one.
import type { SetupCatalog } from "./catalog.js";

export const PRODUCT_CATALOG: SetupCatalog = {
  levels: [
    { id: "level-1", name: "Level 1" },
    { id: "level-2", name: "Level 2" },
  ],
  itemTypes: [
    { id: "item-1", name: "Item 1" },
    { id: "item-2", name: "Item 2" },
    { id: "item-3", name: "Item 3" },
  ],
  itemCount: { min: 1, max: 10, default: 5 },
  defaultItemTypeIds: ["item-1"],
};
