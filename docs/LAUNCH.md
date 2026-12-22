# Launch plan: as soon as Steam allows

Decided in December 2026: launch on Steam **as soon as possible**, at **$9.99 with 20% off ($7.99) for the first two
weeks**, and turn the browser version into the free demo on launch day ([PRICING.md](PRICING.md)). That means **no
Next Fest**: Valve cancelled the February 2027 one, and only unreleased games can enter the next (14–21 June 2027).

Figures marked † come from Valve's documentation as quoted by search results and news reports; Valve's own pages
couldn't be opened from the build machine, so check them in Steamworks, where your account shows the real numbers.

## What sets the earliest date

Three of Valve's clocks run at once, and the release can't come before the last of them:

| Clock | Rule | Starts when |
| --- | --- | --- |
| The app fee wait | 30 days† after the $100 Steam Direct fee is paid (one Valve page says 21) | you paid the fee |
| Coming Soon | The store page has to be public for at least 2 weeks† before release | Valve approves the store page; it asks for at least 7 business days† to review it |
| Build review | Valve checks that the game installs and runs from Steam before you can press Release | you submit the build for review |

Starting this week, the store page can be public around early to mid January (Valve's holiday weeks may slow the
review), which puts the **earliest release in late January 2027**. Aim for a Tuesday to Thursday then, or in early
February, and **no later than 16 February**: the first 30 days after release carry no discounts beyond the launch
one, so launching by then lets the game join the **Spring Sale, 18–25 March 2027†** ([PRICING.md](PRICING.md)).

## The steps, in order

**You** means the Steamworks account holder: only you can sign in to Steamworks and Steam. **Me** means the repository
work, which takes minutes once you send what it needs.

| # | Step | Who | When |
| --- | --- | --- | --- |
| 1 | Finish the Steamworks account: identity, tax and bank details, the $100 app fee. Note the date the fee was paid and the **App ID** you get. | You | Now |
| 2 | Send the App ID (and later the two depot IDs from SteamPipe › Depots). It goes into `electron/steamAppId.cjs` and `steam/app_build.vdf`. | You, then me | As soon as you have it |
| 3 | Build the store page: name, descriptions, tags, features, accessibility, system requirements and the Content Survey with the AI disclosure, all ready to paste in [STORE_PAGE.md](STORE_PAGE.md). Upload the capsules, library art, screenshots and trailer (`tools/media` makes them; ask me for fresh copies). Set the price to $9.99 and accept Valve's suggested regional prices, setting MENA-USD and LATAM-USD by hand (PRICING.md says why). Leave the date as "Coming soon". | You | This week |
| 4 | Submit the store page for review. | You | As soon as step 3 is done |
| 5 | Set up the rest in Steamworks, while the page is in review: the 28 achievements, Steam Cloud (2 files, 4 MB: the save and the Time Trial ghosts), Rich Presence, launch options and depots (the README's "In Steamworks" lists each one), and the gamepad template under Steam Input. | You | While step 4 runs |
| 6 | Build the game with the App ID: the **Desktop builds** workflow (edition: full), plus the Steamworks SDK library beside each executable (README, "Setting it up"). Upload with `steamcmd` and `steam/app_build.vdf`, then set the build live on the default branch. | Me (build), you (upload) | After step 2 |
| 7 | Install the game from your Steam library on the laptop and play it through Steam: an achievement unlocks, the overlay opens (Shift+Tab), a leaderboard time posts, the save and a Time Trial ghost come back from Steam Cloud on a second computer or after a reinstall. Send me the log if anything fails. | You | After step 6 |
| 8 | When the store page goes public: I set the store link in `src/edition.ts`, rebuild `site/` and the browser version gets a **Wishlist on Steam** button, which also tells web players the site becomes a demo at launch and how to export their save. Share the store page link wherever you can; wishlists made now are emailed on launch day. | Me, then you | The day the page is public |
| 9 | Pick the release date (at least 14 days after the page went public) and set the 20% launch discount for 14 days. Once the date is less than 14 days away it can't be changed without asking Valve†. | You | Once the page is public |
| 10 | Submit the build for review (Steamworks › your app › release checklist). | You | As soon as the build in step 7 works; leave a week |
| 11 | **Launch day:** press Release. I switch the website to the free demo (`npm run build:site:demo`, commit, merge), so a merge later can't put the full game back. | You, then me | The release date |

## Not on the launch path

- **A Steam demo app.** The browser demo covers the free tier. A separate Steam demo needs its own App ID, store
  entry and review, so it can come after launch if it's wanted (`npm run dist:demo:win` / `dist:demo:linux`, or the
  workflow's demo edition, already build it).
- **The Steam Deck review.** Valve tests Deck compatibility on its own schedule; launching doesn't wait for it. Don't
  call the game Verified before Valve does.
- **A mid-range graphics card test.** The minimum is measured (Intel Iris Xe on a Core i5-1135G7). The recommended
  card (GTX 1660 or RTX 3050) is an estimate from benchmark scores; a run on one of them would confirm it, but the
  store page can go up as it is.
