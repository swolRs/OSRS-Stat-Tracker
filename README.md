# OSRS Stat Tracker

A free, public dashboard that tracks Old School RuneScape accounts from the official Hiscores. It opens on the main account (**Talented**), keeps its own history, and shows daily, weekly and monthly gains.

Everything runs on GitHub. There's no server to look after.

## What it does

- **Dashboard:** today's XP, rank change and levels; a daily gains chart (7, 30 or 90 days) with Overall rank on top; top gains; top ranked skills; boss kills this week; clues and collection log.
- **Gains:** every skill, boss, clue tier and minigame for today, 7, 30 or 365 days. XP, levels, rank change, and ironman-table rank change.
- **Goals:** set skill, XP, boss kill or collection log targets (saved on your device) with progress bars and a finish date from your recent pace.
- **Milestones:** level-ups, 99s, XP marks, total level, boss kill counts, clue and collection log counts, and dated collection log items, found in your history.
- **Dry calc:** for bosses with known drop rates, your chance of having each unique by your kill count and how dry or lucky you've been, using your collection log.
- **Efficiency:** EHP, EHB, time to max and time to 200M all from Wise Old Man, saved with each update.
- **Records:** best XP day, week and month, biggest rank gain and most boss kills in a day, best day for each skill, and XP streaks. Tap a date to open that day on Gains. Also a "When you play" heatmap of XP or boss kills by weekday and 2-hour block.
- **Stats:** all skills with level, XP, rank and progress, with a virtual levels toggle (up to 126).
- **Top ranks:** best-ranked skills (top 5, 10, 15 or all) and Overall rank over time.
- **Bosses, Clues, Collection log:** counts, ranks and increases.
- **Pets:** tick the pets you have. Shows kill count at each pet's source and how likely you'd have it by now.
- **Watchlist and Saved:** tracked accounts, plus every player you've searched for (saved in your browser).
- **GE market:** the 📊 button opens a stock-market style Grand Exchange page from the OSRS Wiki's real-time prices: scrolling ticker, GE index, top movers (24h / 7d), priciest trades, volatility, most traded, flip / dip / momentum ideas, and a searchable item chart.
- **World map:** the 🗺️ button at the top opens a full-screen, zoomable map of Gielinor with floors, quick jumps to towns and in-game coordinates. Tiles come from the RuneScape Wiki maps project.
- **Animated backgrounds:** pick one on the Theme page, with any skin. *Warfront* is a burning, ruined skyline with drifting smoke, embers, searchlights and film grain. *Bunker* is a cracked, shot-up concrete wall with exposed rebar, falling ash and dying embers. Each takes its colour from your accent, pauses when the tab is hidden and stays still if animations are off or your device asks for reduced motion.
- **Wiki links:** every skill, boss, raid, clue tier and activity name opens its OSRS Wiki page.
- **Theme:** nine built-in skins, every colour editable, fonts, text size, roundness, spacing, card style, shadows. Save your own skins and share them as a code.

Any account type works: regular, ironman, hardcore, ultimate and de-ironed. The type is detected automatically from which Hiscores tables the name appears on.

## How it works

1. `accounts.json` lists the main account and watchlist.
2. A GitHub Action (`.github/workflows/update.yml`) runs every 2 hours. It reads each account from the Hiscores and saves a snapshot to `data/players/<name>.json` when anything changed (and at least once a day so rank drift is recorded).
3. The same Action publishes the site in `site/` to GitHub Pages, along with the data.

Days run midnight to midnight US Central Time.

## Common tasks

**Add or remove a watched account:** edit `accounts.json` on GitHub and commit. It's picked up on the next run.

```json
{
  "main": "Talented",
  "watchlist": ["Some Player", "A Friend"]
}
```

**Import an account's past history from Wise Old Man:** go to **Actions → Update stats and deploy → Run workflow**, type the name in "Import past history", and run it. Imported history has XP and kill counts but no ranks.

**Update the site right now:** same as above, leaving the name empty.

**Publish your pets:** tick them on the Pets page, press **Publish to site**, then paste over `pets.json` on GitHub and commit.

## Running it locally

Needs Node 20 or newer. No packages to install.

```sh
npm test                    # unit tests for the gains maths
node scripts/snapshot.mjs   # take a snapshot now
node scripts/build-site.mjs # build into _site/
cd _site && python3 -m http.server 8000
```

## Layout

| Path | What it is |
| --- | --- |
| `lib/` | Shared maths: Hiscores parsing, account type detection, gains, XP table. Used by the job and the site. |
| `scripts/` | Snapshot job, Wise Old Man import, site build. |
| `site/` | The dashboard (plain HTML, CSS and JavaScript modules). |
| `data/` | Stored history, written by the Action. |
| `test/` | Unit tests (`npm test`). |

Data comes from the official Old School RuneScape Hiscores. Live search for untracked players uses the [Wise Old Man API](https://docs.wiseoldman.net/), because the Hiscores can't be read directly from a web page. Not affiliated with Jagex.
