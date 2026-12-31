# ADR-025: A ski of one's own

Status: accepted, 29 December 2026. Follows ADR-022 (surfing as a trick game) and ADR-024 (big waves, and a ski to tow into them).

## What was asked

"... jet ski boosts and tricks." ADR-024 made the ski that tows and slings a surfer. This record is the ski one rides oneself, with flights and tricks of its own. (The craft is called a ski here and in the product; its design is this project's own and carries no maker's name.)

## Decisions

**It is a way of surfing, not a new kind of thing.** `c.surf.rides: 'ski'` on the Surfs behaviour. The ski's state answers to the names a board's ride has (`state`, `x y z`, `fx.. nx..`, `spin`, `flip`, `charge`, `card`), so the tally of tricks, the display, the sounds, the quests and the end of a session are the ones surfing already had. A separate behaviour would have needed all of them again.

**It follows the water, and leaves it by one rule.** The ski lies on the average of the water under its bow, middle and stern. Beside it goes a copy that falls freely and is only pushed up by the water; when there is 14 cm of room between them and the copy still rises at 2.6 m/s or more, it flies, with seven tenths of that rise. Tried and thrown out: following the water at one point (chop threw it 187 times in three minutes) and comparing one step's rise with the next (it left every face at the first unevenness, a third as fast as it should).

**A hop is gathered, and a wave uses what is gathered.** The first button held fills in 0.6 s, holds, and fades after 1.15 s. Let go, it is a hop of 2.6 to 5.8 m/s. Still held as a wave throws the ski, it goes into that flight. So any wave is a ramp for somebody who presses in time, the steep part of a wave is one for anybody, and holding the button down for ever is worth nothing.

**Tricks need a hand that asks for them.** The stick as it was at take-off is ignored in the air until it is let go or reversed. Round needs the stick, over the first button and the stick, about its own length the second button and the stick. Let go, the ski comes to rest on the nearest whole turn as far as the surfer's Help goes. Coming down askew but not backwards is forgiven, at half the pace and for no points. Everything else is a fall, and a fall loses the combination in hand: that is the whole risk of the game, and the reason a long combination is worth so much.

**A plain flight is no trick.** It adds a little to a combination and does not make it count more times over; neither does a Power turn. Both keep a combination alive. The first balance had every flight a trick: the test player made 450,000 points in three minutes.

**It cannot leave the water.** It is steered away from shoals and from the edge of the world before it gets there, and, whatever its hands do, it never moves to where there is less than 45 cm of water: on the water it stops short and comes round, in the air it comes straight down. The first version only steered, and one check found it 140 m inland.

**It is seen from behind, and the picture does not turn with a trick.** The view follows the way the ski goes.

**Its rider is the game's own figure.** The tow ski's driver is part of its model. This one's hull is the same model without driver and sled, at four fifths, with wells cut beside the seat so that somebody sits with their knees no higher than their hips; who rides it is posed by where its seat, bars and wells are.

**The pilot looks.** A pilot that kept to a lane met few steep faces. It now looks at the water 16 to 32 m ahead, up to 24 m to each side, and steers for the steepest face that has not broken, as a person does.

## What it costs

Three readings of the sea a step for each ski, and about forty more every 0.15 s for a ski with a pilot. One model of 14,000 triangles on a phone (32,000 at high quality), one draw; spray as the tow ski's.

## Not known

Whether 20,000 points in three minutes is fair to ask of a person: the test player makes 107,000 and never falls. How the hop's timing and the spin's pace feel under a thumb: nothing here has been played by a hand.
