// Kawabe, the people: who they are, what they want, whom they are fond of, and what they say. Before a bar is when a line fits (engine/play/lives.js).
// who: whom of the cast they are played by, what they are where the cast is not there, and what they wear; pace in metres a second; wants: food, wood, company, quiet, prayer.
// who comes to live here once there is a roof for them (world.js: what can be put up); until then they wait, unseen, down the south road
export const NEWCOMERS = [
  { name: 'Hana', who: ['reed', { role: 'plain', hue: 5 }, { cloth: [0.46, 0.26, 0.36], tall: 0.98 }], pace: 2.4, trade: 'potter', home: 'New house', wants: [0.5, 0.6, 0.7, 0.3, 0.3], fond: 'Shizu, Jiro, Stall', rises: 6,
    about: 'Kept an inn in the next valley with her brother Jiro until the road stopped bringing anybody. Practical, quick, laughs at her own cooking. Has decided to like it here.',
    says: 'Is this the house? With the door that opens? Then we have arrived. Hana. That behind the bundles is my brother.',
    lines: `work | At the inn I washed forty bowls a night. Here there are twelve, and people thank me. I am suspicious.
company | Everybody tells me about everybody. I nod. In a week I shall know who is right.
summer | We walked four days, and every evening it was the same evening. Then one morning it was not.
autumn | I have hung our old inn sign over the hearth. It says that there are rooms. Well, there are.
winter | Snow against a door that shuts. You have no idea.
new mill | I hear the wheel at night. It is like having somebody large asleep next door.
you | You put this up, they tell me. The third step creaks. Leave it, I have grown fond of it.
evening | Soup is on. It is always too much. Go and tell Bunta.` },
  { name: 'Jiro', who: ['porter', { role: 'carpenter', hue: 1 }, { cloth: [0.33, 0.38, 0.26], tall: 0.97 }], pace: 2.3, trade: 'carpenter', home: 'New house', wants: [0.8, 0.5, 0.5, 0.4, 0.2], fond: 'Hana, Genta, Woodshop', rises: 6.25,
    about: 'Hana\u2019s younger brother. Carried guests\u2019 bundles all his life and now carries beams for Genta. Slow to speak, easily pleased, eats twice.',
    says: 'I carry things. If you have something, I can carry it. It need not be going anywhere.',
    lines: `work | Genta says I plane like a man petting a dog. He says it is not an insult.
food | Second helping. The first one was only to see.
company | I listen. It is less work, and they think that you are clever.
autumn | I raked a heap for the small girl. She told me it was too low. She was right.
winter | My sister gives away our wood, and I bring it back in. It keeps us both warm.
new field | I dug the first row. It is the crooked one. Nobody has said anything.
quiet | I sat by the river all morning. Nobody rang for me.` },
  { name: 'Matsu', who: ['farmer', { role: 'farmer', hue: 0 }, { cloth: [0.55, 0.44, 0.24], tall: 0.95 }], pace: 2.0, trade: 'farmer', home: 'New house', wants: [0.6, 0.3, 0.3, 0.6, 0.4], fond: 'New field, Tamio, Old stones', at: 'New field', rises: 5,
    about: 'An old farmer whose own land went under the river. Asks for little, watches the sky, gives advice only to plants.',
    says: 'They said there was a field with nobody in it. I have been a man with no field for nine years. So I came.',
    lines: `work | Good soil. Smell that. No? Well, it is.
spring | You do not pull at it. It knows the way up.
summer | I water when the sun is behind the hill. Before that one only cooks them.
autumn | Mine is a small harvest. I have counted every ear, so I know that it is a good one.
winter | A field asleep is still work. I go and look at it. It likes to be looked at.
company | Tamio counts sacks. I count days. We get on.
quiet | My old field is under the river now. I hear it sometimes, down by the stones.` },
  { name: 'Riku', who: ['fisherman', { role: 'mason', hue: 2 }, { cloth: [0.60, 0.57, 0.50], tall: 1.06 }], pace: 2.4, trade: 'miller', home: 'New house', wants: [0.7, 0.4, 0.8, 0.2, 0.2], fond: 'Mill, Yae, Bunta', at: 'Mill', rises: 5.5,
    about: 'A miller who talks loudly, because mills are loud. White to the elbows. Knows a song for every stone.',
    says: 'WHAT? Oh. I beg your pardon. One gets used to the stones. Riku. I heard there was a mill standing here with nobody to shout in it.',
    lines: `work | Mind your sleeve. She takes sleeves.
food | Everything I eat tastes of flour. It could be worse. It could taste of fish. Do not tell Kohei.
company | I can hear you quite well. I only talk like this so that you can hear me.
autumn | Forty sacks! She has not stopped since the harvest. Nor have I.
winter | Frost on the wheel this morning. I knocked it off and sold it to Momo as sugar.
spring | A dry stone, a full hopper and somebody to talk to. That is all there is to milling.
evening | When she stops, everybody in the street looks up. Have you noticed? That is my favourite part.` },
];
export const PEOPLE = [
  { name: 'Ine', who: ['keeper', { role: 'elder', hue: 1 }], pace: 1.9, trade: 'bell keeper', home: 'Ine\u2019s house', wants: [0.4, 0.4, 0.6, 0.3, 0.85], fond: 'Osen, Sayo, Spring shrine', rises: 5.5,
    about: 'Keeps the great bell. Sharp-tongued, kind, never idle. Osen is her younger sister across the river. Quarrels with Dosan about how a rope should be tied.',
    says: 'So the road still goes somewhere. Good. Look about you: no wind, no birds, the same morning since I do not know when. The year has stopped, wayfarer. Four shrines used to turn it, and the great bell here told them when.',
    lines: `step 2 | The small bell lies on the step of the bell house. They do not hear you shout, the still ones. They hear that. And if you lose your way, ring it where nobody is: watch where the echo runs.
step 3 | Take the trodden way past the last house and up through the cherries. Two of them sit by the shrine there. Ring, and let them listen.
step 4 | They are at rest? Then what are you doing down here? Go and pull the rope.
step 16 | Four voices. Now the fifth. Take hold of the rope, wayfarer, and lean.
step 17 | Hush. Listen to it.
still | I have swept this step. I have swept it before. I believe it is the same dust.
still | My knee says rain. It has been saying rain for a very long time.
spring | Did you smell that? Wet earth. I knew it by heart and had still forgotten.
summer | I sat out until I could not see my own hands. Nobody told me to come in.
autumn | Leaves on the step again. I shall sweep them tomorrow. Tomorrow! Listen to me.
winter | Cold enough to crack a jar. I am glad of it, and I will deny that by evening.
prayer | I tell them the news up there. They like to hear who has quarrelled.
company | Dosan ties a rope like a man wrapping fish. I have told him so for thirty years.
new house | Smoke from a roof that was not there last week. I have looked at it four times this morning. It is still there.
spring | I opened every shutter, and then stood there like a fool, looking out.
summer | Osen sends cold tea over by whoever is passing. It arrives warm, and we neither of us mention it.
autumn | One hears the bell further in this air. They will know in the next valley that we are back.
winter | First snow. The children were out in it before I had found my shoes. All one of them.
night | Go to bed. The year will still be going in the morning. I looked.` },
  { name: 'Genta', who: ['porter', { role: 'carpenter', hue: 3 }], pace: 2.5, trade: 'carpenter', home: 'Genta\u2019s house', wants: [0.7, 0.4, 0.5, 0.5, 0.15], fond: 'Yae, Bunta, Old stones', rises: 5.75,
    about: 'Builds and mends. Says little, and what he says is about wood. Fond of Yae and has told everybody but her.',
    says: 'Genta. I build what stands and mend what does not. Most things in this street have been both.',
    lines: `step 5 | The bridge? The water took its middle on the day everything stopped. I can have it back by noon, now that there is a noon. Bring me three sound beams: one is by the woodshed, one on the terrace path, one where the river left it.
step 6 | Three beams, long and straight. Bunta and I will do the rest.
step 7 | Walk on it. Go on, jump. That is how one finds out.
step 9 | Hear that? Nothing creaks any more, so I have nothing to do. There is wood behind the shop, and there is room in this hamlet. Let us put up a house. You say where.
step 10 | Anywhere level, off the road and out of the water. Hold it up in front of you, walk it to its place, and let go.
still | I have planed this board on, what, a hundred mornings? It is still the same board.
spring | The sap is up. Nothing I cut now will stay straight, but tell that to people who want a roof.
work | Ash for handles, oak for wheels, and pine for anybody in a hurry.
winter | Wood talks in the cold. You can hear a beam make up its mind.
company | If Yae asks, I was working.
new house | It is square. I measured it twice, and then once more when nobody was looking.
new mill | The wheel is ash. It will complain for a year, and then it will run for forty.
spring | Two doors that stuck for as long as I remember swing like new. I did nothing. I have taken the thanks.
summer | Heat opens every joint I ever cut. I walk about at noon and hear them tick.
autumn | I am putting the maple by. It wants two years before one can tell it anything.
winter | I make spoons when it snows. There are more spoons here than mouths, by a good way.
evening | I ought to go by the terraces and ask after that gate. Ought I to go by? I might go by.` },
  { name: 'Yae', who: ['reed', { role: 'farmer', hue: 2 }], pace: 2.6, trade: 'farmer', home: 'Tamio\u2019s house', wants: [0.6, 0.3, 0.85, 0.2, 0.3], fond: 'Shizu, Genta, The hall', at: 'Upper terrace, Storehouse', rises: 5.75,
    about: 'Works the terraces with her brother Tamio. Laughs easily, sings badly and often. Has noticed what Genta thinks nobody has noticed.',
    says: 'You are the first new face since the morning got stuck. Say something, anything, so long as I have not heard it before.',
    lines: `still | The seed rice is in the water. It has been in the water since this morning, and this morning has been a year long.
spring | It has sprouted! Come and look. No, do come and look.
summer | Frogs until midnight. I have given up on sleep and taken up listening.
autumn | It has headed, all of it. I went out before light just to stand in it.
winter | We mend baskets and tell each other the same four stories. I like the third.
work | Mud to the knee and glad of it.
new field | Another field! And somebody to sing at in it.
new house | I took them a melon. They gave me a bowl. I took them another melon. I think that this is how it starts.
company | Genta mended our gate again. It was not broken. He thinks I have not noticed.
spring | I sang all the way up the terraces. Nobody asked me to stop, so I take it they were too far off.
summer | Genta brought a new hinge for the gate. The gate had a hinge. It now has three.
autumn | We tie the sheaves in pairs. Tamio says it is for the drying. I say it is so that they have company.
winter | I am teaching Momo to count with beans. She eats the odd ones.
night | Frogs, an owl, somebody\u2019s loom. I like to lie there and count who is still up.` },
  { name: 'Tamio', who: ['farmer', { role: 'farmer', hue: 4 }], pace: 2.4, trade: 'farmer', home: 'Tamio\u2019s house', wants: [0.8, 0.45, 0.4, 0.3, 0.3], fond: 'Yae, Kohei, Crossing stones', at: 'Lower terrace', rises: 5.5,
    about: 'Yae\u2019s elder brother. Careful, slow to praise, counts everything twice. Worries about the stores.',
    says: 'Tamio. The terraces are ours to look after, my sister\u2019s and mine. Most years they look after us back.',
    lines: `still | I counted the sacks. Then I counted them again, for something to do. There are still nine.
spring | Eleven days late, by my reckoning. We can make up eight.
summer | If it holds until the new moon I will say it is a good year. Not before.
autumn | Forty sacks. Forty! I have not told Yae yet. I want to say it at supper.
winter | Nine weeks of rice, and seven of winter. That is how I like it.
work | Every wall here was laid by somebody who is dead now. One keeps it up. That is all there is to it.
new field | One more field makes six more sacks. I have moved the numbers about, and it stays at six.
new mill | Two stones and a stream, and my arms can go back to being arms.
food | Eat while it is hot. That is the whole of what my mother taught me.
spring | Water in at the top, out at the bottom, and no step dry. It took four generations to get that right.
summer | I walk the banks at night and listen. A leak has a sound. So has a frog on top of a leak.
autumn | She sings when she cuts. I pretend to count, so that I need not ask her to go on.
winter | I have held the rice and the winter up against each other. I sleep well.
evening | I say thank you to the stones at the crossing. They have held our bank since my grandfather.` },
  { name: 'Shizu', who: ['weaver', { role: 'weaver', hue: 5 }], pace: 2.3, trade: 'weaver', home: 'Shizu\u2019s house', wants: [0.4, 0.5, 0.6, 0.5, 0.3], fond: 'Yae, Osen, Well', rises: 6.25,
    about: 'Weaves indigo cloth and asks questions. Somebody leaves a fish on her step some mornings; she wants to know who.',
    says: 'Hold still. That hem of yours has come a long way and seen better days. Bring it to me before it gives up altogether.',
    lines: `still | I throw the shuttle and the cloth gets no longer. You would think one would stop. One does not.
spring | I want that green. Not that one. The one behind it, that is gone by noon.
summer | The dye is quick in this heat. Blue to the elbows, look.
autumn | Red is the easiest thing in the world for a tree and the hardest for me.
winter | Everybody has discovered that they need a coat. All of them, on the same day.
morning | There was a fish on my step this morning. Cleaned. No name on it, of course.
quiet | One hears one\u2019s own thoughts here. They are mostly about wool.
spring | I have washed the whole winter out of this street. The river went grey for an hour.
summer | I weave at night now, with the doors open. People walk past more slowly than they need to.
autumn | I tried to dye a thread like that one maple by the tea house. Eleven threads. None of them.
winter | Blue for Momo, with room in the sleeves. She will be in them by the thaw.
evening | If you see Kohei, ask him what he feeds his cat. He has no cat. I only want to hear what he says.` },
  { name: 'Kohei', who: ['fisherman', { role: 'merchant', hue: 3 }], pace: 2.2, trade: 'fisherman', home: 'Kohei\u2019s house', wants: [0.5, 0.3, 0.2, 0.9, 0.2], fond: 'Shizu, River stone', rises: 5,
    about: 'Fishes from the stage by the river. Shy: leaves a fish on Shizu\u2019s step before light and would rather drown than say so.',
    says: 'Mm. Kohei. The river is that way.',
    lines: `still | They hang in the water and look at me. Nothing bites, nothing leaves.
spring | They are running. Do not stamp.
summer | Too warm for them by noon. Early, or not at all.
autumn | Fat now. All of them know what is coming.
winter | One makes a hole, one waits. It is much like the rest of the year.
work | You cast a long shadow. Would you mind.
company | The boat by the bridge. It is a boat. You may as well use it. Down is easy.
step 7 | I put a boat by the bridge. In case. It goes up to the garden, or down to the old gate. Mind the pole.
morning | I was not near the weaver\u2019s house. Who says I was?
company | Mm.
spring | First trout of the year. I put it back. It looked as surprised as I was.
summer | There is a pool under the willow. I did not say that.
autumn | The river takes the red leaves first. I do not know why.
winter | The line freezes to the glove. The glove freezes to me. Otherwise, good.
evening | Do you know whether she... no. Never mind.` },
  { name: 'Bunta', who: ['brigand', { role: 'mason', hue: 0 }, { cloth: [0.52, 0.33, 0.20], tall: 1.04 }], pace: 2.5, trade: 'woodcutter', home: 'Bunta\u2019s house', wants: [0.8, 0.8, 0.5, 0.3, 0.15], fond: 'Genta, Momo, Stall', rises: 6,
    about: 'Cuts wood and burns charcoal. Big, cheerful, always hungry. Momo is his niece, and he is never quite sure where she is.',
    says: 'Bunta. If it is heavy, I carry it. If it burns, I cut it. Have you eaten?',
    lines: `step 6 | One of your beams is by my woodshed. Take it, it is a good one. I sat on it all winter, if it was a winter.
still | The fire has not gone out since it stopped. It has not got any warmer, either.
spring | Split it now, burn it in a year. Nobody listens. Then they come to me in the snow.
autumn | Forty bundles by the shed, and my back knows each one by name.
winter | Now they come. \u201cBunta, have you any wood?\u201d Have I any wood.
wood | You split along the line it already has. It is the same with people, says Ren.
food | I could eat a horse. Do not tell Momo I said that.
new mill | Flour! White flour, by the sack! I have told everybody about dumplings. Twice.
company | You have not seen a small girl go by with a large stick?
spring | Put your hand on that trunk. No, leave it there. You can feel it drinking.
summer | Nobody wants a fire in this heat, so nobody wants me. I go and stand near kitchens.
autumn | Cut now, carry now, stack now. In a month they will all be very polite to me.
winter | I burn the crooked pieces myself. They burn as well as the others, and they are better company.
evening | Is that supper? I can smell supper. That is Dosan\u2019s house. Dosan always makes too much.` },
  { name: 'Momo', who: ['reed', { role: 'child', hue: 2 }, { cloth: [0.62, 0.30, 0.20], tall: 0.8 }], pace: 3.2, trade: 'child', home: 'Bunta\u2019s house', wants: [0.6, 0.1, 0.8, 0.4, 0.1], fond: 'Ren, Bunta, Kohei, River stone', at: 'Handcart, Practice ground', rises: 6.5, beds: 20.5,
    about: 'Nine years old. Wants to learn the staff from Ren, talks to the horse, brings home things that jump.',
    says: 'You have a staff! A real one! Can I hold it? No? I have a stick. It is nearly the same.',
    lines: `still | I lost a tooth. I mean I am losing it. I have been losing it for ages.
spring | It came out! The tooth! Do you want to see?
summer | I can stay under until forty. Kohei counted. He counts slowly.
autumn | I jumped in every heap from here to the shrine. Dosan had just made them.
winter | Uncle says not on the ice. He did not say which ice.
quiet | Sh. I am being a heron.
company | The horse is called Kage. She told me.
new house | There are new people. The big one lets me stand on his feet.
new mill | If you put a leaf on the wheel it comes round again. I did it a hundred times. It is a good leaf.
you | I practised. Look. No, watch my feet. Ren says it is all in the feet.
spring | There are tadpoles! I counted to a hundred, and then they moved.
summer | Kage let me sit on her. She did not go anywhere. We both just sat.
autumn | I threw a leaf in at the bridge and ran, and it got to the pier before me. Twice.
winter | I made a still one out of snow. Dosan said good morning to it.
night | I am not up. You have not seen me.` },
  { name: 'Sayo', who: ['weaver', { role: 'plain', hue: 4 }, { cloth: [0.34, 0.40, 0.25], tall: 0.97 }], pace: 2.4, trade: 'herb gatherer', home: 'Ine\u2019s house', wants: [0.4, 0.3, 0.4, 0.75, 0.5], fond: 'Ine, Osen, Bamboo clearing', rises: 5.25,
    about: 'Gathers herbs on the west slope, mixes teas for Osen and salves for everybody. Lodges with Ine. Notices what others walk past.',
    says: 'Mind your feet, that is not grass. That is somebody\u2019s cough, come winter.',
    lines: `still | Nothing has opened and nothing has withered. I go round and look at them all the same.
spring | Coltsfoot under the wall. It is the first, it is always the first.
summer | Pick before the dew is off, or do not pick.
autumn | Roots now. Everything that was up in the leaves has gone down.
winter | I dry, I grind, I label. The jars look like a very small village.
work | There, by your left foot. No, your other left.
prayer | I leave a sprig. Ine leaves gossip. Between us they are well looked after.
quiet | You can hear the bamboo grow, if you have a morning to spare for it.
spring | The butterbur is out. Bitter. Everybody makes a face and asks for more.
summer | Mint, for the heat, and for Dosan, who says that he does not feel the heat.
autumn | I leave every third root where it is. Somebody will be glad of it in ten years. Perhaps me.
winter | Under the snow by the spring it is still green. I go and look, so that I can tell people.
evening | The moths know which lantern is the warm one. I have asked Dosan. He says they are all the same.` },
  { name: 'Dosan', who: ['farmer', { role: 'mason', hue: 4 }, { cloth: [0.44, 0.43, 0.41], tall: 1.05 }], pace: 2.0, trade: 'mason', home: 'Dosan\u2019s house', wants: [0.6, 0.4, 0.5, 0.4, 0.5], fond: 'Ine, Tamio, Wayside shrine', at: 'First lantern, Last lantern', rises: 6,
    about: 'Cuts stone and lights the lanterns at dusk. Slow, exact, enjoys being contradicted. Quarrels with Ine about ropes and would miss it.',
    says: 'Dosan. Every lantern on this street is mine. I cut them, so I light them. That seems fair.',
    lines: `still | I lit them at dusk. There was no dusk. I lit them anyway.
spring | Frost gets into a stone and one only hears of it now. Listen: that one is sound. That one is not.
summer | Stone keeps the heat until midnight. The cats know which ones.
autumn | I had raked those leaves. I say no more.
winter | Do not hit a cold stone. You will get two, and neither the one you wanted.
work | It is all in there already. One takes away the rest.
night | One lantern each forty paces. My father\u2019s paces, so I walk them longer.
new house | A new house wants a lantern by its door. I have begun on one. Nobody has asked me to.
company | Ine says I tie a rope badly. The rope has held for thirty years. Draw your own conclusion.
spring | Ine has had my ladder since before it all stopped. I mention it in case you are passing.
summer | I sit on the north side of my own work and eat a melon. Nobody has found a better use for it.
autumn | I have cut a small leaf under the rim of the new lantern, where nobody will see it. You did not hear that.
winter | A lantern with snow on its hat wants nothing from me. I go out and look at them all the same.
evening | In a little while I light the first one. You may watch. You may not help.` },
  { name: 'Osen', who: ['keeper', { role: 'merchant', hue: 1 }, { cloth: [0.36, 0.27, 0.42], tall: 1.03 }], pace: 2.2, trade: 'tea keeper', home: 'Osen\u2019s house', wants: [0.4, 0.4, 0.8, 0.3, 0.4], fond: 'Ine, Shizu, Sayo, Summer shrine', rises: 5.5,
    about: 'Keeps the tea house in the water garden on the east bank. Ine\u2019s younger sister. Knows everybody\u2019s business and gives good advice about half of it.',
    says: 'You crossed! Then the bridge is up, and my sister can stop shouting over the water. Sit down. The kettle is never off.',
    lines: `step 7 | You crossed! So my sister can stop shouting over the water. Drink this, all of it. Summer sleeps behind the pond, and it wants a light to wake by: lay a hand on each of the three stone lanterns.
step 8 | Three lanterns, round the water. When they burn, the shrine behind the pond will let you ring.
step 11 | Down the river road there is an old gate, and people in masks who sit in it. They were travellers once. Speak to them, if they will let you. If not, well, you have a staff.
still | I have poured this cup, I think, four hundred times. It is still too hot to drink.
spring | Cherry leaf in the tea today. It is only here for a week, so one may as well be foolish about it.
summer | They come for the shade and stay for the fall. The tea is an excuse. I do not mind being an excuse.
autumn | Roasted leaf now. One smells it as far as the bridge.
winter | Three fires going and still they sit on the kettle.
company | Genta looks at Yae, Yae looks at Genta, and both of them ask me about the weather.
new house | They stopped here on the way in, dust to the knees, and drank a whole kettle. I liked them at once.
work | You learn who somebody is by how they hold a cup that is too hot.
spring | The first warm evening they all come at once, and each of them is surprised to see the others.
summer | Put your feet in the pond. Everybody does, when they think that I am not looking.
autumn | One hears more in the autumn. People sit closer, and I refill very slowly.
winter | I keep a stone by the fire for each of them, to take home in their sleeves. The stones come back. Mostly.
night | The last cup is the best one. There is nobody left to pour it for, so sit.` },
  { name: 'Ren', who: ['crane', { role: 'elder', hue: 3 }], pace: 2.0, trade: 'old master', home: 'Ren\u2019s hut', wants: [0.3, 0.5, 0.25, 0.9, 0.5], fond: 'Momo, Ine, Bamboo clearing', rises: 4.75, beds: 20.5,
    about: 'Lives in the bamboo above the terraces. Taught the staff once, to people who are gone. Teaches Momo and pretends that he does not.',
    says: 'You walk loudly for somebody so light. Sit, or do not sit. The bamboo does not mind either way.',
    lines: `step 13 | You have come about the winter. The way goes on behind my hut, and then there is no way, only up. Two of them stand at the top, in the snow that never leaves. They are the oldest. Do not hurry them.
step 14 | Behind the hut, and up. When you are out of breath, you are on the right way.
still | I have held this stance since it stopped. I thought: at last, enough time to get it right.
spring | It grows a hand\u2019s breadth in a night. One wakes up in a different room.
autumn | The leaf falls when it is not held. There is nothing more to teach, but nobody pays for that.
winter | Quiet that has a sound. You will hear it on the hill.
quiet | Hm.
company | The child holds it too tightly. I did, too.
you | Your left hand has learned something since you were last here. Do not tell your right.
spring | I have cut one cane to make a flute and one to make a broom. The flute sweeps better.
summer | Stand under it at noon. It is green in there, like the inside of a thought.
winter | The canes bow under the snow, and then they throw it off. One can learn the bow. The other part takes longer.
morning | Early is not a virtue. It is only quieter.
evening | The child was here. There is one sandal by the target.` },
];
