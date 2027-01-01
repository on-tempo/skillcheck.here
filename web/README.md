# Skillcheck frontend

Use Node 22.12+ and run npm ci, npm test and npm run build in this directory. See ../START.md for local FastAPI setup.

React routes use the hash. The active calculator stays mounted while browsing other tabs. sessionStorage restores the input fields on reload. Shared cards use their own input. Rules live in rules.json and illustrations are mapped by src/field.json.

In guest mode, My progress stores manual saves, bests, checklist and tiers in localStorage. Export JSON before switching devices or origins. Restore replaces the local profile after validation and confirmation. Signed-in progress syncs to the database and is included in database backups. See ../DISCORD.md.
