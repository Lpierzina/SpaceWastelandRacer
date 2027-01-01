# Google Play plan: Steam first, then a free download with one unlock

**SpaceWasters goes on sale on Steam at $9.99 first. On or after that day it comes to Google Play as a free download, with the whole game behind one $4.99 purchase ($3.99 for the first two weeks).** The free part is the same as the browser demo: campaign circuits 1 and 2, Quick Race on their two tracks, and online races on every track.

> **Decided (December 2026).** The developer took this plan. The Android test app is built (1.45.0) and the unlock is in it (1.48.0), with a pretend shop until the developer account exists. The account, the store page, a real test purchase and testing on more phones are still to do.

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

## The unlock

The app from Google Play starts as the free version, and *Unlock the full game* (on the title screen, on every locked track and circuit, and after claiming circuit 2) sells the rest once. It opens at once and the save stays as it is.

**In the Play Console**, once a build with the shop in it is uploaded to any track, even the internal one ([Google](https://developer.android.com/google/play/billing/getting-ready) wants the build first):

1. Create a **one-time product** with the ID **`full_game`**. The app asks for exactly that name.
2. Price it at $4.99 and let Google fill in the other countries. For the first two weeks, either set $3.99 or add a discount offer: the app shows and uses the lowest price on offer, in the player's own money.
3. Add your own Google account as a **license tester**. License testers buy without being charged ([Google](https://developer.android.com/google/play/billing/test)).
4. Try it on a phone with the version from the store: buy, close the app and open it again, turn on flight mode and open it again, install it on a second phone, refund it in the console.

**How it behaves**

- **Offline.** The phone remembers the purchase, so the full game works without a connection.
- **A new phone.** The app asks Google each time it comes to the front, so the purchase turns up by itself; *Restore purchase* asks again and says what it found.
- **Slow payments** (cash at a counter, a parent's approval) show as *Payment under way* and unlock when Google says the money is there.
- **Refunds** lock the full game again the next time Google answers. No answer changes nothing.
- **Google's three-day rule.** Google refunds a purchase that the app doesn't confirm within three days ([Google](https://developer.android.com/google/play/billing/lifecycle/one-time)). The app confirms it as soon as it sees it, and tries again whenever it opens.
- **What it asks of the phone.** Google's billing library adds two permissions, both granted without asking the player: buying inside the app, and seeing whether there is a connection. Voice chat (1.51.0) needs the **microphone**: the phone asks the player the first time they join a voice chat, never before, and the game works without it. The game sends Google nothing about the player; the data safety form still has to say that purchases go through Google Play.
- **Not checked on a server.** Someone who changes the app or breaks into their phone's system could unlock it without paying. For a $4.99 game a server of its own to stop that isn't worth it.

**The test app has a pretend shop.** *SpaceWasters Test* never talks to Google and never takes money: it asks how the purchase should go (buy, pay later, refused, no connection). To lock it again, hold a finger on its icon and pick **Refund**. The pretend shop is only in the test app; every build checks that the store version doesn't contain it.

## The steps, in order

| Step | Who | State |
| --- | --- | --- |
| Android test app, built and flown on an emulator by GitHub | Claude | Done (1.45.0), see [the README](../README.md#android-app). The emulator has no graphics card, so it says nothing about speed on a real phone |
| Try it on real phones: speed, heat, battery, tilt steering | Developer and testers | To do; it decides whether the rest is worth doing |
| Developer account (above) | Developer | To do; $25 |
| The $4.99 unlock through Google's billing, with the free part limited to the demo's | Claude | Built (1.48.0), see [The unlock](#the-unlock). Google's own shop is untested until the account exists: so far it has only run against a stand-in for Google's library |
| The product `full_game` in the Play Console, and a test purchase | Both | After the first signed build is uploaded |
| Online races working again: the free part includes them | Both | To do before the release |
| A signed release build. Its key stays out of the repository | Both | To do |
| What voice chat adds to the forms (below) | Both | To do with the store page |
| Store page: text, phone screenshots, a wide banner, age rating, privacy policy, data safety form | Both | To do; much of it comes from [STORE_PAGE.md](STORE_PAGE.md) |
| Closed test: 12 people for 14 days | Developer | After the account and the signed build |
| Public release | Developer | On or after Steam launch day, when the browser version becomes the demo |

**What voice chat (1.51.0) adds to the forms.** It is only in private rooms, between people who were given a code, and the sound goes straight from phone to phone: no server of ours hears or keeps it.

- **Privacy policy**: say that the game uses the microphone for voice chat only, when the player joins one, that nothing is recorded, and that the players in a chat can see each other's internet address.
- **Data safety form**: it lists *voice or sound recordings* as a kind of data. Google lets data that is only handled in passing, and not kept, count as not collected ([Google](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)); check how the form words it on the day.
- **Age rating**: answer yes when the questionnaire asks whether players can talk to each other. That can add a note to the rating.
- **User-generated content**: Google asks apps where people can reach each other one to one to let a player block someone ([Google](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en)). The page doesn't name voice chat. Here a player can silence anyone in the room, and nobody gets in without the code. If Google asks for more, it would be a *report* button.

The app's permanent name on Google Play is `com.spacewasters.wreckracing`. It can't be changed after the first upload. New apps must be built for Android 16 (API 36)†, and this one is ([Google](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)).

iPhone is not part of this plan. It would need Apple's own developer program at $99 a year† and a separate app.
