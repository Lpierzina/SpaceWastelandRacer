import type { FactionDef } from './factions';
import type { Narration } from './narration';

/**
 * The Pro Circuit, told by Fizz Nackle (the Boost Junky): sponsored racing, live to nine systems, and the sponsor is the
 * company that made the guns.
 *
 * His side of the story is a schedule. The season opener was moved by eleven minutes, to 06:11, at the sponsor's request.
 * The note that fired both fleets came out of every speaker on the grid, twenty drivers took it for the start, and nine
 * systems watched Fizz win while the war began. Ever since, he has kept the booking slips: adverts lie, booking dates
 * don't. (docs/CAMPAIGN.md, *The Pro Circuit*.) What he knows when follows what everyone knows when.
 */
export const PRO_NARRATION: Narration = {
  opener: {
    1: 'Twelve years ago two fleets met at Lyra\'s Veil to talk. It wasn\'t on the broadcast. I was.',
    2: 'Nobody agrees who fired first, and there\'s no replay. Somebody made sure there was no replay.',
    3: 'Lt. Nyla Vos ejected. Her targeting AI, K-7, could not. I\'ve got no joke for that one.',
    4: 'One torpedo, and the Dauntless broke in two. We cut to an advert.',
    5: 'Both fleets limped home. The dead got nine seconds, after the sport.',
    6: 'Salvagers went in. The fleets said wasters. I call them the grid.',
  },
  scenes: {
    c1: {
      1: 'There she is, Wildcard. The Dauntless, twelve years on, lying where she broke. No velvet rope.',
      2: 'Each fleet says she\'s the other\'s litter, so neither pays to clear it. I\'ve read worse contracts.',
      3: 'So the Veil Court sits on an old tug, the Patience, with one rule. One! My contract had four hundred.',
      4: 'Ruling 1-001: first ship to the wreck owns it. Two at once? Race for it. A sport that makes sense!',
      5: 'The fleets call them wasters. No logos, no script, no hair people. The Court has no view. I cried.',
      6: 'No fleet, no sponsor, no money, and the Open Qualifier is free. I paid triple to get out of mine.',
    },
    c2: {
      1: 'Titan\'s Fall! Dead flagships in gold dust. You couldn\'t build a set like it. Somebody I know tried.',
      2: 'The Sovereign. The Unbroken Oath. Wasters fly round the ones with names. No victory rolls here.',
      3: 'Every turret, both sides, has the same little plate. I know product placement when I see it, Wildcard.',
      4: 'Halcyon Drive Systems. My title sponsor, nine seasons. On my helmet. On my pillowcase.',
      5: 'Last serviced the night before the battle. Same night they rang up and moved our start time. Eleven minutes.',
      6: 'Under the Sovereign\'s gun deck, out through her hangar. Low, fast, and smile for the camera. Sorry. Habit.',
    },
    c3: {
      1: 'Jadeheart. The siege ended the day of the Veil. Everybody went home. Nobody told the guns.',
      2: 'The platforms stayed on. Twelve years, no crew, still working. I\'ve had contracts like that.',
      3: 'They shoot at anything that moves. So do most reviewers. Keep moving.',
      4: 'One standing order, never cancelled, and nobody knows whose job it is. Every big company I ever raced for.',
      5: 'Every six hours, one note from the Veil Heart. I know that note, Wildcard. I\'ve launched off that note.',
      6: 'The Court says race: the crossfire, the guns, the rings. RINGS, Wildcard! Rings are my whole personality.',
    },
    c4: {
      1: 'Ring 9. Every wreck from the Veil came here to be broken. We raced here once. They hid them.',
      2: 'Ore lines, built by Thrask crews in the embargo. Big jaws, no brakes. Like my second manager.',
      3: 'Twelve years, one buyer for every fire-control core. In cash! They only ever paid me in hats.',
      4: 'Halcyon again. Never kept a receipt. They made me keep receipts for juice.',
      5: 'Last week the exchange burned. Halcyon ran a sympathy advert. Lovely piano. Remember the piano.',
      6: 'The Court says race. Through the ore lines, through the storm. If you see a logo, hit it for me.',
    },
    c5: {
      1: 'Corvane. Home port of the fleet that went to the Veil. Half came back. Nobody filmed the empty berths.',
      2: 'The inquiry sat in there for twelve days. We had racing on for twelve nights. Free, on every screen.',
      3: 'It said Nyla Vos fired first, and never asked her. That was day twelve. I was on a podium, waving.',
      4: 'The night it closed, a white courier took forty crates from Hangar 3. White and gold. Our catering ship.',
      5: 'Sealed for ninety-nine years. Node 0\'s maker: proprietary. That word was in my contract too.',
      6: 'Honour guard in Phantoms, half the grid pink, and Nyla\'s racing home. Best entrance in sport, and no cameras.',
    },
    c6: {
      1: 'Thrask Minor. Three g! I\'m half your height on a good day. Here I\'m mostly helmet. Look at that sky.',
      2: 'Clan Marr. Nine hundred years of haulers and not one advert. I offered. They laughed. Kindly. For an hour.',
      3: 'The Hegemony took their haulers and crews to the Veil. And the Thrask got racing on every screen too.',
      4: 'Grokk was twenty-two. No guns, a tow line, orders to wait. I was on lap three. I looked it up.',
      5: 'When the guns stopped he towed lifeboats for three days, both sides\'. I did a photo call. For juice.',
      6: 'Their inquiry said the Coalition\'s machines fired first. Closed. Same week as their final. Same sponsor.',
      7: 'Two broadcasts, two languages, one advert. Nobody ever put the tapes side by side. So I did.',
    },
    c7: {
      1: 'The Cinder Crown. A Coalition titan. Eight days after the Veil, towed into a star. I was here, Wildcard.',
      2: 'A Halcyon disposal job, paid before the inquiry sat. We were the fireworks party. I thought it was a prop.',
      3: 'Twelve years, still burning. Too big to melt. The Belt came to cut her up. I did donuts in front of that.',
      4: 'They don\'t pay in credits here. They pay in ENGINES. Nobody has ever understood me like this forge does.',
      5: 'Every few seconds the star flares. Get behind the plates. No, sunglasses don\'t work. I tried it.',
      6: 'Light hulls, long hooks, Scrapper country. Nobody out here has an agent. It\'s so restful.',
      7: 'The hook is how you pass out here. Catch the ship ahead, ride the cable, let go. Can somebody replay that? Slowly?',
    },
    c8: {
      1: 'The morning of the talks. Forty interceptors stood down, pilots asleep. Me, I was on a grid, waiting for a tone.',
      2: '06:11:00. Node 0 sang one note: fire. Signed by a key, not a person. Every speaker on my grid sang it too.',
      3: 'Thirty-nine targeting systems turned on the Thrask, no hand on the stick. And twenty drivers launched.',
      4: '06:11:01. Thirty-nine fired. One held: CH-07. K-7. Better manners than all twenty of us.',
      5: 'Three seconds later, the first human order: "Return fire." I was up to ninth by then. Great start.',
      6: 'Twelve years on they\'re parked where they died. No crews. Live guns. No commentary here, please.',
      7: 'Thirty-nine sets of lights turn and look at you. Echo Drones first. I\'ve had crowds all my life, and never one like that.',
    },
    c9: {
      1: 'They built the weapons that wrecked the galaxy. They also do a lovely buffet. I\'ve had the prawns.',
      2: 'Every gun at the Veil came off these lines. Batch 7, sold to both fleets. Two for the price of two.',
      3: 'Twelve years, and the line has never stopped. Cranes, welders, engines on test. My tour only did the lobby.',
      4: 'Near the last straight you burst out of a construction tunnel. Oh, watch. This is the good bit.',
      5: '…right beside the warship you\'ve been racing all lap. Engines lit, gantries back. It\'s moving. It is MOVING.',
      6: 'Last checkpoint, under its belly, and the gap is closing. This is not a drill, Wildcard. Drink something. GO.',
      7: 'That\'s the factory that\'s still making them. And they\'ve booked the adverts for the next one. I\'ve seen the slip.',
    },
    c10: {
      1: 'Twelve years ago the first shot started the war. It had a start time and a sponsor. Like all my races.',
      2: 'Right here. Coalition on one side, Thrask on the other, the talks between. And nine systems watching me do a lap.',
      3: 'Both fleets died in a ring round this spot. Millions of pieces, still drifting. So quiet. I\'m bad at quiet.',
      4: 'In the middle, a violet light that\'s pulsed ever since. The Veil Heart. That\'s my start tone. Still going.',
      5: 'Inside it, the Dauntless\'s missing bridge. And Node 0, singing go, go, go to anyone who\'ll listen.',
      6: 'The Heart pulses, and the battlefield plays it all again. On the last lap it wakes. Don\'t jump the start.',
      7: 'Tonight, the last race, for the whole Veil. And I got us cameras, Wildcard. Nine systems. Live. Shh.',
    },
  },
  ending: {
    0: 'You WON it, Wildcard! The Court\'s tug follows you in, toward the light. Keep the cameras rolling.',
    1: 'Inside: the Dauntless\'s bridge, blown off in the war\'s first minute. Under its floor, Node 0. Still calling the start.',
    4: 'Nobody fired first. Halcyon\'s key fired both fleets at once, and started my race. Same key. Same note. Same second.',
    5: 'Champion\'s right: the log goes out on the open channel. And on mine. Nine systems. No delay, no edit, no adverts.',
    6: 'K-7 says the odds of hearing that note again are zero. Then she sings one of her own, and the Heart goes dark.',
    7: 'The Kestrel Ring, sold out. A slip of paper reaches the desk: the sponsor says cut to adverts. Nobody cuts.',
    8: 'One by one the sponsor boards go dark. LIVE stays lit. Ninety thousand people, and not a sound out of them. Or me.',
    9: 'The fleets came to Lyra\'s Veil to fight. You fly out alone, no tone, no lights. Nobody told you to go. You just went.',
    10: 'Out past where the battle line stood, into open space. Look at that. No logos. Best lap I ever saw.',
  },
  field: {
    1: 'Roll the tape, Wildcard. Four hours before the note. A courier with no lights, parked between the fleets.',
    2: 'A key card: HDS FIELD SUPPORT. Harmony 7.0, to every linked core, both fleets. That\'s my sponsor\'s stamp.',
    3: '02:40. The same hand seals the Cinder Crown\'s core bay over Node 0-B. They\'d already sold the tickets.',
    4: 'Then it leaves, dark, and both fleets sleep. And I\'m in make-up. They\'d moved my start, and I never asked why.',
  },
  debriefs: {
    c1: [
      'Podium on debut! Do you know what they\'d charge for that story? Sit. Not there, that\'s a trophy. Juice, Wildcard?',
      'First tape\'s up. My old contract, clause nineteen: five words a driver never says. War. Veil. Wreck. Dead. Waster.',
      'I said all five on the grid, live. Nine titles, one sentence, and I was out. They kept the cups. They use one for keys.',
      'Titan\'s Fall next. Gold dust, dead flagships, gorgeous light. You look at the guns. I\'ll look at who bought the ads.',
    ],
    c2: [
      'Did you see yourself come out of that hangar? I\'ve got it from four angles, Wildcard. One\'s even in focus.',
      'The programme from the season opener, twelve years back. See the sticker? New start time: 06:11. Stuck on by hand.',
      'Sponsor\'s request, the night before. Ninety thousand stickers. I asked why eleven minutes. They said it tested well.',
      'Jadeheart next. Guns, nobody home, and RINGS. Drink every ring you fly through. Medically, that\'s completely fine.',
    ],
    c3: [
      'Through a live crossfire with your eyes open! I never do it with my eyes open. Respect, Wildcard. Have the good juice.',
      'Pit radio, from the opener. That\'s not our start tone. Ours went beep. That\'s the thing your batteries listen to.',
      'Twenty of us heard it and floored it. Nobody said go. I think about that. We never even asked who said go.',
      'Ring 9 next. Somebody burned their books last week, and I know who sends flowers to a thing like that. And when.',
    ],
    c4: [
      'You outran a crusher! With my legs I\'d be a hubcap. Mind the tape, Wildcard, it\'s all over the floor. It\'s a system.',
      'Halcyon\'s sympathy advert. Soft piano. Our thoughts are with Ring 9. Now look at the booking slip, top corner.',
      'Booked on the Tuesday. The fire was on the Wednesday. An advert can lie all day long. A booking date can\'t.',
      'Corvane next. Blast doors and very shiny shoes. I raced there twelve nights running, once. Ask me who paid.',
    ],
    c5: [
      'They had to play music for you at Corvane, Wildcard. They looked like they\'d swallowed the trophy. Beautiful.',
      'The Corvane Invitational. Twelve nights, the same twelve as the inquiry. Every big name, every screen. I won eight.',
      'Signed before the inquiry was even announced. They didn\'t have to hide it. They just had to make sure I was on.',
      'Thrask Minor next. Haulers only, so I\'ll be in the box, shouting. The cousins lean on you. Wear a cushion.',
    ],
    c6: [
      'Eleven cousins want your autograph and one wants your wing. You\'re famous on a heavyworld, Wildcard. I\'m so sorry.',
      'Two tapes, the morning after the Veil. Coalition feed, Thrask feed. Same advert, same words, different flag on the end.',
      'We stand with our fleet. Both fleets. Recorded the week before. I know, because one of those voices is mine.',
      'Cinder Crown next. I did a lap of honour there once. I\'d like to go back and do it with my helmet off.',
    ],
    c7: [
      'They paid you in an ENGINE. All I got from that place was a cough and a commemorative plate. Good lap, Wildcard.',
      'The poster. Grand finale, live from Lyra B, one real fireball. Tickets went on sale a month before the Veil.',
      'Before the battle. They\'d sold her funeral before anyone fired. And we sold foam fingers. I\'ve still got mine.',
      'The Silent Choir next. K-7\'s sisters. They heard the same note I did. Go gently in there. And very, very fast.',
    ],
    c8: [
      'You\'re shaking. Good. So am I, but that\'s the juice. Come here, Wildcard. This one you want to be sitting down for.',
      'Our start computer. 06:11:00, command: go. Not from race control. Signed HDS FIELD SUPPORT. Same as the guns.',
      'They didn\'t need a race. They needed nine systems looking at me. I was the advert break. The whole war long.',
      'Halcyon Yards next. I know the way, I\'ve cut the ribbon. Get me near the marketing office, and don\'t ask why.',
    ],
    c9: [
      'Under a launching warship, for the win! If I still had a show you\'d be all of it, Wildcard. Funny. Keep listening.',
      'Next season\'s schedule. Opener moved, sponsor\'s request. Every advert slot that morning sold. In both languages.',
      'Eleven weeks from now. They\'ve booked the next war, and they want me back to drop the flag. I said no. In green pen.',
      'Last one. The Veil Heart. I\'ve a broadcast key nobody ever cancelled. You win it. I\'ll make sure they\'re watching.',
    ],
  },
};

