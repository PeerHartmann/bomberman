// Setup draft: the choice on the display before "Weiter". Pure functions, no DOM, no network.
// The draft is view state only. The backend validates the settings when the room is created.
import type { ItemCountOptions, RoomCreateRequest, SetupOptions } from "../api/types";

export interface SetupDraft {
  readonly levelId: string | null;
  readonly itemCount: number;
  readonly itemTypeIds: readonly string[];
}

// Initial draft from the catalog defaults. No level is preselected.
export function createDraft(options: SetupOptions): SetupDraft {
  return {
    levelId: null,
    itemCount: options.itemCount.default,
    itemTypeIds: [...options.defaultItemTypeIds],
  };
}

export function selectLevel(draft: SetupDraft, levelId: string): SetupDraft {
  return { ...draft, levelId };
}

// Clamps to min..max. A value that is not a finite number leaves the draft unchanged.
export function setItemCount(draft: SetupDraft, value: number, bounds: ItemCountOptions): SetupDraft {
  if (!Number.isFinite(value)) {
    return draft;
  }
  const whole = Math.trunc(value);
  const clamped = Math.min(bounds.max, Math.max(bounds.min, whole));
  return { ...draft, itemCount: clamped };
}

// Toggles one item type. Selected types keep the order in which they were added.
export function toggleItemType(draft: SetupDraft, itemTypeId: string): SetupDraft {
  const selected = draft.itemTypeIds.includes(itemTypeId);
  const itemTypeIds = selected
    ? draft.itemTypeIds.filter((id) => id !== itemTypeId)
    : [...draft.itemTypeIds, itemTypeId];
  return { ...draft, itemTypeIds };
}

// "Weiter" is only possible with a chosen level. The backend check is still authoritative.
export function canContinue(draft: SetupDraft | null): boolean {
  return draft !== null && draft.levelId !== null;
}

// Builds the room.create payload from the draft, unchanged.
export function toRoomCreateRequest(draft: SetupDraft): RoomCreateRequest {
  return {
    levelId: draft.levelId,
    itemCount: draft.itemCount,
    itemTypeIds: [...draft.itemTypeIds],
  };
}
