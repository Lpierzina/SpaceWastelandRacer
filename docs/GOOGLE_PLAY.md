# Google Play plan: Steam first, then a free download with one unlock

**SpaceWasters goes on sale on Steam at $9.99 first. On or after that day it comes to Google Play as a free download, with the whole game behind one $4.99 purchase ($3.99 for the first two weeks).** The free part is the same as the browser demo: campaign circuits 1 and 2, Quick Race on their two tracks, and online races on every track.

> **Decided (December 2026).** The developer took this plan. The Android test app is built (1.45.0). The developer account, the store page, the purchase itself and testing on real phones are still to do.

*How to read the figures.* The rules and prices below were looked up on 31 December 2026 through web searches. The pages could not be opened from the research machine, so **every figure marked † comes from a search result and should be checked on the live page before acting on it**.

## Why the prices differ

- **Phone players expect to pay less for the same game.** Riptide GP: Renegade, one of the closest matches in the [price study](PRICING.md), sells for $9.99 on Steam† and came to Android at $2.99† ([SteamDB](https://steamdb.info/app/443860), [Android Authority](https://androidauthority.com/riptide-gp-renegade-google-play-launch-712299)). Stardew Valley launched at about $15 on Steam† and sold for about $8 on phones† ([GameSpot](https://www.gamespot.com/articles/stardew-valley-just-got-a-nice-price-cut-on-ios-an/1100-6470958/)).
- **A free download can be tried first.** It also keeps the online lobbies full, as the browser demo does.
- **A free app can't be made a paid one later**† ([Google](https://support.google.com/googleplay/android-developer/answer/6334373?hl=en)). That fits this plan, because the app stays free and the unlock is a purchase inside it.
- **What is left of each sale, before tax:** about $7.00 of $9.99 on Steam, and about $4.25 of $4.99 on Google Play if Google keeps 15%. The 15% rate for small developers comes from secondary sources that disagree on details†.
- **Steam's side.** Steam's written rule on equal prices covers Steam keys sold elsewhere†. A lawsuit claims Valve applies it more widely† ([PC Gamer](https://pcgamer.com/valve-antitrust-lawsuit-leads-to-questions-about-steams-unwritten-rules)). The phone version hands out no Steam keys.

## The developer account

The developer does this part. It needs their own identity documents and card, so nobody else should.

1. **Choose the account type first.**

   | | Personal | Organization |
   | --- | --- | --- |
   | Needs | Government ID | A registered business, its documents and a D-U-N-S number, which can take up to 30 days† |
   | 12-tester rule (step 5) | Applies | Doesn't apply, according to third-party guides† |
   | Address shown to the public | **An account that sells shows its full address on Google Play**†, so this would be a home address | The business's address |

   Sources: [required information](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en), [what is shown publicly](https://support.google.com/googleplay/android-developer/answer/13634081?hl=en).
2. **Sign up** at [play.google.com/console](https://play.google.com/console) with a Google account that will be kept for good, with two-step verification on. There is a one-time fee of **$25**† ([Google](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en)). The name must match the ID and the card. Google may keep the fee if the details turn out to be wrong†.
3. **Verify** the ID, email and phone number ([Google](https://support.google.com/googleplay/android-developer/answer/10841920?hl=en)). A new personal account must also prove it has a real Android phone (Android 10 or later†) by signing in to the Play Console app on it ([Google](https://support.google.com/googleplay/android-developer/answer/14316361?hl=en)).
4. **Set up a payments profile**, so Google can pay out sales. The public address comes from here†.
5. **Personal accounts only: run a closed test with at least 12 people for 14 days in a row**† before asking for the public release ([Google](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)). Start listing them early: each needs an Android phone and a Google account, and should really play. Asking 15 to 20 people leaves room for dropouts.

## The steps, in order

| Step | Who | State |
| --- | --- | --- |
| Android test app, built and flown on an emulator by GitHub | Claude | Done (1.45.0), see [the README](../README.md#android-app). The emulator has no graphics card, so it says nothing about speed on a real phone |
| Try it on real phones: speed, heat, battery, tilt steering | Developer and testers | To do; it decides whether the rest is worth doing |
| Developer account (above) | Developer | To do; $25 |
| The $4.99 unlock through Google's billing, with the free part limited to the demo's | Claude | To do, once the account exists |
| A signed release build. Its key stays out of the repository | Both | To do |
| Store page: text, phone screenshots, a wide banner, age rating, privacy policy, data safety form | Both | To do; much of it comes from [STORE_PAGE.md](STORE_PAGE.md) |
| Closed test: 12 people for 14 days | Developer | After the account and the signed build |
| Public release | Developer | On or after Steam launch day, when the browser version becomes the demo |

The app's permanent name on Google Play is `com.spacewasters.wreckracing`. It can't be changed after the first upload. New apps must be built for Android 16 (API 36)†, and this one is ([Google](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)).

iPhone is not part of this plan. It would need Apple's own developer program at $99 a year† and a separate app.
