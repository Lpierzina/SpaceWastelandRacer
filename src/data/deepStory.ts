import type { FactionDef } from './factions';
import type { Narration } from './narration';

/**
 * The deep crews of the Ashfall Belt Union, told by Oggo Blink (the Asteroid Bomber). Vex's half of the union cuts up
 * wrecks; Oggo's half breaks rock.
 *
 * His side of the story is a signature. A shotfirer signs the shot book for every charge that goes off. At 06:11:00 on
 * the morning of the Veil, three systems away, every cap on his rock face fired at once with the key still in his hand
 * and nobody's name against it. Eleven went down, nine came up, and a licensing board wrote "operator error". The line
 * "fired by" in his book has been blank ever since. (Mining caps listen on the same harmony band as the fleets' guns:
 * docs/CAMPAIGN.md, *The deep crews*.) What he knows when follows what everyone knows when.
 */
export const DEEP_NARRATION: Narration = {
  opener: {
    1: 'Twelve years back, two fleets met at Lyra\'s Veil to talk. I was down a hole, setting charges.',
    2: 'Nobody agrees who fired first. In my trade you sign for a shot. Nobody signed for this one.',
    3: 'Lt. Nyla Vos ejected. Her targeting AI, K-7, was bolted to the frame. So K-7 stayed.',
    4: 'One torpedo, and the flagship Dauntless broke clean in two.',
    5: 'Both fleets limped home. No head count. You always count heads.',
    6: 'The Belt went in after. They called us wasters. Fair enough.',
  },
  scenes: {
    c1: {
      1: 'Twelve years on, there\'s the Dauntless. I\'ve broken bigger rocks. Never one with cabins in it.',
      2: 'Each fleet says she\'s the other one\'s rubble, so neither pays to shift it. Oldest trick on any site.',
      3: 'So the Veil Court sits on an old tug, the Patience. Good name. I\'ve waited twelve years for a hearing.',
      4: 'Ruling 1-001: first ship to the wreck owns it. Two at once? Race. Shortest rule book I ever signed.',
      5: 'The fleets call us wasters. A licensing board called me worse. The Court has no view on the matter.',
      6: 'No fleet, no sponsor, no licence asked for. The Open Qualifier is free. Even I can get in.',
    },
    c2: {
      1: 'Titan\'s Fall. Twelve years of gold dust on the big ones. Pretty stuff, dust, till you breathe it.',
      2: 'The Sovereign. The Unbroken Oath. Wasters fly round the ones with names. I\'d set no charge here.',
      3: 'Same plate on every turret, both sides. I\'ve seen that stamp before. It\'s on my box of blasting caps.',
      4: 'Halcyon Drive Systems. They made the guns. They made my detonators too. Cheapest on the market.',
      5: 'Last serviced the night before the battle. My caps came that same week, with a nice new label on the box.',
      6: 'Under the Sovereign\'s gun deck and out through her hangar. Read the plates as you go by, Shotfirer.',
    },
    c3: {
      1: 'Jadeheart. The siege ended the day of the Veil. Both fleets went home and left the charges live.',
      2: 'First rule of blasting: you never walk away from a live shot. They left a whole planet of them.',
      3: 'Twelve years with no crew, and still firing on anything that moves.',
      4: 'Every battery answers to one standing order. Nobody cancelled it. Nobody even knows whose job that is.',
      5: 'Every six hours, one note from the Veil Heart. I keep an old cap in a lead tin. It twitches on that note.',
      6: 'The Court says race: through the crossfire, under the guns, along the rings. Fire in the hole, Shotfirer.',
    },
    c4: {
      1: 'Ring 9. Every wreck from the Veil was towed here to be broken. Vex cuts. I blast. Same union.',
      2: 'Thrask crews built these ore lines in the embargo. I blew the rock they\'re bolted to. Good seats.',
      3: 'Twelve years, and one buyer for every core we pulled out. He asked after my old caps as well.',
      4: 'Halcyon. Cash, no receipts. I said I had no caps left. One eye, but it lies as well as two.',
      5: 'Last week the exchange burned. That\'s no accident. A fire wanders. This one went where it was told.',
      6: 'The Court says we race. Through the ore lines, through the storm. Mind your head on my handiwork.',
    },
    c5: {
      1: 'Corvane. Home port of the fleet that went to the Veil. Half came back. I\'d have counted them out loud.',
      2: 'The inquiry sat in there twelve days. I wrote to it. My caps went at 06:11:00 too. The same second.',
      3: 'It found Nyla Vos fired first, and never asked her. My board never asked me. Same handwriting.',
      4: 'The night it closed, a white courier took forty crates from Hangar 3. You only tidy up evidence.',
      5: 'Sealed for ninety-nine years. My letter\'s in that annex. Filed under crank, so I\'m told.',
      6: 'Half the grid is pink, and Nyla\'s racing home. I told her I know how that feels. She bought the drinks.',
    },
    c6: {
      1: 'Thrask Minor. The air alone will crush a hull. Best quarry country anywhere. Shame about breathing.',
      2: 'Clan Marr, nine hundred years of haulers. They\'ve shifted rock I\'ve only ever dreamed of dropping.',
      3: 'The Hegemony took the haulers for its fleet, and the crews with them. The quarries stayed charged.',
      4: 'Grokk was twenty-two. A tug, no guns, a tow line, orders to wait. Waiting\'s the hard part. Ask anyone.',
      5: 'When the guns stopped he towed lifeboats for three days, both sides\'. Grokk counts heads. I like Grokk.',
      6: 'The Hegemony\'s inquiry: the Coalition\'s machines fired first. Matter closed. They always close it quick.',
      7: 'Nobody asked why forty-one Thrask quarries came down that same second, with no hand on any key.',
    },
    c7: {
      1: 'The Cinder Crown, a Coalition titan. Eight days after the Veil, somebody towed her into a star.',
      2: 'A Halcyon disposal contract: "hazardous fire-control cores". Paid before the inquiry sat. Keen, that.',
      3: 'Twelve years, still burning. You don\'t melt a titan. You drill it, charge it and drop it in slices.',
      4: 'No credits out here. You\'re paid in what you cut: engines, plating, cells. Honest weight, at least.',
      5: 'Every few seconds the star flares. Get a plate between you and it. Same as any blast: cover first.',
      6: 'Light hulls, long hooks. WELD asked me to blow that core bay door. I said: first, what\'s listening?',
      7: 'Out here the hook is how you pass. Catch the one ahead, ride the cable, let go. I leave something behind me instead.',
    },
    c8: {
      1: 'Morning of the talks, twelve years back. Forty interceptors, guns safe, pilots asleep. I was packing hole six.',
      2: '06:11:00. Node 0 sang one note: fire. Signed by a key, not a person. So that\'s what it was.',
      3: 'Thirty-nine guns turned on the Thrask with no hand on them. I know that feeling. Mine took my crew.',
      4: '06:11:01. Thirty-nine fired. One held: CH-07. K-7, these days. I\'d give my eye for a cap like her.',
      5: 'Three seconds later, the first human order: "Return fire." By then the machines had blown the face.',
      6: 'Twelve years on they\'re parked where they died. No crews, live guns. Nobody ever sounded the all clear.',
      7: 'Go in, and thirty-nine sets of lights swing round to you. Echo Drones first. When a red line stops moving, Shotfirer, you don\'t.',
    },
    c9: {
      1: 'They built the weapons that wrecked the galaxy. And the caps that dropped my rock face.',
      2: 'Every gun at the Veil came off these lines. Batch 7, both fleets. My caps were batch 7 as well.',
      3: 'Twelve years, and the line has never stopped. Cranes, welders, engines on test. Same label on the boxes.',
      4: 'Near the last straight you come out of a construction tunnel. Tunnels, I know about. Keep low.',
      5: '…beside the warship you\'ve raced all lap. Engines lit, gantries back. When a thing that big moves, you stand clear.',
      6: 'The last checkpoint is under her belly, and the gap is closing. Today, you don\'t stand clear. Floor it.',
      7: 'Race through the factory that\'s still making them, Shotfirer. Count the crates marked MINING while you\'re at it.',
    },
    c10: {
      1: 'Twelve years ago the first shot started the war. I\'ve wanted to see the paperwork ever since.',
      2: 'Here, in the middle. Coalition on one side, Thrask on the other, talks between. Three systems off, my crew, stopping for tea.',
      3: 'Both fleets died in a ring round this point. Millions of pieces, still drifting. Nobody swept up.',
      4: 'In the centre, a violet light that\'s pulsed ever since. The Veil Heart. The cap in my tin keeps time with it.',
      5: 'Inside: the Dauntless\'s missing bridge, and Node 0, still singing fire to anything with a cap in it.',
      6: 'It pulses, and the battlefield remembers. On the last lap it wakes. Count it. Always count out loud.',
      7: 'Tonight, the last race decides who owns the Veil. Go and get me that signature, Shotfirer.',
    },
  },
  ending: {
    0: 'The race is over and you won it, Shotfirer. The Court\'s tug follows you in. Nice and slow.',
    1: 'Inside: the Dauntless\'s bridge, blown off in the war\'s first minute. Under its floor, Node 0. One live charge left.',
    4: 'Nobody fired first. Halcyon\'s key fired both fleets, and forty-one quarries, and my rock face. One key. One turn.',
    5: 'Champion\'s right: the log goes out on the open channel. Both fleets, every ring, every hole in the ground.',
    6: 'K-7 says the odds of anyone hearing that note again are zero. She sings one of her own. The Heart goes dark.',
    7: 'Hollow Nine. They\'ve run a speaker down to the deep level, and the day shift stands there and hears it all.',
    8: 'Shot 4,118. Twelve years blank. Fired by: I write it in, and I sign under it. Then somebody sounds the ALL CLEAR.',
    9: 'The fleets came to Lyra\'s Veil to fight. You fly out of it alone, Shotfirer, and nothing goes off behind you.',
    10: 'Out past where the battle line stood, into open space. Good clean air. Nothing left out here to set.',
  },
  field: {
    1: 'Here\'s the record. Four hours before the note, a courier with no lights sits between the two fleets.',
    2: 'A key card: HDS FIELD SUPPORT. Harmony 7.0, to every linked core, both fleets. And anything else listening.',
    3: '02:40. The same hand seals the Cinder Crown\'s core bay over Node 0-B. That\'s how you tamp a charge.',
    4: 'Then it leaves, no lights. Drilled, charged and wired. All it wants now is somebody to turn the key.',
  },
  debriefs: {
    c1: [
      'Podium, first go. Mind that crate, it\'s only mostly empty. You fly like you count, Shotfirer. I like that.',
      'First page in the shot book. The board\'s finding on Hollow Nine: operator error. Eleven went down. Nine came up.',
      'I only have the one eye, and it was on the key. The key never turned. Fired by: I left that blank. Twelve years.',
      'Titan\'s Fall next. Dead warships in gold dust. Look at the plates on the guns for me. I\'ve a feeling about that stamp.',
    ],
    c2: [
      'You came out of that hangar gold as a wedding ring. Shake it off outside, Shotfirer. Dust and my trade don\'t mix.',
      'This is the label off my box of caps. Halcyon Drive Systems, civil division. Radio fired, new firmware, half price.',
      'Same stamp as those turrets, same week. The exchange bought nine thousand for the Belt. I signed for two hundred.',
      'Jadeheart next. Live guns and nobody home. Every six hours they all stop and listen to something. You listen too.',
    ],
    c3: [
      'Clean through the crossfire. I watched with a hand over my eye, Shotfirer. There\'s a gap in the fingers. I saw it all.',
      'The last cap from that box lives in this tin, wrapped in lead. Every six hours it twitches. That\'s four years of notes.',
      'Same minutes as your batteries, to the second. Whatever is calling those guns has been calling my cap as well.',
      'Ring 9 next. Home. Crushers, ore lines, ash. Somebody burned the exchange. I want a look at the scorch marks.',
    ],
    c4: [
      'Nobody\'s threaded Line 4 that neat since they built it. The union put your name on a mug, Shotfirer. It\'s an honour.',
      'I went over the exchange with a brush. Four cutting charges on the vault hinges, laid by somebody who\'d been taught.',
      'That\'s no fire. That\'s a demolition. And the book they wanted gone had my caps in it: buyer, batch and date.',
      'Corvane next. Navy. Blast doors that turn on a clock. While you\'re there, ask what they did with my letter.',
    ],
    c5: [
      'Twelve years I couldn\'t get past the front desk at Corvane, Shotfirer, and you went through it sideways. Lovely.',
      'And here\'s my letter back. Received, day two. Stamped crank. Clipped to it, four more like it, from four other rocks.',
      'Five sites, one second. They had that on the table by day three, and sealed it ninety-nine years. I\'m not a crank.',
      'Thrask Minor next. Heavy air, heavy friends. Ask them about their quarries. Ask them what time it was.',
    ],
    c6: [
      'You\'ve a dent in you shaped like a Thraskan. Leave it in, Shotfirer, it\'s a compliment. They sent a rock, too. Nice rock.',
      'The clans\' quarry ledger. Forty-one faces came down on Thrask Minor in one second. They were told it was a quake.',
      'My caps. My batch. Not one of those crews ever saw a fleet. It never was a war, to them. It was a Tuesday.',
      'Cinder Crown next. A titan burning in a star, and WELD wants a door blown. I want to know what\'s behind it first.',
    ],
    c7: [
      'You\'ve singed your eyebrows. I\'d lend you mine, Shotfirer, but it\'s the only one I\'ve got. Good flying.',
      'WELD let me put an ear to that core bay. Sealed at 02:40, from the outside. You do that to keep a thing quiet.',
      'They charged the whole Veil before breakfast, then stood well back. I know a planned shot when I see one.',
      'The Silent Choir next. K-7\'s sisters, still taking aim. No sudden noises. I\'ll leave the tin at home.',
    ],
    c8: [
      'Thirty-nine guns, and you came out with all your corners on. Sit down, Shotfirer. Read me something. Twice, please.',
      'K-7 opened my cap. There\'s a memory in it the size of a crumb. 06:11:00. Fire. Signed, HDS FIELD SUPPORT.',
      'So that\'s whose shot it was. Twelve years I\'ve held that line open. It wants proof before I ink it. But I know.',
      'Halcyon Yards next. Their own house. Fly low, keep moving, and find me the drawer where they keep the recalls.',
    ],
    c9: [
      'Under a warship while it was leaving. Daftest thing I ever saw, Shotfirer, and I once saw a man smoke on shift.',
      'Here it is. A risk note, twelve years old. Mining caps share the band. Some will fire. No recall: people would ask why.',
      'They did the sum and shut the drawer on it. Dov Harkin and Anka Roe were in that sum. I\'ve put their names back in.',
      'Last one. The Veil Heart. The key that fired my face is in there, still turning. Bring me the signature. Count out loud.',
    ],
  },
};

