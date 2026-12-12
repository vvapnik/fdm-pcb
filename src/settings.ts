/** User-adjustable geometry parameters (millimetres). */
export interface Settings {
  sides: 1 | 2;
  /** Turn the board over before modelling (bottom copper → top, legend → bottom). */
  flip: boolean;
  /** Substrate thickness for a single-sided board. */
  substrate: number;
  /** Substrate thickness of each half of a double-sided board. */
  halfSubstrate: number;
  /** Height of the raised copper relief above the substrate. */
  relief: number;
  /** Copper grow (+) / shrink (-) offset applied before extrusion. */
  copperOffset: number;
  /** Gaps narrower than this are highlighted in the preview. */
  minClearance: number;
  /** Fixture fit clearance: pin ⌀ = hole ⌀ − this; pocket = outline + this per side. */
  pinClearance: number;
  /** Fixture base plate thickness. */
  fixtureBase: number;
  /** How far fixture pins stick out above the stacked parts. */
  pinExtra: number;
  /** Foil stencil: scalpel slot width, plate thickness, bridge height above the plate. */
  stencilSlot: number;
  stencilThickness: number;
  stencilBridge: number;
  /** Bridge width along the slot, and how far it rests on the plate each side. */
  stencilBridgeWidth: number;
  stencilBridgeLand: number;
  /** Plastic silkscreen: inlay depth, and the width thinner strokes are widened to. */
  silkDepth: number;
  silkMinWidth: number;
}

export const DEFAULT_SETTINGS: Settings = {
  sides: 1,
  flip: false,
  substrate: 1.6,
  halfSubstrate: 0.6,
  relief: 0.8,
  copperOffset: 0,
  minClearance: 0.4,
  pinClearance: 0.2,
  fixtureBase: 2,
  pinExtra: 4,
  stencilSlot: 0.5,
  stencilThickness: 1.2,
  stencilBridge: 1.2,
  stencilBridgeWidth: 1.0,
  stencilBridgeLand: 0.8,
  silkDepth: 0.4,
  // Slicers drop first-layer strokes thinner than the first-layer line width
  // (Bambu Studio: 0.5 mm with a 0.4 nozzle, 0.25 mm with a 0.2 nozzle).
  silkMinWidth: 0.52,
};
