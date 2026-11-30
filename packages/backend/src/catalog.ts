// Setup catalog: the levels and item types a display may choose from, plus the item count bounds.
// The catalog is configuration. It is injected into the backend so tests can use their own values.

export interface Level {
  readonly id: string;
  readonly name: string;
}

export interface ItemType {
  readonly id: string;
  readonly name: string;
}

export interface ItemCountBounds {
  readonly min: number;
  readonly max: number;
  readonly default: number;
}

export interface SetupCatalog {
  readonly levels: readonly Level[];
  readonly itemTypes: readonly ItemType[];
  readonly itemCount: ItemCountBounds;
  readonly defaultItemTypeIds: readonly string[];
}

export class CatalogError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid setup catalog: ${problems.join("; ")}`);
    this.name = "CatalogError";
  }
}

// Returns all consistency problems of a catalog. An empty list means the catalog is consistent.
export function findCatalogProblems(catalog: SetupCatalog): string[] {
  const problems: string[] = [];

  const levelIds = catalog.levels.map((level) => level.id);
  if (new Set(levelIds).size !== levelIds.length) {
    problems.push("level ids are not unique");
  }

  const itemTypeIds = catalog.itemTypes.map((itemType) => itemType.id);
  const itemTypeIdSet = new Set(itemTypeIds);
  if (itemTypeIdSet.size !== itemTypeIds.length) {
    problems.push("item type ids are not unique");
  }

  const { min, max, default: fallback } = catalog.itemCount;
  if (![min, max, fallback].every((value) => Number.isInteger(value))) {
    problems.push("itemCount min, max and default must be integers");
  } else if (!(min <= fallback && fallback <= max)) {
    problems.push("itemCount default must lie within min..max");
  }

  const defaults = catalog.defaultItemTypeIds;
  if (new Set(defaults).size !== defaults.length) {
    problems.push("defaultItemTypeIds contains duplicates");
  }
  for (const id of defaults) {
    if (!itemTypeIdSet.has(id)) {
      problems.push(`defaultItemTypeIds refers to unknown item type "${id}"`);
    }
  }

  return problems;
}

// Throws a CatalogError if the catalog is inconsistent. The backend must not start in that case.
export function assertValidCatalog(catalog: SetupCatalog): SetupCatalog {
  const problems = findCatalogProblems(catalog);
  if (problems.length > 0) {
    throw new CatalogError(problems);
  }
  return catalog;
}
