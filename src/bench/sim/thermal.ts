/**
 * Tuned constants of the simulation. These are game values, chosen so that the timings in the
 * team brief hold. They are not measured data.
 */
export const TUNE = {
  /** Length of one fixed simulation step, s. */
  step: 1 / 120,

  // ---- tip and heater
  /** Heat capacity of the tip, J/K. */
  tipC: 1.5,
  /** Heater power per degree below the set point, W/K. A small value makes the tip sag under load. */
  heaterGain: 1.2,
  /** Largest heater power, W. */
  heaterMax: 60,
  /** Heat loss of the tip to air, W/K. */
  tipLoss: 0.0125,
  /** Lowest and highest set point, °C. */
  setMin: 150,
  setMax: 480,

  // ---- contact between tip and joint
  /** Conductance from a clean tinned conical tip to a pad, W/K. */
  tipPad: 0.088,
  /** Conductance from a clean tinned conical tip to a lead, W/K. */
  tipLead: 0.062,
  /** Contact area of each tip relative to the conical tip. */
  tipArea: { conical: 1, chisel: 2.1 },
  /** Heat transfer of a clean tip with no tin film, relative to a tinned tip. */
  dryContact: 0.35,
  /** Part of the heat transfer that full oxide removes. */
  oxideBlock: 0.9,
  /** Extra heat transfer from a drop of liquid solder on the tip. */
  blobContact: 0.12,
  /** Heat transfer to a close neighbour pad that the side of the tip touches, relative to the main contact. It warms the pad and does not melt solder. */
  sideContact: 0.12,
  /** The side of the tip touches a neighbour pad when the coupling is above this value. */
  sideMin: 0.4,
  /** Heat transfer through braid relative to a direct contact. */
  braidContact: 0.85,

  // ---- joint heat
  /** Heat capacity of a normal through-hole pad and of a normal lead, J/K. */
  padC: 0.075,
  leadC: 0.053,
  /** Heat loss of pad and lead to the board, the part and the air, W/K. */
  padLoss: 0.0125,
  leadLoss: 0.006,
  /** Conductance between pad and lead with no wetted solder, W/K. */
  padLead: 0.005,
  /** Extra conductance between pad and lead through fully wetted solder, W/K. */
  solderLink: 0.12,
  /** Heat capacity, loss and pad-to-lead conductance of a surface-mount joint relative to through-hole. */
  smdC: 0.6,
  smdLoss: 0.7,
  /** Random spread of the heat capacity between joints (seeded), as a fraction. */
  spread: 0.03,
  /** Conductance from a pad to its copper plane, W/K. */
  padPlane: 0.075,
  /** Heat capacity of a plane, J/K, and its loss to air, W/K. */
  planeC: 5,
  planeLoss: 0.12,
  /** Conductance between two pads through a solder bridge, W/K. */
  bridgeLink: 0.02,
  /** Heat that melts 1 mm³ of wire, J. */
  meltHeat: 0.8,
  /** Solder freezes this far below the liquidus, K. */
  undercool: 3,

  // ---- wire
  /** Cross-section of 0.8 mm wire, mm². */
  wireArea: 0.503,
  /** Melt rate of the wire on through-hole joints and on the tip, mm³/s. */
  feedTht: 1.4,
  /** Melt rate on surface-mount joints, mm³/s. */
  feedSmd: 0.55,
  /** Time that the wire must push on a cold surface before the 'wire-cold' event, s. */
  coldWireS: 0.25,

  // ---- flux
  /** Flux from a wire volume equal to the joint target. */
  fluxPerTarget: 1.3,
  /** Life of flux at 250 °C, s. It halves for each fluxHalfK. */
  fluxLife: 6,
  fluxHalfK: 70,
  /** Flux starts to be used up at this temperature, °C. */
  fluxActiveC: 150,
  /** Flux that remains active after the solder freezes, as a fraction. */
  fluxAfterFreeze: 0.1,
  /** Life of the flux in solder on the tip, s. */
  blobFluxLife: 0.35,
  /** Charring rate at 300 °C with no live flux, 1/s. It doubles for each burnHalfK. */
  burnRate: 0.075,
  burnHalfK: 35,
  /** Rate at which live flux dissolves charred residue in liquid solder, 1/s. */
  burnClean: 1.5,
  /** Charring rate of the residue on a pad with no solder, relative to a joint with solder. */
  burnBare: 0.6,
  /** Part of its flux that solder still has when it reaches the joint through the tip. */
  tipFlux: 0.25,

  // ---- wetting
  /** Wetting rate with full flux on a surface wetSpanK above the liquidus, 1/s. */
  wetRate: 3.4,
  wetSpanK: 30,
  /** Flux below fluxMin gives no wetting. Flux above fluxFull gives the full rate. */
  fluxMin: 0.15,
  fluxFull: 0.6,
  /** Bond that spent solder from the tip makes on a hot surface. */
  blobWet: 0.2,
  /** Rate at which the surface texture settles while the solder is liquid, 1/s. */
  grainRate: 1.6,
  /** With less live flux than this the surface becomes rough. */
  grainFlux: 0.3,
  /** Time of continued heating after a movement that lets the solder settle again, s. */
  settleS: 0.8,
  /** Rate at which the solder joins pad and lead while both are above the liquidus, 1/s. */
  fuseRate: 4,
  /** With less solder than this fraction of the target, braid also breaks the bond between pad and lead. */
  fuseFill: 0.2,
  /** Roughness from wire that melts in after the iron has left, for a volume equal to the joint target. */
  lateGrain: 2.4,

  // ---- tip care
  /** Oxide growth of a dry tip at 350 °C, 1/s. It doubles for each oxideHalfK. */
  oxideRate: 0.022,
  oxideHalfK: 50,
  /** Extra factor for each 50 K above 400 °C. */
  oxideHot: 1.5,
  /** Part of the oxide growth that a full tin film stops. */
  tinProtect: 0.8,
  /** Oxide growth and loss of tin in the stand, relative to use. */
  oxideStand: 0.25,
  /** Life of the tin film at 350 °C, s. */
  tinLife: 120,
  /** Oxide and tin film that remain after a wipe, as fractions. */
  wipeOxide: 0.15,
  wipeTin: 0.3,
  /** Temperature drop of the tip from a wipe, K. */
  wipeCool: 8,
  /** Oxide that remains after tinning, as a fraction: on a tip with less oxide than tinLight, and on a darker tip. */
  tinLight: 0.35,
  tinOxideLight: 0.3,
  tinOxide: 0.8,
  /** Wire that tinning uses, mm. */
  tinWire: 3,
  /** Largest drop of solder that the tip holds, mm³. */
  blobMax: 4,
  /** Part of the solder on the tip that moves to a joint in one contact, and the rate, mm³/s. */
  blobShare: 0.3,
  blobRate: 1.5,

  // ---- damage
  /** Damage rate of the pad bond at 390 °C, 1/s. It halves for each damageHalfK below. */
  damageRate: 0.2,
  damageRefC: 390,
  damageHalfK: 28,
  /** No damage below this pad temperature, °C. */
  damageMinC: 240,
  /** A pad that arrived soldered already had heat: a fixed damage step for each new heating, and a factor on the damage rate. */
  reheatStep: 0.08,
  reheatRate: 1.6,
  /** A new heating of such a pad starts after it cooled this far below the liquidus, K. */
  reheatCool: 20,
  /** Damage of a pad at which the 'pad-hot' event is sent. */
  padHot: 0.5,
  /** Heat dose of a part per second at its heat limit is 1. It doubles for each partHalfK above the limit. */
  partHalfK: 45,
  /** Part of the dose at the other leads that adds to the dose at the hottest lead. */
  partShare: 0.1,
  /** Time constant with which a part recovers from heat at a lead that is cool, s. */
  partRecoverS: 8,
  /** Fractions of the heat limit at which the 'part-hot' event is sent, and below which it can be sent again. */
  partHot: 0.6,
  partCool: 0.4,

  // ---- bridges
  /** Pads further apart than this never bridge, mm. */
  bridgeMaxGap: 1.6,
  /** Sideways bulge of a joint at twice its target volume, mm. */
  bulgeTht: 0.43,
  bulgeSmd: 0.33,
  /** Change of the bulge between half flux and full or no flux, as a fraction. */
  bulgeFluxTht: 0.05,
  bulgeFluxSmd: 0.16,
  /** Part of the excess solder that forms the bridge. */
  bridgeShare: 0.3,
  /** Smallest volume of a new bridge, as a fraction of the target of the molten joint. */
  bridgeMin: 0.05,
  /** A bridge melts at the end whose pad is this far above the liquidus, K. */
  bridgeMeltK: 5,
  /** Live flux and time that let surface tension pull a small bridge apart. */
  unbridgeFlux: 0.5,
  unbridgeS: 0.6,
  /** Largest fill of the two joints, as a fraction of the target, after surface tension takes the bridge back. */
  unbridgeFill: 1.15,

  // ---- bridges between fine-pitch pads (surface-mount pads whose centres are at most finePitch apart)
  finePitch: 1.3,
  /**
   * Fill of a molten joint, as a fraction of the target, above which it bridges to a neighbour that has solder,
   * is hot or touches the tip. dry: no live flux from the pen. fluxed: with it. The flux in the wire is used up
   * at the joint and does not protect the gap between the pads.
   */
  fineDry: 1.3,
  fineFluxed: 2,
  /** The dry limit when the tip touches both pads. */
  fineDryTouch: 0.9,
  /** A cold neighbour with no solder is harder to wet, so both limits are higher by this factor. */
  fineBare: 1.5,
  /** Pen flux below penMin gives no protection, and above penFull the full protection. */
  penMin: 0.1,
  penFull: 0.3,
  /** Contact time after which a clean tip and live flux clear a small bridge, s. */
  fineClearS: 1,
  /** A bridge is small when the two joints and the bridge together hold no more than this fraction of their targets. */
  fineSmall: 1.6,
  /** Part of the target that a pad with no solder adds to that limit. */
  fineBareShare: 0.5,
  /** Largest fill of the two joints after that. The tip carries the rest away. */
  fineLeave: 1.2,
  /** The tip counts as clean and tinned with less oxide, more tin and less loose solder (mm³) than this. */
  cleanOxide: 0.5,
  cleanTin: 0.3,
  cleanBlob: 1,

  // ---- braid
  /** Rate at which braid draws solder: a fixed part, mm³/s, and a part per joint target, 1/s. */
  wickBase: 0.25,
  wickPerTarget: 0.9,
  /** Braid takes the solder above this fraction of the target first, then the bridge, then the rest. */
  wickExcess: 1.1,
  /** The rate falls from full at wickSlowFrom times the target to wickSlow of the full rate at the target. */
  wickSlowFrom: 1.8,
  wickSlow: 0.2,
  /** Braid stops at this fraction of the target, and takes the rest only after the iron stays wickHoldS longer. */
  wickKeep: 0.5,
  wickHoldS: 2,
  /** A joint with no bridge and at most this fraction of the target at the start of a contact is emptied with no wait. */
  wickEmpty: 1.4,
  /** Rate of that work with no live flux, as a part of the rate with fresh flux. */
  wickDry: 0.3,
  /** Thin film that braid leaves, as a fraction of the target. */
  wickRest: 0.05,

  // ---- trace
  /** Samples per second and longest record, s. */
  traceHz: 20,
  traceS: 40,
  /** A joint is hot, and is recorded, above this temperature, °C. */
  hotC: 40,
} as const;
