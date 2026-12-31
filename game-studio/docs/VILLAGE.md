# A place that is alive

People who have a day of their own, a year that turns while the world is played, foes who can be fought, talked or rung to rest, houses that the player puts up in the middle of a story, a story one
can leave and go on with, and land shaped to it. Each is a behaviour or a setting that any world can use, by hand, by chat or by an agent. "Kawabe" (World menu) uses all of them.

A world that has none of them is the same as it was.

| File | What it is |
|---|---|
| `engine/play/plans.js` | A plan for the day of each person: by rules, or by Claude, checked. It moves nobody |
| `engine/play/lives.js` | The plans lived: walking, working, meeting, going home, talking, remembering |
| `engine/play/ways.js` | Finding the way on foot, over hills, round houses and across bridges |
| `engine/play/alter.js` | A thing that changes the world's settings while it is played |
| `engine/play/calm.js` | Foes who listen to a bell |
| `engine/play/spar.js` | Fights with sticks: blows that are seen coming, turned aside, stepped out of |
| `engine/play/raise.js` | Houses, fields and mills the player puts up; `engine/render/plot.js` draws where one would stand, `studio/ui/yardhud.js` is the card |
| `engine/play/lead.js` | Where the player can go next, when what the quest names still has to be brought |
| `engine/play/echo.js` | The bell answers: a few lights along the way there |
| `engine/turning.js` | All that changes, as it is shown: the light, the grass (`engine/grass/turn.js`), the trees, the sound |
| `engine/play/progress.js` | Where one is in a game, as data that can be kept and gone on from |
| `studio/planner.js` | The card that asks whether Claude may plan |
| `studio/saved.js` | The one slot on this device, and the card that offers to go on |
| `games/kawabe/` | The valley: its land, its people, its story |

## People who live here

Give a person who walks (`c.walk`) the behaviour **Lives here** (`c.lives`):

| Setting | |
|---|---|
| `trade` | What they are: farmer, weaver, anything. Places open to that trade are where they work |
| `home` | The name of the house they sleep in |
| `work` | Names of places they work at, beside those their trade opens |
| `food` `wood` `company` `quiet` `prayer` | What they want, 0 to 1 |
| `fond` | Whom they like, and which places, with commas between |
| `about` | Who they are, in a few sentences. Rules do not read it; Claude does |
| `rises` `beds` | The hours they get up and go to bed |
| `says` | What they may say, a line each (below) |

They need somewhere to go. Any thing with a name can be **A place for** (`c.place`) work, food, wood, company, quiet or prayer; `who` names the trades or people it
is for (empty: anybody), `room` how many at once, `opens` and `shuts` the hours, `act` what they do there, and `stand` whether in front of it, round it, or in it, as in
a field. A home is a place too, for whoever lives in it. A place that is hidden is nobody's until something brings it; with **Calls everybody** (`calls`) on, all who can get there come when it is brought, and stay: a
feast, a fire, the last bell of a story.

And they need a day: **Day goes on** (`world.clock`) is how many minutes of the day pass in one minute of play. At 60 a day lasts 24 minutes. At 0 it stands still, and everybody is
found at their work.

A morning, at five, each of them makes a plan: a meal at home, work, a meal at noon, what they want most, whom they meet, home at night. The rules know the season (in autumn
they work longer, in winter they fetch wood), the weather, who is fond of whom, who met yesterday, how much of the day a walk takes, and which places cannot be reached at all. One in six or so walks a long
way that day: out to a place they love, or up to the shrine of the season that has come, and is home before dark. Everybody walks there; who is near the player walks
as people do, by the physics; who is far off goes a step at a time without it. Where they work they work, where they meet they turn to each other, and at night they go in.

What they say, when spoken to: the first time, what their **Talks** says. After that whatever fits, a line with a word before a bar saying when:

    work | Ash for handles, oak for wheels, and pine for anybody in a hurry.
    winter | One makes a hole, one waits.
    step 6 | One of your beams is by my woodshed.

The words: `spring` `summer` `autumn` `winter`; the weather (`rain`, `snow`, `petals`...); what they are there for (`work`, `food`, `wood`, `company`, `quiet`, `prayer`); `going`; `morning`, `evening`,
`night`; `still` while the clock stands; `you` when they have met the player a few times; `step 6` while the sixth step of the quest is the one in hand. Between their own lines come a few that anybody
might say, about where they are going, whom they were with yesterday and where the season found them, each of them hardly more than once a day, whoever says it.

They remember: that the player hit them, what the player rang in, whom they met and where. It goes into tomorrow's plan, and into what they say when Claude answers for them.

### When Claude plans

