import rules from './rules.json' with { type: 'json' };

export const BOSSES = Object.fromEntries(
  Object.entries(rules.bosses).map(([key, entry]) => [key, entry.name])
);

export function difficulty(key) {
  if (!Object.hasOwn(BOSSES, key)) throw Error('Unknown opponent.');
  const {stars, ranked} = rules.bosses[key];
  const [heal, revive] = rules.tiers[stars - 1];
  return { stars, ranked, heal, revive };
}

export const BOSS_ALIASES = {headless: 'headless_ape', monk: 'corrupted_monk', truemonk: 'true_monk', dragon: 'divine_dragon', hatred: 'demon_of_hatred'};
export function evaluate(r, legacy = false) {
  r = {...r, boss: BOSS_ALIASES[r.boss] || r.boss};
  if (!Object.hasOwn(BOSSES, r.boss)) throw new Error("Choose a supported boss.");
  for (const [key, max] of [
    ["heals", 999],
    ["revives", 99],
  ])
    if (!Number.isInteger(r[key]) || r[key] < 0 || r[key] > max)
      throw new Error(
        "Enter whole numbers within the allowed ranges for healing and resurrections.",
      );
  for (const k of ["charmless", "bell", "prosthetic", "art", "cleared"])
    if (typeof r[k] !== "boolean")
      throw new Error("Valid challenge conditions are required.");
  if (!r.cleared) throw new Error("Only completed boss victories can be graded.");
  const tier = difficulty(r.boss);
  if (legacy && !tier.ranked) throw Error('Invalid legacy record.');
  const {heal, revive} = legacy ? {heal:5, revive:15} : tier;
  const score = Math.max(0, 100 - r.heals * heal - r.revives * revive);
  const grade = score >= 95 ? "S" : score >= 80 ? "A" : score >= 60 ? "B" : "C";
  return {
    ...tier, heal, revive, legacy, score,
    grade,
    title: {
      S: "Without hesitation",
      A: "An unwavering victory",
      B: "A blade that endured",
      C: "A hard-earned victory",
    }[grade],
    boss: BOSSES[r.boss],
  };
}
