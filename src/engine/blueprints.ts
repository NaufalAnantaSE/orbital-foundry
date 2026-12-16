import type { PlacedPart, RocketBlueprint } from "./types";

function p(
  uid: string,
  defId: string,
  x: number,
  y: number,
  stage?: number,
  rotation = 0,
  flipX = false
): PlacedPart {
  return { uid, defId, x, y, rotation, ...(flipX ? { flipX } : {}), ...(stage !== undefined ? { stage } : {}) };
}

export const PRESET_BLUEPRINTS: RocketBlueprint[] = [
  {
    id: "preset-orbital-hopper",
    name: "Orbital Hopper Mk1",
    description:
      "Clean 2-stage kerolox/methalox launcher (~4,500 m/s Δv). Effortless Low Earth Orbit & Moon flyby.",
    stagesCount: 4,
    updatedAt: 1,
    parts: [
      // Upper capsule + recovery
      p("oh-chute", "parachute", 0, 21.5, 3),
      p("oh-cap", "capsule_mk1", 0, 20, undefined),
      p("oh-hs", "heat_shield_2", 0, 18.5, undefined),
      p("oh-sep2", "sep_2", 0, 17.5, 2),
      // Stage 2 (orbital)
      p("oh-t2", "tank_2x4", 0, 15, undefined),
      p("oh-rcs-l", "rcs_block", -1.5, 16, undefined, 0, true),
      p("oh-rcs-r", "rcs_block", 1.5, 16, undefined, 0, false),
      p("oh-val", "engine_valiant", 0, 12, 1),
      p("oh-sep1", "sep_2", 0, 10.5, 1),
      // Stage 1 (booster)
      p("oh-t1a", "tank_2x4", 0, 8, undefined),
      p("oh-t1b", "tank_2x6", 0, 3, undefined),
      p("oh-hawk", "engine_hawk", 0, -1, 0)
    ]
  },
  {
    id: "preset-lunar-lander",
    name: "Selene Lunar Lander",
    description:
      "3-stage Moon landing & return stack with strap-on boosters, Valiant transfer stage, and Kolibri lander.",
    stagesCount: 6,
    updatedAt: 2,
    parts: [
      // Lander & return capsule
      p("ll-chute", "parachute", 0, 27.5, 5),
      p("ll-cap", "capsule_mk1", 0, 26, undefined),
      p("ll-hs", "heat_shield_2", 0, 24.5, undefined),
      p("ll-sep3", "sep_2", 0, 23.5, 4),
      p("ll-t3", "tank_2x2", 0, 22, undefined),
      p("ll-leg-l", "landing_leg", -1.5, 21.5, 3, 0, true),
      p("ll-leg-r", "landing_leg", 1.5, 21.5, 3, 0, false),
      p("ll-kol", "engine_kolibri", 0, 20.5, 2),
      p("ll-sep2", "sep_2", 0, 19.5, 2),
      // Transfer & LEO circularization stage
      p("ll-t2", "tank_2x6", 0, 16, undefined),
      p("ll-rcs-l", "rcs_block", -1.5, 18, undefined, 0, true),
      p("ll-rcs-r", "rcs_block", 1.5, 18, undefined, 0, false),
      p("ll-val", "engine_valiant", 0, 12, 1),
      p("ll-sep1", "sep_2", 0, 10.5, 1),
      // Core first stage
      p("ll-t1a", "tank_2x6", 0, 7, undefined),
      p("ll-t1b", "tank_2x4", 0, 2, undefined),
      p("ll-hawk-c", "engine_hawk", 0, -1, 0),
      // Left strap-on booster
      p("ll-ssep-l", "side_sep", -1.5, 6, 1, 0, true),
      p("ll-cone-l", "side_cone", -3, 10, undefined, 0, true),
      p("ll-bl-a", "tank_2x6", -3, 6, undefined),
      p("ll-bl-b", "tank_2x4", -3, 1, undefined),
      p("ll-hawk-l", "engine_hawk", -3, -2, 0),
      // Right strap-on booster
      p("ll-ssep-r", "side_sep", 1.5, 6, 1, 0, false),
      p("ll-cone-r", "side_cone", 3, 10, undefined, 0, false),
      p("ll-br-a", "tank_2x6", 3, 6, undefined),
      p("ll-br-b", "tank_2x4", 3, 1, undefined),
      p("ll-hawk-r", "engine_hawk", 3, -2, 0)
    ]
  },
  {
    id: "preset-titan-heavy",
    name: "Titan Super Heavy",
    description:
      "Massive 3-core Titan rocket showcasing Infinite Build Area (~7,200 m/s Δv). Built for Mars & Venus.",
    stagesCount: 6,
    updatedAt: 3,
    parts: [
      // Payload lander
      p("th-chute", "parachute", 0, 35.5, 5),
      p("th-cap", "capsule_mk1", 0, 34, undefined),
      p("th-hs", "heat_shield_2", 0, 32.5, undefined),
      p("th-t3", "tank_2x4", 0, 30, undefined),
      p("th-leg-l", "landing_leg", -1.5, 29, 4, 0, true),
      p("th-leg-r", "landing_leg", 1.5, 29, 4, 0, false),
      p("th-sol-l", "solar_panel", -1.5, 31, 3, 0, true),
      p("th-sol-r", "solar_panel", 1.5, 31, 3, 0, false),
      p("th-val", "engine_valiant", 0, 27, 2),
      p("th-sep2", "sep_4", 0, 25.5, 2),
      // Heavy upper core
      p("th-t2", "tank_4x4", 0, 23, undefined),
      p("th-hawk-u", "engine_hawk", 0, 20, 1),
      p("th-sep1", "sep_4", 0, 18.5, 1),
      // Super-heavy central booster
      p("th-c1", "tank_4x8", 0, 14, undefined),
      p("th-c2", "tank_4x8", 0, 6, undefined),
      p("th-titan-c", "engine_titan", 0, 0.5, 0),
      // Left Titan side core
      p("th-ssep-l", "side_sep", -2.5, 12, 1, 0, true),
      p("th-cone-l", "nose_cone_2", -5, 19, undefined),
      p("th-l1", "tank_4x8", -5, 14, undefined),
      p("th-l2", "tank_4x8", -5, 6, undefined),
      p("th-titan-l", "engine_titan", -5, 0.5, 0),
      // Right Titan side core
      p("th-ssep-r", "side_sep", 2.5, 12, 1, 0, false),
      p("th-cone-r", "nose_cone_2", 5, 19, undefined),
      p("th-r1", "tank_4x8", 5, 14, undefined),
      p("th-r2", "tank_4x8", 5, 6, undefined),
      p("th-titan-r", "engine_titan", 5, 0.5, 0)
    ]
  }
];