The rules' plans are always made first. Where Claude can be asked, and whoever plays has said yes on a card that says it uses their Claude usage, **one** request a day of the game asks for the plans of
everybody together. Not more than one a day, none within two minutes of the last, none while the clock stands or nobody plays: it is sent from the game's own step. What is sent is the village as the game
knows it: eleven thousand characters for Kawabe's twelve people and forty-two places, homes counted. The answer is data: for each person the hours, the places, what for, with whom, and what is on their mind. It is held against the village
(`readPlans`): a place that is not there, is shut, full, out of reach or not for them, hours out of order, a day that does not end at home, a sentence that cannot be said, and that person lives by the
rules that day. An answer that breaks off is used as far as it goes.

`node -e` or a test can stand in for Claude: `playHeadless(doc, manifest, { host: { canPlan: () => true, plan: async ({ messages }) => '...' } })`.

## A world that changes

**Changes the world** (`c.alter`), set going by anything that can set things going (a Trigger, a word, a Counter), takes settings from what they are to what it says, over so many seconds.

- `season`: spring, summer, autumn, winter. All that belongs to one: the grass, grown trees, blossom, red leaves, snow. It goes out from the thing like a wave.
- `changes`: a setting a line, and what it becomes. `look.weather rain`, `look.fog 0.01`, `hour 19`, `world.clock 60`, `sound.music mist`. A line wins over the season.
- `over`, `waits`, and `then` with `thing`: what it sets off when it is done.

Numbers and colours glide; what cannot be half one thing and half another changes half-way. The hour only goes forward. What can change is how the world looks and sounds, the hour, the weather, the water and what the grass
does: not the land, the camera, the physics, what grass and trees are drawn as, or the game's rules. The document is not touched: the next game begins as this one did.

Rain and snow come out of a closed sky (`docs/SKY.md`), and that does not drop out of a blue one: it closes over about three seconds and opens as slowly, with the fog that belongs to it, and what falls begins and ends in the same time.
Whatever a world may turn into is made ready while it loads, so that nothing stands still when it comes: mist, a closed sky, and what draws rain, snow, petals or leaves.

## Foes who need not be fought

**Can be calmed** (`c.calm`) on a foe, **Rings a bell** (`c.bell`) on the player. Each ring near by (the second button) makes them stop and listen; rung to often enough they lay down what they came with, sit, and are gone. If
they talk (`c.talk`) one can go up to them while they listen and speak: that is enough, or, where they have a persona and Claude is there to judge, the talk has to earn it. All three count as a defeat does.

Rung with nobody near who would listen, the bell is answered: half a second later its echo runs seventeen metres along the ground, in small lights, the way somebody on foot would go to whatever the quest names next. It knows bridges and rivers
where people live (their ways are worked out), and goes straight elsewhere. `run.G.events` has it as `echo`, with the points.

**Fights with a stick** (`c.spar`), on the player and on whoever they meet with one, makes a fight that can be read, also on a small screen. Whoever strikes draws back first, for as long as `wind` says, and grows
warm in colour while they do; only then does the blow land, on whoever is still there. So there are three answers to it. Stand still, and your own stick turns it aside. Press the second button, which now says "Step aside", and you are out of its
way. Or strike first: whoever is hit while drawing back staggers and can do nothing for a moment, and so does whoever takes three blows in quick succession. `guard` is how often they turn a blow aside themselves, `text` what the player is told at the
first such fight. Two of them never strike in the same moment, and a bar says how much is left of whoever is faced. Without it people hit whoever is near enough, as before.

In a quest, `clear Fox, Crow | ...` is done when everything of those names is defeated or at rest. A step whose thing still waits to be brought (`reach Summer bell`, which three lanterns bring) shows the way to whatever brings it.

## Building in the middle of a story

**Can be put up** (`c.raise`) on a house, a field or a mill that waits hidden, and **Building yard** (`c.yard`) on whatever opens the work when something sets it going: a shrine that wakes, a word with a carpenter. From then on a card says
what can be put up, what it costs and what lies ready. One is chosen, and goes before the player as a mark on the ground, green where it may stand and red where it may not, with the reason in words. The button puts it down; a tap or a click on
the ground shows it there instead. It has to be near the village, on ground that is level enough, clear of the water, of the ways and of everything that stands there, and it turns its face to the nearest way by itself.

| Setting | |
|---|---|
| `raise.as` | What it is to the settlement (house, field, workshop, mill, storehouse, kiln, market, tea house): so what it costs, and what it yields |
| `raise.comes` | Who moves in: figures who wait hidden on the road they will come by, with a life of their own (`c.lives`) and the name of this house as their `home` |
| `raise.says` `then` `thing` | What is said when it stands, and what else it sets going |
| `yard.wood` `food` `stone` | What lies ready at first; more comes in as the settlement works |
| `yard.text` `done` | What is said when the player first comes near after that, and when all of it stands and everybody has come |