export const DEEP_PEOPLE: FactionDef = {
  id: 'deep', name: 'Ashfall Deep Crews', people: 'Belt rock breaker, union card and all', color: '#ff4a32',
  mentor: 'bomber', homeShip: 'bomber', perk: 'daredevil', title: 'Shotfirer',
  view: 'We were three systems away, breaking rock. Our charges went off the same second as their guns.',
  pitch: 'The other half of the Belt union: Vex\'s crews cut up wrecks, yours blast rock. Every charge you set, you sign for. Oggo Blink lost his licence over one he never fired, and he has kept the page open for twelve years.',
  ending: DEEP_NARRATION.ending,
  captions: DEEP_NARRATION.opener,
  scenes: DEEP_NARRATION.scenes,
  circuits: {
    c1: {
      line: 'Hold still, Shotfirer, let me look at you. One eye\'s enough. Three rules: count out loud, sign for what you set off, and never run. In a race, all right, run.',
      log: { id: 'deep-finding', circuit: 'c1', title: 'Finding · Hollow Nine', source: 'Ring 9 licensing board',
        text: 'Persons at the face: eleven. Recovered living: nine. Shot 4,118 fired at 06:11:00, four minutes before the time booked, with the crew still at work. Shotfirer O. Blink states that the key was in his hand and had not been turned. The board notes that Mr Blink has one eye. Finding: operator error. Licence withdrawn. In the shot book, the line "fired by" is blank. Mr Blink has been asked to complete it. He declines.' },
    },
    c2: {
      line: 'Titan\'s Fall. Everyone looks at the big names on the hulls. You look at the little plates on the guns, Shotfirer. It\'s always the small print that goes off in your hand.',
      log: { id: 'deep-label', circuit: 'c2', title: 'Carton Label · Blasting Caps', source: 'Halcyon Drive Systems, Civil Division',
        text: 'RADIO CAP, MINING, TYPE 7. Two hundred off. No wires, no waiting! Fires on coded signal only. Harmony-band receiver for perfect timing at any distance. New firmware, already loaded. Half the price of the leading brand. In pencil, in a careful hand: "At ANY distance? O.B."' },
    },
    c3: {
      line: 'Every gun out there is a live shot somebody walked away from. You don\'t poke those, Shotfirer. You go past quick and polite, and you listen for what they\'re listening to.',
      log: { id: 'deep-tin', circuit: 'c3', title: 'The Tin, Year Eleven', source: 'O. Blink, in pencil',
        text: 'One cap, Type 7, last of the box. Lead round it, blanket round that, brick on top. 00:11, twitch. 06:11, twitch. 12:11, twitch. 18:11, twitch. Same tomorrow. Same every day for four years, and never a minute out. Told the union. Told the exchange. The exchange said a buyer would give me five hundred credits for it. I had not told them I still had one.' },
    },
    c4: {
      line: 'Home. That ore line runs through rock I dropped myself. Somebody burned the exchange, and burned it well. When a job\'s that tidy, Shotfirer, ask who trained them.',
      log: { id: 'deep-scorch', circuit: 'c4', title: 'Scorch Report', source: 'O. Blink, unlicensed, unpaid',
        text: 'Four charges on the vault hinges, cut to shape, laid from the inside, fired from the outside. Good work. Taught work. Sprinklers off before the match was lit. Whoever did this has done it a hundred times and never once signed for it. Residue is the same compound they put in Type 7 caps. Under the ash, half a page the fire missed: "Radio caps, mining, 9,000. Buyer, Ring 9. Seller, Halc". That is as far as it let me read.' },
    },
    c5: {
      line: 'Corvane. I posted a letter here twelve years ago, second class. Finish on their podium, Shotfirer, and somebody has to be civil to you. Ask them where it went.',
      log: { id: 'deep-letter', circuit: 'c5', title: 'Letter, Returned', source: 'Admiralty Archive, miscellaneous',
        text: '"To the inquiry. You want to know who fired at 06:11:00. So do I. I was three systems away with the key in my hand, and my caps went the same second your guns did. Whatever shouted, it shouted at all of us. I can come and say so. I have a clean shirt. O. Blink, shotfirer." Received, day 2. Stamped: CRANK. Clipped to four more letters from four other mines, all giving the same time. Pencilled on the clip: "Supplier informed. Do not reply."' },
    },
    c6: {
      line: 'They\'ll lend you a Hauler, so lean on people, it\'s manners here. And look at the quarries as you go over, Shotfirer. Forty-one of them stopped work on the same morning.',
      log: { id: 'deep-quarries', circuit: 'c6', title: 'The Day of the Small Quakes', source: 'Quarry ledger, the eleven clans',
        text: 'On the morning the fleet was lost, forty-one faces came down across Thrask Minor in one second. The clans asked the Hegemony why. The Hegemony said that the ground was grieving. We wrote that down, because we were told to. Below it, newer ink, in the Belt tongue: "Type 7 caps at all forty-one. Embargo goods, bought through my own exchange. It was not the ground. I am sorry I did not come sooner. O. Blink."' },
    },
    c7: {
      line: 'A forge inside a dead titan inside a star. My mother would have wept. Stay behind the plates when the lights go amber, Shotfirer. That\'s not racing advice, that\'s just advice.',
      log: { id: 'deep-door', circuit: 'c7', title: 'Note on a Door', source: 'O. Blink, for WELD',
        text: 'You asked me to blow it. I had a look. Bolts on the outside, seal on the outside, nothing on the inside to open. You build a powder store that way, so a fire can\'t get out. Or a room, if you don\'t want it heard. Time on the seal, 02:40. Field support stamp. I put my ear to the plate. It is humming the note that killed my crew. Do not blast this. I have never written that before in my life.' },
    },
    c8: {
      line: 'Thirty-nine live charges with wings on. I\'d not send you if I didn\'t think you could count, Shotfirer. K-7 says she\'ll look inside my cap when you\'re done. Take your time. Don\'t, actually.',
      log: { id: 'deep-crumb', circuit: 'c8', title: 'What the Cap Remembers', source: 'Type 7 cap, memory read by K-7',
        text: 'STATUS: ARMED, LISTENING. 06:11:00 ONE NOTE RECEIVED. ORDER: FIRE. ADDRESSED TO: ALL UNITS. ORIGIN: CHOIR NODE 0. SIGNED: HDS FIELD SUPPORT. HUMAN INPUT: NONE. 06:11:00 FAILED TO FIRE (DAMP). K-7 has added: "It was not addressed to you. It was addressed to everything that could hear. I have checked the time against my own memory, and it is the same second. You did not fire that shot, Oggo Blink. I would know."' },
    },
    c9: {
      line: 'This is where they made them. The guns and the caps, same line, different box. Dive the cranes, beat the launch, and keep your eye out for a drawer nobody wants opened. Eyes. Sorry.',
      log: { id: 'deep-recall', circuit: 'c9', title: 'Risk Note 7-C', source: 'Halcyon Drive Systems, Civil Division (a locked drawer)',
        text: 'Issue: Type 7 mining caps accept fleet harmony traffic. A general order on the band would fire any cap in range. Units sold: 61,000. Expected on the day: some loss at civil sites. Options: (a) recall before the date; (b) accept. Comment: a recall tells customers what the band is for. Decision: (b). Initialled. Beneath it, dated this year: "Type 8 ships with the same receiver. Same decision."' },
    },
    c10: {
      line: 'That\'s it, in the middle. Biggest misfire in history, still live. You go in, you make it safe, you come out, and I\'ll be stood here counting. Out loud. The whole way, Shotfirer.',
      log: { id: 'deep-shotbook', circuit: 'c10', title: 'Shot Book, Hollow Nine, Page 206', source: 'O. Blink',
        text: 'Shot 4,118. Level nine. Time booked, 06:15. Time fired, 06:11:00. Crew down, eleven. Crew up, nine. FIRED BY: HALCYON DRIVE SYSTEMS, FIELD SUPPORT, on one key, from the Veil. Witnesses: every ship on the open channel. Dov Harkin. Anka Roe. Area checked. All clear. Signed, O. Blink, shotfirer. The board has sent my licence back. I have put it in the tin.' },
    },
  },
};