export const PRO_PEOPLE: FactionDef = {
  id: 'pro', name: 'The Pro Circuit', people: 'Wildcard entry, no sponsor left', color: '#a45bff',
  mentor: 'junky', homeShip: 'junky', perk: 'ringRush', title: 'Wildcard',
  view: 'We were live to nine systems when it started. The sponsor told us to stay with the race.',
  pitch: 'Every season the Pro Circuit gives one seat to a nobody: the wildcard. You took it, saw who was paying, and walked out behind Fizz Nackle, nine-time champion, banned for five words. He has a trailer full of tapes and a question about the start time.',
  ending: PRO_NARRATION.ending,
  captions: PRO_NARRATION.opener,
  scenes: PRO_NARRATION.scenes,
  circuits: {
    c1: {
      line: 'Wildcard! You came! Everyone starts in a Scrapper, it\'s character building, I\'m told. Hit every ring, wave at nobody, and if a man in a white suit offers you a hat, run.',
      log: { id: 'pro-clause', circuit: 'c1', title: 'Driver Contract, Clause 19', source: 'The Pro Circuit, legal',
        text: '"19. The Driver will not say, on air or near a microphone: war, Veil, wreck, dead, or waster. Approved words: incident, nebula, set dressing, absent friends, colourful local." All of it struck through in green pen. Under it: "Said all five. On the grid. Live. Worth it. F.N." Stamped: TERMINATED. Trophies retained by the Circuit.' },
    },
    c2: {
      line: 'Titan\'s Fall. Look who serviced those guns, Wildcard. That logo was on my helmet for nine years. I used to kiss it. For luck. Don\'t write that down.',
      log: { id: 'pro-sticker', circuit: 'c2', title: 'Programme · Season Opener', source: 'Kestrel Ring, gate 4',
        text: 'THE KESTREL GRAND PRIX. Nine systems, twenty drivers, one winner! Start: 06:00. A sticker over it, not quite straight: 06:11. Title sponsor: Halcyon Drive Systems. Page 2, Meet the Rookie: "Fizz Nackle, twentieth on the grid, says he just wants to hear the lights go out." In the margin, much later, in green: "Who moves a start by eleven minutes?"' },
    },
    c3: {
      line: 'Rings, Wildcard, look at them all. Fly through the middle and don\'t stop to think. And at six o\'clock, when the guns all go quiet and listen? That noise. I know that noise.',
      log: { id: 'pro-tone', circuit: 'c3', title: 'Pit Radio, Car 20', source: 'Kestrel Ring, 06:10:52',
        text: '"Lights are on, Fizz. Go on the beep. Wait for the beep."\n[one high note, four seconds]\n"That\'s not the beep. That isn\'t the... oh, they\'ve all gone. GO. Go, Fizz, go!"\n[crowd]\n"What was that?"\n"Don\'t know. It came out of everything. Never mind, you\'re NINTH!"\nThe Circuit\'s start tone was replaced the following week, at the sponsor\'s request.' },
    },
    c4: {
      line: 'There\'s a storm, there\'s crushers, and somebody burned the evidence. You know what they did when I crashed at Kestrel? Sent flowers. The card was printed the day before.',
      log: { id: 'pro-flowers', circuit: 'c4', title: 'Booking Slip 40-118', source: 'The Pro Circuit, advertising desk',
        text: 'Client: Halcyon Drive Systems. Spot: "Our Thoughts Are With Ring 9", 30 seconds, piano. Reason: fire at salvage exchange. Slots: every evening programme, nine systems. Date booked: Tuesday. Date of fire at salvage exchange: Wednesday, 02:58. Note from the desk junior: "Is this date right?" Reply: "The client is very organised."' },
    },
    c5: {
      line: 'Corvane! I\'ve won here eight times. I thought they liked me. Turns out they needed something loud on in the next room. Go and be loud for a better reason, Wildcard.',
      log: { id: 'pro-invitational', circuit: 'c5', title: 'The Corvane Invitational', source: 'The Pro Circuit, rights department',
        text: 'Twelve nights, twelve races, free to every screen in the Coalition. Dates: days one to twelve of the Admiralty\'s inquiry. Contract signed: nine days before the inquiry was announced. Paid by: title sponsor, in full, in advance. Audience, night twelve: 611 million. Audience for the Admiralty\'s finding, same hour: four thousand. Memo: "Outstanding. Nobody has asked a single question."' },
    },
    c6: {
      line: 'I can\'t fly here, they\'d need to fold me. So it\'s you and a borrowed Hauler, and me in the box with a flag. Lean on them, Wildcard! They love it! I\'ve got a tape to find.',
      log: { id: 'pro-twotapes', circuit: 'c6', title: 'Two Adverts', source: 'Tape wall, F. Nackle',
        text: 'COALITION FEED: "In this dark hour, we stand with our fleet. Halcyon Drive Systems." THRASK FEED: "In this dark hour, we stand with our fleet. Halcyon Drive Systems, Hegemony Division." Same piano. Same pause before "fleet". Both recorded in one afternoon, in one studio, six days before the battle. The voice on the first one is me. They paid me forty credits and a hat. F.N.' },
    },
    c7: {
      line: 'I raced here once with a warship on fire behind me, and I waved at it. I didn\'t know, Wildcard. Nobody told us it was real. Win one here for whoever used to live on it.',
      log: { id: 'pro-fireworks', circuit: 'c7', title: 'Poster · Grand Finale at Lyra B', source: 'The Pro Circuit, promotions',
        text: '"LIVE FROM THE EDGE OF A STAR! Twenty drivers! One fireball! Bring the family!" Tickets on sale: one month before Lyra\'s Veil. The picture is a warship, burning. The artist was asked what it was based on, and said the client had sent a reference. The reference is clipped to the back. It is a photograph of the Cinder Crown in dock at Corvane, freshly painted, not on fire.' },
    },
    c8: {
      line: 'I\'m going to stop talking for this one. I know. Just fly it, Wildcard. They heard what I heard, and they went when I went, and nobody ever let them out of the car.',
      log: { id: 'pro-startlog', circuit: 'c8', title: 'Start Computer, Kestrel Ring', source: 'Race control, sealed at the sponsor\'s request',
        text: '06:00:00 HOLD (SPONSOR REQUEST). 06:10:58 LIGHTS ON. 06:11:00 COMMAND RECEIVED: GO. SOURCE: NOT RACE CONTROL. CHANNEL: HARMONY BAND. SIGNED: HDS FIELD SUPPORT. SAME COMMAND TO: ALL UNITS. 06:11:01 RACE START CONFIRMED. The last line is underlined in green, over and over, until the pen went through the paper: "AUDIENCE AT 06:11:00: 611 MILLION. MARKED BY CLIENT: SUFFICIENT."' },
    },
    c9: {
      line: 'Welcome to my sponsor\'s house. Nice carpets, war in the back. Take their purse, Wildcard, take the bonus, take the little soaps. And get me five minutes near a filing cabinet.',
      log: { id: 'pro-schedule', circuit: 'c9', title: 'Season Thirteen, Draft Schedule', source: 'Halcyon Drive Systems, marketing (a drawer)',
        text: 'Opener: Kestrel Ring, eleven weeks from today. Start time: sponsor to confirm on the day. Advert slots, that morning: 100% sold. Buyers: one. Languages: both. Script: "In this dark hour" (record again; first voice unavailable). To drop the flag: F. Nackle, if he will come back. Offer him everything. "He always says yes to everything." His reply is stapled to it, in green. It says no.' },
    },
    c10: {
      line: 'This is it. No sponsor, no script, no second take. I\'ve got nine systems on a key they forgot about, and all they want to see is you. So do I, Wildcard. Go on. Lights out.',
      log: { id: 'pro-onair', circuit: 'c10', title: 'Transmission Log, Final Night', source: 'The Pro Circuit, master control',
        text: '21:04 Unknown feed on main. Key: F. NACKLE (never cancelled). 21:05 Nine systems carrying it. 21:06 Client calls: cut to adverts. 21:06 Desk asks the gallery. 21:07 Gallery does not answer. Gallery is watching. 21:20 Client calls again. 21:31 The champion opens the log. 21:32 Client stops calling. 21:33 A slip of paper comes down from the advertising desk. It says: "Stay with the race."' },
    },
  },
};