The rules are those of the goal grow (`engine/play/settle.js`). People come one after another while there is a roof for them and food to spare. They walk in by the road, and from the next morning they are planned for like the others, who speak of
them: a line that begins `new house |` is for when the house stands. In a quest `build New house | ...` is done when it does. What has been put up, and where, is kept with the rest of the game.

## A boat on a river

A thing that sails with a pole (`c.sail`, `by: "pole"`) and **Can be got into** (`c.enter`) is a river boat: the action button gets in, the stick poles it, upstream slowly, and left alone it drifts with the water. One steps out onto a bank or
a stage, not where it is too deep. **Tied up** (`tied`), it lies where it was left while nobody is in it; else a river takes it along. A game that is kept knows where it lies, and that somebody sits in it.

## A story one can leave and go on with

**Goes on where it was left** (`game.saves`, off as a world comes: it is about Play in the studio; a published game always keeps its player's place, see [PUBLISHING.md](PUBLISHING.md)). The page keeps where the player is: every twelve seconds, at every
step of the quest, when play is stopped and when the page is put away. The next time that world is played, a card says where they were and offers to go on or to begin again. There is one place for each game, in this browser, and nothing is sent anywhere. A game
that is won or lost leaves nothing behind.

Kept: the step of the quest, the score, the lives, what was taken and is carried, who is gone and why, what has been set going, counted, opened and lit, loose things that were moved, the hour, the day, the season and every setting that
changed, where the player stands or rides, and the day and the memories of the people who live there. For Kawabe that is about eight thousand characters.

Not kept: a fight in turns while it lasts, and walls put up in play. While something is just changing nothing is kept; it is tried again a second later. A world is known again by its quest, its things, their names, places and behaviours. Change one of those
and what was kept is still gone on from as far as it fits: a step is found again by what it asks, a thing by its kind and its name, and what does not fit any more is said. Each behaviour keeps its own part (`KEEPS` in `engine/play/progress.js`).

In Node: `run.G.note()` gives the data, `playHeadless(doc, manifest, { from: data })` goes on from it.

## Kawabe

A valley 420 m wide with a river down its middle (`ground.shape`, `docs/LAND.md`). The year has stood still since the great bell fell silent. Four shrines, one a season: calm what sits there, ring, and
the season comes over the whole valley; with the first of them the clock starts, and twelve people take up their days. Thirty-three places to work, eat, meet, pray and be alone in. After the second shrine the valley builds: a house, a field and
a mill, and four people come to live in them. A horse stands in the paddock, a boat lies at the landing once there is a bridge, and masked people camp at the ruined gate. The last bell calls everybody to the foot of the steps.

How it is wired, by names, so that it can be changed: at each shrine a stone guardian is a Counter, and brings the shrine's bell (petals, leaves: a Trigger to step into); that sets going the shrine, which Changes the world. Three beams count at the sign by the river and bring
the bridge and the boat; three lanterns count at the garden's basin and bring the summer's bell. The Summer shrine sets the woodshop going, which is the building yard. The water on the rice terraces (`Paddy water`: ponds, and `part:shoots` in them)
is brought by the Spring shrine and taken away by the Autumn shrine. The people are in `games/kawabe/people.js`, a paragraph each: change who is fond of whom and see what comes of it.

`node tools/playtest.mjs kawabe` plays it to the end with a bot (`wayfarerBot`): about nine minutes for somebody who knows where everything is, rings, talks or strikes as it is told, and never stops to look.

## What it costs

Measured in Node, a median of a whole game's steps, on a shared server's processor.

| | |
|---|---|
| Looking at the land, once, before play | a fifth of a second for 280 by 280 squares |
| The way to a place | 7 to 10 ms, spread over a second of play; then a question costs five thousandths of a millisecond |
| Twelve people's lives, a step | 0.08 ms |
| Twelve plans | one person a step, 0.1 to 0.3 ms each |

On a phone Kawabe names one sum for all that is drawn, 250,000 triangles (`look.phone`, `docs/SEEING.md`): trees, houses and people then share it, and whatever can step back without being missed does.

## Limits

- Forty people, forty-eight places. A place is reached on foot: there is no way through doors or up stairs steeper than a person climbs.
- They sit on the ground, not on benches, and carry nothing.
- What they remember lasts as long as the game, or as long as it is kept.
- Land larger than 960 m across is only looked at in its middle.
