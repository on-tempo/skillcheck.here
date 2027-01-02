# Sekiro field guide

The 121 cards include distinct phases, locations and equipment variants. Regions give a representative encounter, not an exhaustive spawn map. Search includes names, selected Korean aliases, areas and combat tips. The illustrations are AI interpretations. They are not official game captures.

The roster was cross-checked against [Sekiro Speedrun Wiki](https://sekirospeedrun.com/wiki/boss) and [Sekiro Wikidot](https://sekirothegame.wikidot.com/enemies). Community lists differ in how they group variants. Tactics are short editorial suggestions.

Edit web/src/field.json. Sheet 0 corresponds to field.jpg (3 by 3). Sheets 1–7 use field1.jpg through field7.jpg (4 by 4). Tiles start at zero, left to right, top to bottom. Keep the sheet and tile fields together when reordering. The boss key links to existing scoring IDs. All 56 boss and mini-boss cards open the calculator. 14 ranked rematches and 42 practice fights share the same provisional difficulty table in web/rules.json. Practice is excluded from rankings.

Build with Node 22.12+ using npm --prefix web ci and npm --prefix web run build. See START.md for the API.

## V3.1 dashboard
Routes use URL fragments (#home, #guide, #challenge, #progress, #tiers, #random, #rules). Original v1 and v2 share links still open in Skill Check. Save to My progress is explicit and independent from Contribute. Guest progress uses localStorage. Signed-in profiles sync via /api/account. An offline preview does not sync to the live domain. Random challenges use the 14 ranked fights and do not change scoring. The tier board supports drag and drop, click to assign, and PNG export.
