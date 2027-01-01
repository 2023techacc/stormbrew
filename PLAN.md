# Stormbrew — Game Plan

> A roguelike deck-builder in the spirit of *Slay the Spire*, built around two
> interlocking systems: **Weather**, which shifts the rules of every fight, and
> **Brewing**, where you combine elements into powerful effects.

---

## 1. Vision

You are a **Stormbrewer**, an alchemist who climbs a storm-wracked mountain.
Every fight takes place under a changing sky, and your main weapon is a cauldron.
Cards add **elements** to the cauldron, and brewing them together sets off
effects that depend on the combination. Weather makes some brews stronger and
others weaker, and many brews change the weather themselves.

**Design pillars**

1. **The sky is a shared resource.** Weather affects the player *and* the
   enemies. Changing it at the right moment should feel like a big play.
2. **Brewing rewards experimentation.** Combinations are discovered, recorded in
   a Grimoire, and stay learned between runs.
3. **Readable, not random.** A visible forecast shows upcoming weather and enemy
   intents are shown, so the player can plan ahead the way they do in *Slay the
   Spire*.
4. **Brewing happens in the fight.** All brewing happens during combat, where
   weather and enemies make it matter. There is no separate crafting screen.
5. **Mobile first.** The game is designed for a phone in portrait mode with
   touch controls, then ported to other platforms.

---

## 2. Core Loop

```
Start run → Map (choose path) → Node
   ├─ Combat / Elite / Boss → Rewards (card, gold, potion, relic)
   ├─ Rest site (heal, upgrade a card, or infuse a card with an element)
   ├─ Shop (cards, relics, potions, card removal)
   └─ Event (story choice, often weather-related)
→ Defeat the act boss → next act (3 acts total) → Final boss
```

### Combat basics (inherited from the genre)
- 3 **energy** per turn, draw 5 cards, discard your hand at end of turn.
- Card types: **Attack**, **Skill**, **Power**, plus new types
  **Element** (adds elements to the cauldron) and **Brew** (brews the cauldron's contents).
- Enemies show their **intent** for the coming turn.
- Block goes away at the start of your turn, as in *Slay the Spire*.

---

## 3. Weather System

### 3.1 Weather states (MVP: 5, later up to 8)

| Weather    | Global effect (everyone)                                  | Brewing interaction                  |
|------------|-----------------------------------------------------------|--------------------------------------|
| **Clear**  | Out in the open, draw 1 more card each turn (§12.37).        | —                                    |
| **Rain**   | Fire damage −25%.                                          | Adds a free **Water** to every brew  |
| **Storm**  | Out in the open, 1 more energy each turn (§12.40). End of each round: a lightning bolt hits a random unit for 5. | Adds a free **Spark** to every brew  |
| **Heatwave** | Everyone gains 1 Burn per turn. Fire damage +25%. Attack cards deal 12 more to burning enemies. | Adds a free **Fire** to every brew   |
| **Snow**   | Block is **not** removed at turn start (both sides).       | Adds a free **Frost** to every brew  |
| *Later:* **Fog** | Intents hidden; 20% miss chance on attacks.         | Brew results hidden until resolved   |
| *Later:* **Gale** | Top card of draw pile discarded each turn; Air +1. | Air elements count double            |
| *Later:* **Eclipse** (rare) | All brews are “inverted” (buffs ↔ debuffs). | —                                    |

*Status:* the five MVP weathers are in the game. Their brewing interaction is
now **Exposure** (§11): standing out in the weather drops its element (Rain 💧,
Storm ⚡, Heatwave 🔥, Snow ❄️) into your cauldron each turn. This replaced the
earlier rule where every brew got the weather's element for free.

### 3.2 How weather changes
1. **Natural cycle**: each weather lasts a **fixed number of turns**, then
   changes to the forecast weather. The forecast is drawn from your **Sky Deck**
   of weather cards (§11); a basic card lasts 3 turns, and some cards last
   longer or shorter (Monsoon: 5, Squall: 2). Durations are fixed, never random. The **Forecast** bar shows the current
   weather, a countdown to the next change, and what the next weather will be,
   which works like intents for the sky.
2. **Player**: cards (*Summon Rain*, *Clear Skies*), brews (Water + Air → *Rain
   Cloud*), potions, relics.
3. **Enemies**: some enemies call weather as their intent (e.g. *Storm Caller*:
   “Next turn: Storm”).
4. **Other sources**: map events, act themes (Act 2 leans toward Snow and Storm),
   boss phases.

**The sky keeps its own beat**: changing the weather with a card, brew or enemy
move doesn't move the next change, except that the new weather gets at least 2
of your turns (for an enemy's change, counting from your next turn). So the
forecast can be planned around, and the sky's turn comes even against a boss that
changes the weather all the time (§12.27). *Hold the Sky* is the one card that
stops the beat, for 3 turns. The forecast (what comes next)
stays the same; if it showed the weather that was just summoned, it skips ahead
so the next change always changes something.

### 3.3 Weather-related keywords
- **Attuned (X)**: a bonus while the weather is X. An Attuned card shows its
  weather in a corner and glows while that weather is here (*Frostbite*: in
  Snow, also apply 2 Weak). Enemy moves can be Attuned too (the Snow Wolf
  pounces harder in Snow).
- **Forecast**: look at or change an upcoming weather slot.
- **Weathered (X)**: this enemy ignores the harmful effects of weather X
  (it can't be hit by Storm lightning, or doesn't gain Heatwave Burn).
- **Sheltered**: this enemy is always under cover, so the weather never
  reaches it (the Drizzle Slime).
- **Hunter** 🎯: this enemy hits harder when you're out in the open (the Sky
  Hawk and the Storm Roc). Its intent shows the higher number while you're Out.
- **Burn**: at the end of your turn, lose HP equal to your Burn (ignoring
  Block), then Burn goes down by 1.

---

## 4. Brewing System

### 4.1 Elements
- **Base elements** (from Gather cards): 🔥 Fire, 💧 Water, 🪨 Earth, 🌬️ Air
- **Weather-born elements** (from the weather, and later relics or rare cards):
  ⚡ Spark (Storm), ❄️ Frost (Snow); later maybe ☀️ Sunlight, 🌫️ Mist

### 4.2 The Cauldron
- Has **3 slots** by default. Relics can increase this to 4 or 5.
- **Element** cards (*Gather Ember/Dew/Stone/Gust*) add elements to empty slots.
  Elements stay in the cauldron between turns.
- Playing a **Brew** card (*Stir*, 0 energy) **brews**, and the result fires
  right away. The cauldron really holds 3 elements, so you choose when to brew;
  adding an element to a **full** cauldron brews it first to make room (the
  preview warns you), so a Gather card never wastes its element. When brewing:
  1. The **largest** matching recipe is brewed; among recipes of the same size,
     the **oldest** elements are used first.
  2. Elements the recipe didn't use **stay** for later.
- The weather adds elements through **Exposure** (§11): out in the open, its
  element falls into the cauldron at the start of your turn. (An early version
  added the weather's element to every brew for free instead.)
- The cauldron always previews what brewing now would make, and a recipe book
  lists every recipe (unknown ones show as ???, see §4.4).
- Order does **not** matter: recipes are matched as unordered sets, so Fire +
  Water and Water + Fire both make Steam. (A small number of rare, clearly
  marked exceptions could be added much later, but only if the base system
  feels too simple.)
- Brews and potions heal at most **8 HP in a fight** (the recipe book shows how
  much is left), so dragging a fight out doesn't pay (§12.10).
- Contents that match no recipe produce **Sludge**: gain 2 Block. (Friendly for
  now; a harsher version can come with difficulty levels.)

### 4.3 Recipe table

The game has 27 recipes (see `src/data/recipes.ts`): every pair of base
elements, every weather element with every base element, the weather elements
with each other (Overcharge ⚡⚡, Ice Storm ❄️❄️, Frozen Lightning ⚡❄️), and six
three-element brews (Heat Haze, Thunderhead, Downpour, and from Milestone 10
Volcano 🔥🔥🪨, Glacier ❄️🪨🪨 and Tincture 💧🪨🌬️). The table below shows the
original examples; some changed in the game (e.g. Mud and Sandstorm use
Weak/Block instead of Slow/Blind, Heat Haze deals damage instead of giving
Strength, Ice Lance applies Weak).

| Combination             | Result           | Effect                                                |
|-------------------------|------------------|-------------------------------------------------------|
| Fire + Fire             | **Fireball**     | Deal 12 damage                                         |
| Water + Water           | **Tonic**        | Heal 4, gain 4 Block                                   |
| Earth + Earth           | **Stoneskin**    | Gain 12 Block                                          |
| Air + Air               | **Tailwind**     | Draw 2 cards, gain 1 energy                            |
| Fire + Water            | **Steam**        | Apply 2 Weak to ALL enemies                            |
| Fire + Earth            | **Magma**        | Deal 8 damage, apply 3 Burn                            |
| Fire + Air              | **Wildfire**     | Deal 5 damage to ALL enemies                           |
| Water + Earth           | **Mud**          | Apply 2 Slow to an enemy (their next attack −30%)     |
| Water + Air             | **Rain Cloud**   | Set weather to **Rain**                                |
| Earth + Air             | **Sandstorm**    | Apply 1 Blind (next attack misses)                     |
| Fire + Fire + Air       | **Heat Haze**    | Set weather to **Heatwave**, gain 1 Strength          |
| Water + Air + Spark     | **Thunderhead**  | Set weather to **Storm**, the next bolt hits enemies only |
| Water + Frost           | **Ice Lance**    | Deal 10 damage, apply 1 Frozen (skip 1 action)        |
| Fire + Water + Earth + Air | **Philosopher's Draught** | Rare: gain 2 energy, draw 3, heal 5   |

Three-element recipes are stronger than two-element ones. A three-slot cauldron
can hold one three-element brew, or a two-element brew plus one element kept
for later. Because the biggest recipe always wins, a three-element brew
replaces the two-element brew inside it *and* the element that would have been
kept, so it has to be worth about one and a half brews: the first versions of
Volcano, Glacier and Tincture weren't, and made runs harder (§12.6).

### 4.4 Discovery and the Grimoire
- Recipes start **unknown**. When you brew one for the first time, it is
  written into the **Grimoire**.
- The Grimoire is saved between runs (meta-progression). Known recipes show a
  preview of the result before you brew; unknown ones show as **???** in the
  cauldron preview and the recipe book. (The sandbox shows everything.)
- Some events and relics reveal recipes early (later).
- *Status:* in the game (Milestone 6), together with **Bottle It** / potions
  (up to 3, free to drink, also found after fights and sold in shops) and
  **auto-save** (the run, even mid-fight, is saved after every action; the
  title screen offers **Continue run**).

### 4.5 Brewing only happens in fights
All brewing happens **inside combat**. There is no crafting screen and there
are no Cauldron sites on the map. Here is why:
- The fight is where brewing is interesting. Weather, enemy intents, and energy
  all change what the best brew is, so the same recipe can be a great or a bad
  move depending on the turn.
- Out-of-combat crafting splits the player's attention and slows the run down
  on mobile, where short sessions matter.
- There is less to build (one cauldron UI instead of two), so the core idea can
  be tested sooner.

How elements improve your deck between fights:
- **Element cards** are regular card rewards (e.g. *Gather Frost*), so building
  your deck *is* choosing your ingredients.
- **Bottling**: a few cards (e.g. *Bottle It*: the next brew is saved instead of
  used) turn an in-fight brew into a **Potion** that you can keep and use in a
  later fight. This is the only way to make potions yourself; potions can also
  drop as rewards or be bought in shops.
- Rest sites can **Tune** a card with a weather bonus: it then gets the bonus in every weather (§12.36).
- Rest sites can **Infuse** a card (permanently add an element to it) instead
  of upgrading it.

---

## 5. Content Plan

### 5.1 Starting character: the Stormbrewer
- 80 HP (75 while the game was one act long). Starter deck (12 cards): 3× Strike, 3× Defend, *Gather
  Ember*, *Gather Dew*, *Gather Stone*, *Gather Gust*, *Stir* (Brew) and
  *Summon Rain*.
- Starting relic: **Copper Cauldron**: start each fight with a random base
  element in the cauldron. (Originally "first brew free", but Stir already
  costs 0.)
- *Later characters:* the **Tempest Witch** (focused on weather control) and the
  **Rootkeeper** (Earth and Mist, poison-style damage over time).

### 5.2 Cards

67 cards are made by hand (`src/data/cards.ts`), 14 of them rare (§5.7), and
every recipe adds two distilled cards (a Flask and an Essence, §11), 121 in all:
- **Basics**: Strike, Defend, *Brace* (8 Block, 1 Weak), *Ember Bolt* (Heatwave: add 🔥), Thunderclap, *Hailstones*
  (4 frost damage 3 times, add ❄️).
- **Elements**: *Gather Ember / Dew / Stone / Gust*, *Twin Embers* (Heatwave:
  +1 energy, draw 1), *Deluge*,
  *Riptide* (deal 5, add 💧), *Gale Force* (7 to ALL, add 🌬️, draw 1), *Earthen Wall*
  (14 Block, add 🪨🪨), *Static Charge* (add ⚡, draw 1; Storm: +1 energy, draw 1 more), *Rime* (6 Block, add ❄️),
  *Catch the Sky* (costs 0: add the weather's element, 2 Block), *Fan the Flames*
  (4 Burn, 4 Block, add 🌬️).
- **Brewing**: *Stir*, *Double Boil*, *Simmer* (5 Block, brew), *Catalyst*
  (the next brew works twice), *Boil Over* (costs 0: empty the cauldron, 10 damage per
  element), *Bottle It*, *Whisk* (brew, 2 Block, draw 2).
- **Weather**: *Summon Rain*, *Clear Skies* (6 Block, draw 1), *Kindle* (Heatwave, 9 damage, add 🔥, 3 Burn),
  *Call Lightning* (Storm, 14 damage, add ⚡),
  *First Frost*, *Cloudburst* (Rain, 12 to ALL, add 💧💧), *Shift Winds*, *Hold the Sky* (this weather for 3 turns, 7 Block, draw 1),
  *Scatter Clouds* (change the next weather, 4 Block), *Weather Front* (the next weather comes now), *Fog Bank*
  (6 Block, 1 Weak to ALL, change the next weather).
- **Attuned** (§3.3): *Frostbite* (add ❄️; Snow: 2 Weak), *Sunstrike* (add 🔥; Heatwave:
  hit again for 8), *Static Shock* (Storm: +1 energy, add ⚡, draw 1), *Undertow* (add 💧; Rain: draw 2),
  *Clarity* (Clear: draw 3), *Forked Lightning* (Storm: 6 to ALL too, +1 energy, add ⚡),
  *Snowdrift* (8 Block; Snow: draw 2), *Heat Shimmer* (8 fire to ALL, add 🔥;
  Heatwave: hit ALL again for 8).
- **Against enemy cauldrons**: *Pilfer* (6 Block if the enemy has a cauldron),
  *Curdle* (5 Block likewise). Weak against everyone else.
- **Rare** (§5.7): *Conductor*, *Steady Hands*, *Sky Harvest* (Lasting),
  *Perfect Brew*, *Lightning Storm*, *Sunbreak*, *Hoarfrost*, *Avalanche*.
- **To finish four kinds of deck** (§12.13). For Rain: *Raincoat* (5 Block,
  add 💧; Rain: 4 more), *Tidal Wave* (6 to ALL, add 💧; Rain: 5 more) and *Rising Tide*
  (rare, Lasting: each 💧 you add deals 4 to ALL). For Clear skies: *Sunbeam*
  (9 damage, add 🔥; Clear: 6 more), *Basking* (8 Block; Clear: +1 energy) and *Noon
  Sun* (rare, Lasting: each turn in Clear, 15 to ALL). For potions: *Flask
  Toss* (8 damage, 3 more for each potion you carry) and *Quick Mix* (rare: a
  random potion, once a fight). For catching the sky: *Skyfall* (9 damage, add
  the weather's element) and *Open Sky* (rare, Lasting: each element the
  weather drops gives 3 Block and a card).

### 5.3 Enemies (Act 1: the Mirelands)

Each enemy uses the weather, the cauldron or your stance in its own way. The
numbers come from the balance passes (§12). Acts 2 and 3 are in §5.6.

| Enemy | HP | What it does |
|-------|----|--------------|
| **Cinder Imp** | 37 | Fire attacks; Weathered (Heatwave) |
| **Storm Caller** | 35 | Calls Storm, shuffles two Storms into your sky; Weathered (Storm) |
| **Drizzle Slime** | 24 | Spit makes you Weak; Sheltered. Often the second enemy in a fight |
| **Mire Witch** | 32 | Brews Fireball, then Tonic, in its own cauldron |
| **Sky Hawk** | 27 | Hunter: its Dive hits 7 harder while you're Out |
| **Bog Toad** | 35 | Calls Rain every fifth turn, steals your newest element, brews Mud; belly-flops harder in Rain |
| **Rainmaker** | 32 | Shuffles a Monsoon into your sky; shields itself in Rain |
| **Frost Golem** | 51 | Heavy Slams; brews Permafrost for itself, then Ice Lance at you |
| **Snow Wolf** | 40 | Attuned: pounces 6 harder in Snow |
| **Spark Wisp** | 19 | Comes in pairs; brews Ball Lightning; Weathered (Storm) |

The first three floors use one easy enemy (or two slimes); later floors use the
Golem, the Wolf, or a pair.

**Elites** each test one part of the game, and give a relic:
- **Storm Roc** (80 HP), *exposure*: calls Storm, dives for 26 at a player out
  in the open (16 under cover), and adds two Squalls to your sky.
- **Cauldron Crone** (76 HP), *brewing*: a three-slot cauldron that brews Heat
  Haze (Heatwave, fire at you) and Downpour (Rain, heals itself), and a Snatch
  that steals from your cauldron. *Pilfer* and *Curdle* are made for her.
- **Cinder Drake** (80 HP), *the sky*: calls a Heatwave, adds a Heat Dome to
  your sky, and breathes fire that is strongest in a Heatwave.

**Boss: the Eye of the Storm** (120 HP): changes the weather every round in a
fixed cycle (Rain, Storm, Heatwave, Snow). Below half HP its moves hit harder
and two of them steal your newest element into its own cauldron, which it
brews against you.

Ideas for later: a Drizzle Slime that splits in Rain, enemies that gain
Strength over a fight.

### 5.4 Relics

25 relics (found at elites, events and shops), plus 6 boss relics (§5.6):
- **Copper Cauldron** (starting relic): start each fight with a random base element.
- **Barometer**: the forecast shows the next two weathers.
- **Weathervane**: whenever the weather changes, gain 3 Block.
- **Wind Chime**: whenever the weather changes, draw a card.
- **Iron Cauldron**: the cauldron has 4 slots, and every brew gives 2 Block.
- **Rain Barrel**: in Rain, gain 1 extra energy each turn.
- **Snow Globe**: in Snow, gain 3 Block at the start of your turn.
- **Lightning Rod**: Storm lightning never hits you.
- **Sun Stone**: Heatwave never gives you Burn.
- **Umbrella**: under cover, gain 4 Block at the start of your turn.
- **Dewcatcher**: whenever the weather drops an element into your cauldron, gain 2 Block.
- **Cloud Seed**: choose from 3 weathers before each fight instead of 2.
- **Alembic**: Sludge becomes a random brew of two base elements.
- **Healing Herb**: heal 6 HP after each fight you win.
- **Lucky Coin**: gain 10 extra gold from each fight.
- From Milestone 10 (§5.7): **Ember Charm** and **Frost Charm** (+1 to every
  Burn / Weak you apply), **Kiln** (in a Heatwave, +1 energy each turn),
  **Sunlit Lantern** (in Clear skies, draw 1 more card each turn), **Belt
  Pouch** (carry 1 more potion; comes with one), **Hearty Stew** (+10 max HP),
  **Master's Notes** (+1 energy for every three-element brew) and **Golden
  Scale** (shops 20% cheaper, starting with the one you buy it in).
- From §12.13: **Tasting Cup** (each potion you drink draws a card and gives 1
  energy) and **Sky Ladle** (whenever the weather drops an element into your
  cauldron, 4 damage to ALL enemies).

### 5.5 Events

Event spots (❓) appear on the map from floor 2. Each run shows the events
in a random order without repeats. Every event has 2–3 choices, and a choice
you can't take says why (not enough gold or HP, a full potion belt…):
- **Abandoned Cauldron**: drink it (heal 15), study the residue (learn 2
  recipes for your Grimoire), or bottle it (a random potion).
- **Lightning-Struck Oak**: carve a charm (infuse a card with ⚡ Spark, which
  rest sites can't do) or take the heartwood (+5 max HP).
- **Weather Shrine**: pray for calm (remove a weather card from your sky) or
  leave an offering (25 gold: choose 1 of 3 weather cards to add).
- **Storm Chaser**: chase the storm (fight an elite for its relic) or buy
  their gear (80 gold: a random relic).
- **Frozen Traveler**: thaw them (lose 8 HP, gain a relic) or take the pack
  (45 gold).
- **Wandering Alchemist**: trade a card (it becomes a random card) or buy a
  lesson (30 gold: learn 3 recipes).

From Milestone 10 some events only happen in certain acts, so each act has
6–10 to draw from:
- **Old Observatory** (every act): study the sky (learn 3 recipes) or chart
  a new course (choose 1 of 3 weather cards to add, for free).
- **Frozen Lake** (Act 2): break the ice (lose 7 HP: choose 1 of 3 rare
  cards) or chill a card (infuse it with ❄️ Frost).
- **Lightning Forge** (Acts 2–3): melt down a card (remove it from the deck)
  or work the bellows (lose 6 HP, gain 60 gold).
- **Sky Merchant** (Acts 2–3): buy a rare card (70 gold: choose 1 of 3) or a
  potion (20 gold).
- **Storm Altar** (Act 3): offer your strength (lose 8 max HP: a random
  relic) or pray for calm (heal 25).

### 5.6 Acts 2 and 3 (Milestone 10)

A run is **three acts**, each a map of 10 floors and a boss. Three acts keep a
run to one sitting on a phone (about 40–60 minutes) while leaving room for a
deck to grow and change, like most games of this kind. Beating an act's boss
gives gold and a card, then **one of three boss relics**, and you **heal fully**
before the next act's map. Floors count on across acts (Act 2 starts at floor
12). Beating the Act 3 boss wins the run.

New enemy moves: **many-hit attacks** (e.g. 4×3, so Weak and Block matter per
hit), **self-healing**, and **shatter**, which deals 3 times its damage to
Block (until §12.47 it broke all your Block before the hit).

**Act 2: the Frostpeaks** (snow and storm). Snow keeps everyone's Block, and
here the cold enemies *shatter* yours: in Snow their walls of ice pile up while
yours crack, so changing the weather matters.

| Enemy | HP | What it does |
|-------|----|--------------|
| **Ice Bat** | 20 | Comes in pairs; Swoop hits twice, harder while you're Out; Weathered (Snow) |
| **Frost Mammoth** | 54 | Calls Snow; Trample shatters your Block |
| **Sleet Sprite** | 33 | Brews Ice Lance at you every other turn |
| **Thunder Ram** | 54 | Charges harder in Storm; Weathered (Storm) |
| **Storm Eel** | 44 | Two-hit Jolts, adds a Storm to your sky, discharges harder in Storm |

Elites: **Glacier Titan** (105 HP: walls itself in Snow, shattering Crush),
**Rime Witch** (90 HP: a three-slot cauldron of Blizzard, Ice Lance and
Permafrost, steals, shattering Ice Shards), **Thunder Owl** (124 HP: a Storm
hunter with a three-hit flurry). Boss: the **Frost Wyrm** (158 HP): Snow is its
fortress; it shatters, hibernates to heal, and turns savage below half HP.

**Act 3: the Sky Citadel** (heat, lightning, many-hit attacks).

| Enemy | HP | What it does |
|-------|----|--------------|
| **Lava Lizard** | 53 | Burns you, basks in a Heatwave; Weathered (Heatwave) |
| **Storm Elemental** | 63 | Three-hit Whirl, adds two Squalls to your sky, lashes harder in Storm |
| **Brass Automaton** | 70 | Heavy Pistons and Plating; brews Plasma Bolt at you |
| **Ember Wraith** | 42 | Weak and Burn; Sheltered (a ghost: the weather passes through it) |
| **Cloud Shark** | 56 | Hunter: strikes from above while you're Out; three-hit Frenzy |

Elites: **Magma Colossus** (150 HP: Heatwave, Heat Domes, lava), **Tempest
Djinn** (140 HP: Storm and three-hit gusts), **Grand Alchemist** (133 HP:
brews Thunderhead and Heat Haze, steals, heals itself). Final boss: the
**Heart of the Storm** (196 HP): Weathered to Storm, Heatwave and Snow; a
four-hit lightning barrage, its own cauldron, and a harder second half.

**Boss relics** (one of three after the Act 1 and Act 2 bosses; the energy ones
have a catch):
- **Storm Vow**: +1 energy each turn; you can never take cover.
- **Sky Anchor**: +1 energy every other turn; the weather no longer changes on
  its own.
- **Philosopher's Stone**: +1 energy each turn; draw 1 card less each turn.
- **Grand Grimoire**: whenever you brew, draw a card and gain 1 Block.
- **Bottomless Flask**: carry 2 more potions; start each fight with a random potion.
- **Thunder Drum**: one of the weathers before each fight is always a Storm; in a Storm, +1 energy each turn and
  lightning only hits enemies.

Part 2 of Milestone 10 added rare cards, relics, recipes, potions and events
(§5.7).

### 5.7 Rare cards, relics, potions and events (Milestone 10, part 2)

- **Rarity.** Cards are common or **rare** (a gold edge and a ★). Each card
  in a reward can be rare: 8% after normal fights in Act 1, 14% in Act 2 and
  20% in Act 3, and 25% / 30% / 35% after elites. After an act's boss all
  three cards are rare. Every shop sells two common cards and one rare
  (70–85 gold), and the Frozen Lake and Sky Merchant offer a choice of three.
- **Lasting cards.** Some rares are *Lasting* (three at first, now eight): once played they leave the
  fight, and their effect stays until it ends. They show as small badges next
  to your name in the fight (tap one to read it), and more copies stack.
  - **Conductor** (1 energy): whenever the weather changes, 8 damage to ALL
    enemies.
  - **Steady Hands** (1): every brew also gives 4 Block.
  - **Sky Harvest** (1): gain 6 Block; from then on, out in the open, you catch the weather's element
    twice each turn.
  - **Thunderhead** (0): ending a turn in Storm, each energy you have left deals 12 to ALL.
  - **Hearth** (0): attack cards deal 8 more to burning enemies, in any weather.
- **The other rares**: *Perfect Brew* (1: brew, and it works twice),
  *Lightning Storm* (2: Storm, 18 to ALL, add ⚡⚡), *Sunbreak* (0: Clear, +1 energy),
  *Hoarfrost* (1: gain 4 Block, then double your Block, add ❄️) and *Avalanche* (1: damage equal to your
  Block), which reward piling up Block in Snow.
- **Recipes**: *Overcharge* (⚡⚡: +2 energy), *Ice Storm* (❄️❄️: 2 Weak to
  ALL, 5 Block), *Frozen Lightning* (⚡❄️: 15 lightning damage), *Volcano*
  (🔥🔥🪨: 12 fire and 3 Burn to ALL), *Glacier* (❄️🪨🪨: Snow, 18 Block) and
  *Tincture* (💧🪨🌬️: 12 Block, draw 2). Each comes with its Flask and Essence.
  Catching the same weather twice (Sky Harvest) now always brews something:
  Rain makes Tonic, Storm Overcharge, Heatwave Fireball and Snow Ice Storm.
- **Potions by act**: potions found after fights, sold in shops and given by
  events are two-base-element brews in Act 1; from Act 2 also brews with ⚡ or
  ❄️, and in Act 3 also three-element brews.
- **Relics and events**: 8 relics (§5.4) and 5 events, most of them for the
  later acts (§5.5). Two new kinds of event choice: remove a card from your
  deck, and choose one of three rare cards.

| | In the game now |
|---|---|
| Cards | 67 made by hand (14 rare, 8 of them Lasting), plus 54 distilled |
| Recipes | 27 |
| Relics | 25, plus 6 boss relics and the starting relic |
| Events | 11 (6 to 10 in each act) |
| Enemies | 20 normal enemies, 9 elites and 3 bosses over three acts |

### 5.8 Weather levels and records (Milestone 10, part 3)

A reason to climb again after winning: four **ladders** of harder rules, one
for each weather. Each has its own level, and a run can use **any mix** (Storm
3 with Snow 1). A level keeps the rules below it on its ladder and adds one.
The rules are in `src/data/levels.ts`:

| Level | ⛈️ Storm: enemies, recovery | 🌧️ Rain: supplies | ☀️ Heatwave: your body | 🌨️ Snow: your cards |
|---|---|---|---|---|
| 1 | Elites +15% HP | Fights give 35% less gold | 5 less max HP | Enemies start with 5 Block |
| 2 | Start with 30 less gold | Potions drop 75% less often | Start the run missing 10 HP | Rare cards 50% less often in rewards |
| 3 | Normal enemies +15% HP | Catch no element on turn 1 | The first Block you gain each turn is 1 less | Play at most 5 cards a turn |
| 4 | Resting heals 25%, not 30% | Burn on enemies wears off 1 faster | Start fights with 1 Burn | Draw 1 card fewer on turn 1 |
| 5 | Shops charge 20% more | Enemies recover 1 HP each turn | 1 less energy on turn 1 | 1 card fewer in card rewards |
| 6 | Bosses +10% HP | Shops sell 1 relic fewer | Start fights with 1 Weak | Elites and bosses start with 10 more Block |
| 7 | From Act 2, enemy hits deal 1 more | Beating an act's boss washes away your gold and potions | Beating an act's boss costs 4 max HP | 1 Slush card (which does nothing) joins every fight |
| 8 | Recover only 70% of your missing HP between acts | Carry 1 potion fewer | Enemies give you 1 more Burn or Weak each time | From Act 2, enemies gain 1 Block each turn |
| 9 | Elites and bosses deal 1 more damage per hit | From Act 2, your brews deal 5 less damage | Lose 1 HP at the start of each fight | Start with 1 more Strike |
| 10 | Each elite or boss attack costs at least 1 HP, even when blocked | 1 distill fewer in each act | Another 5 less max HP | 1 more Slush card joins every fight |

- **No clashes**: every rule changes its own number, so no rule replaces or
  multiplies another, whatever the mix.
- **The top levels** (6–10) are for strong play. The ones that wear you down
  the most wait for Act 2 (Rain 7 and 9, Snow 8) or for elites and bosses
  (Storm 10, Snow 6), so a mix isn't lost in the first act.
- **In every weather**: the ladders are named after weathers for what they wear down, but no rule asks for one.
  Rules for one weather only said to stay out of it (§12.35, §12.36).
- **Plain rules**: nothing that comes round every few turns, and next to nothing that waits for something to happen
  (a reshuffle, new weather). There is nothing to keep track of, and long fights aren't punished more than short ones (§12.39).
- **Rain 7** leaves what the boss itself gives you; spend the rest at a shop, or
  drink it in the boss fight. **Rain 9** doesn't touch potions and Flask cards.
- **Slush** costs 1 and does nothing, but playing it takes it out of the fight. It is only in the fight, never in the
  run's deck.
- **Dodging is allowed**: a weather can be cleared from the sky deck at any level. It
  costs an event and hardly helps (§12.22), so there is no lock any more.
- **In fights**, 📋 next to your name lists every rule.
- **Unlocking**: the first win opens level 1 on every ladder. After that,
  winning on a ladder's highest open level opens its next; one win can open
  levels on several ladders.
- **New run** starts right away until the first win; after that it asks for
  levels and suggests the last run's. On the map, tapping the levels lists the
  rules in force.
- **Records** (from the title screen): runs, wins, the highest level won on
  each ladder, the highest floor, fights won and the latest 8 runs. Abandoned
  runs aren't counted. Records start with this version, so earlier wins don't
  open a level.

### MVP content targets (reached in Milestone 8)

| | Target | In the game |
|---|---|---|
| Cards | ~40 | 40, plus 42 distilled |
| Weathers | 5 | 5 |
| Elements | 4 base, plus Spark and Frost | ✅ |
| Recipes | ~20 | 21 |
| Normal enemies | ~10 | 10 |
| Elites | 3 | 3 |
| Boss | 1 | 1 |
| Relics | ~15 | 15 |
| Events | 6 | 6 |
| Acts | 1 | 1 |

---

## 6. Platforms & Art

### 6.1 Target platforms
1. **Android (APK)**: the main target.
2. **Web browser**: the same build runs on any phone or PC browser. It is also
   the quickest way to share test builds.
3. **iOS**: possible with the same code later. Building for iOS needs a Mac with
   Xcode, and publishing needs a paid Apple developer account.
4. **Desktop (Windows/Mac/Linux)**: optional later, by wrapping the web build
   with Tauri or Electron (e.g. for Steam or itch.io).

### 6.2 Mobile-first design
- **Portrait layout**: enemies and the forecast at the top, the cauldron in the
  middle, the hand at the bottom within reach of your thumb.
- **Touch controls**: tap a card to select it, then tap a target (drag to play
  is optional). Long-press shows details for any card, status effect, weather,
  or recipe.
- Large touch targets (at least 44px), readable text on small screens, and
  support for screen notches (safe areas).
- **No scrolling**: every screen fits between the phone's status bar and
  navigation bar. A fight is exactly that tall; on shorter phones the enemies,
  cards, cauldron and gaps shrink smoothly (full size from 760px of height,
  compact at 600px), and a long fight message scrolls inside its own area. The
  map stretches or squeezes its floors to fill the screen. A shop is exactly
  the phone's height too: its two buttons share a row, and if its relics,
  potion and weather card ever need more room than a small phone has, that list
  scrolls. (Checked from 360×600 to 412×800 in every language, including the
  shop with the longest texts each language has.)
- **Auto-save** after every action, because the phone may close the app at any
  time. Leaving mid-fight and coming back must work.
- Runs in 20–40 minutes, and a single fight takes a few minutes.

### 6.3 Art style: minimal (for now)
- Flat shapes, one icon set, and a limited color palette. No character art yet.
- Each element and weather has a color and an icon (e.g. Fire = orange 🔥),
  so the game can be read at a glance.
- Weather appears as a background color tint plus simple particles (rain lines,
  snow dots, a lightning flash).
- Cards are text plus an icon in a colored frame by type.
- Colors and icons come from a single theme file (`src/ui/theme.ts`).
- **Pictures**: every enemy and every card has its own, drawn in code as flat
  SVG shapes without outlines (`src/ui/art`), so there are no image files and
  they are sharp at any size. Cards share parts (the same flame, drop, bolt,
  cloud and cauldron), and a Flask or Essence is drawn from its recipe's
  elements. A test fails when a new enemy or card has no picture. Elements,
  weathers, relics and map spots keep their emoji: those are also written
  inside texts, where a picture can't go.

### 6.4 Languages
- **English** (the default), **Korean**, **Japanese**, **Simplified Chinese**
  and **Spanish**, chosen on the title screen under ⚙️ Settings and saved on
  the device. The page's `lang` tag follows the language (`zh-CN` for
  Chinese), so phones pick the right fonts and line-breaking rules.
- Every text goes through `src/i18n`: `t()` for interface messages (the key
  list is `src/i18n/en.ts`; the type checker makes sure every language has
  every key), and helpers like `cardName()` for game content (English lives in
  `src/data`, the other languages in content tables like
  `src/i18n/ja-content.ts`). Tests check that every table has all the content
  and nothing left over, and that translations use the same `{placeholders}`
  as English (and keep `{damage}` wherever English shows damage).
- Lists, colons and exclamations follow each language too (`、` and `：` in
  Japanese and Chinese, `¡…!` in Spanish), so even text put together in code
  goes through `t()`.
- Korean particles (이/가, 을/를, 은/는, 과/와, 으로/로) are picked to fit the
  word before them, so messages read naturally with any card or enemy name.
  Korean text wraps between words, not inside them.
- Cards are narrow (68px), so card texts are short in every language:
  - Japanese card names wrap between phrases (砂嵐の|フラスコ). Recipe names
    are at most four characters so a Flask's name fits on two lines.
  - Chinese text can wrap between any two characters.
  - Spanish card texts drop the verb from Block when a card does more than
    one thing («Clima: Nieve. 7 de Bloqueo.»). Long recipes have a shorter
    card text for their Flask, as in English.
  - Every card fits at 360×600 in every language (checked in a browser).
- Adding a language means adding its message file and content table, and
  listing them in `src/i18n/index.ts` and `src/i18n/content.ts`.

### 6.5 Feel: sound, vibration and motion (Milestone 9)
- **Sound**: short effects made in code with the Web Audio API (no audio
  files), in keeping with the minimal style: card plays, hits, Block, elements
  dropping in, brewing, thunder, weather changes, coins, victory and defeat.
  Phones only allow sound after the first touch, so audio starts then.
- **Vibration** (Capacitor Haptics; the vibration API in browsers that have
  one), kept for the moments that matter: a real hit (6+ damage in one go,
  stronger from 12), lightning striking you, victory and defeat. Brewing and
  tapping a card you can't play only make a sound (playtest: buzzing was too
  frequent).
- **Weather sky**: one canvas behind the page, tinted in the weather's color,
  with rain streaks, slanted storm rain, snowflakes, rising embers or slow
  motes. A new weather rolls in while the old one fades out, and lightning
  flashes the sky.
- **Motion**: screens fade in, drawn cards slide in from the draw pile, a
  played card (or potion) flies to its target, attacking enemies lunge, and
  elements pop into the cauldron. Round 3 added:
  - **Health bars**: a hit drops the bar and the lost part drains away;
    healing fills it up.
  - **Turns**: at the end of a turn the hand flies to the discard pile before
    the new one is dealt, and "Turn 3" shows across the fight.
  - **Small changes pop in**: new Block, Burn, Weak and enemy intents. The
    energy orb dips when spent and glows when refilled.
  - **Defeated enemies** tip over and fade into a puff of smoke.
  - **The end of a fight**: the result pops in, with sparks for a win; a lost
    fight goes grey.
  - **Run screens**: rewards, shop stock and event choices are dealt in one
    after another. A card you take flies to the deck counter, gold counts up
    or down, healing glows, and a new relic or potion pops into the bar.
  - **Title and taps**: the title's weathers and elements bob gently, and
    everything you can tap gives a little under your finger.
  Shared helpers live in `src/ui/motion.ts`.
- **Settings** can turn sound, vibration and weather effects off (effects off
  also stops the livelier animations: flying cards, falling enemies, banners,
  sparks, pops and counting). Phones set to reduce motion get no particles or
  animations, and looping ones (pulsing, bobbing) play once instead of
  flickering.
- **App icon and splash screen**: lightning from a storm cloud into a bubbling
  cauldron, on the game's night blue. The art is plain shapes in
  `resources/icon.svg`, and the Android icon and splash screen use the same
  shapes as a vector, so they are sharp on every screen.

### 6.6 Learning the game
- **First fight's guide** (`src/ui/guide.ts`): seven short notes light up one
  part of the screen at a time (enemy, hand, energy and HP, weather, Out/Cover,
  cauldron, End turn). Only players without a finished run see it, once; it can
  be skipped, and Settings can bring it back for the next fight.
- **Long press** (`src/ui/hold.ts`, right-click on a computer) explains
  whatever is under the finger: an enemy's next move in words, its traits and
  statuses; a card at full size with the words it uses; you, with your relics;
  the weather, the cauldron, Out/Cover, potions and piles. It works on the map,
  shop and reward screens too. Letting go never also taps the thing.

---

## 7. Technical Plan

### 7.1 Stack
- **TypeScript + Vite**: the game is a web app at its core.
- **Capacitor**: wraps the web app into a native **Android APK** (and an iOS app
  later) from the same code. It also provides access to phone features such as
  vibration, the back button, and file storage for saves.
- Rendering: plain DOM + CSS animations to start. Switch to **PixiJS** later if
  effects need it.
- Tests: **Vitest** for game-logic unit tests.
- **GitHub Actions**:
  - Every push runs tests and builds the web version (deployed to GitHub Pages).
  - An Android job builds an **APK** you can download from the Actions page and
    install on a phone, so no Android Studio is needed to try it.
  - Each new version merged into `main` is published as a **GitHub Release**
    with the APK, tagged `v0.12.0` and so on. Every APK is signed with the same key, so a new
    version installs over the old one and keeps the saves.

### 7.2 Architecture
Keep **game logic separate from rendering** so rules can be tested and
balanced on their own.

```
src/
  core/            # pure game logic, no DOM
    state.ts       # RunState, CombatState
    combat.ts      # turn flow, energy, draw/discard
    effects.ts     # damage, block, status effects (single effect pipeline)
    weather.ts     # WeatherState, fixed schedule, forecast, modifiers
    cauldron.ts    # slots, brew resolution, recipe matching
    events.ts      # event bus: onTurnStart, onWeatherChange, onBrew...
    rng.ts         # seeded RNG (reproducible runs)
  data/            # content as data, not code
    cards.ts  enemies.ts  relics.ts  recipes.ts  weathers.ts
  ui/              # rendering and touch input
    theme.ts       # colors, icons (minimal art lives here)
  main.ts
android/           # generated by Capacitor
tests/
```

Important choices:
- **Effects pipeline**: every card, brew, weather effect, and relic produces
  `Effect` objects (e.g. `{type:'damage', amount:8, target}`). Weather and
  relics act as **modifiers** that hook into the pipeline, so “Rain: Fire −25%”
  is a single rule and not a check scattered across many cards.
- **Recipes as data**: `{ elements: ['fire','water'], result: 'steam' }`,
  matched on a sorted key (`"fire+water"`), so order never matters and adding
  recipes is trivial.
- **Weather countdown**: the turn of the next change (`nextChangeTurn`) plus the
  constant `WEATHER_INTERVAL` (starts at 3); any weather change sets
  `nextChangeTurn` N turns ahead.
- **Seeded RNG**, so bugs and balance problems can be reproduced.
- **Save/load**: the whole game state is serialized after every action (local
  storage on web, device storage on Android). The Grimoire has its own save.

---

## 8. Milestones

| # | Milestone | Deliverable |
|---|-----------|-------------|
| 0 | **Setup** ✅ | Vite + TS project (strict type checks), Vitest, Capacitor Android project, GitHub Actions building the web version **and a downloadable APK** |
| 1 | **Combat core** ✅ | Deck/hand/energy, Strike/Defend, one enemy with intents, win/lose screens, touch controls in portrait layout |
| 2 | **Weather** ✅ | 5 weathers, fixed-interval schedule, forecast UI with countdown, weather modifiers in the effects pipeline, 1 enemy that changes weather |
| 3 | **Brewing** ✅ | Cauldron UI, Element and Brew cards, 10 recipes, Sludge, weather ↔ brew interactions |
| 4 | **Playable fight loop** ✅ | 3–4 enemy types, card rewards after combat, a “sandbox” mode to test cards |
| 5 | **Run structure** ✅ | Branching Act 1 map, rest sites (including Infuse), shop, gold, relics, the Act 1 boss |
| 6 | **Discovery & potions** ✅ | Grimoire (persistent), Bottling, potions, auto-save and resume |
| 7 | **Identity** (A–D done, see §11) | The features that make Stormbrew play differently from *Slay the Spire*: Exposure, enemy cauldrons, the Sky Deck, Distilling |
| 8 | **MVP content & balance** ✅ | MVP content targets reached (§5), events, a balance pass with a computer player and `WEATHER_INTERVAL` tested (§12). Playtesting on real phones is still to do |
| 9 | **Polish** (in progress) | Languages (English, Korean, Japanese, Simplified Chinese and Spanish) ✅. Round 1 ✅: animations, sound, vibration feedback, weather particles, app icon and splash screen (§6.5). Round 2 ✅: every screen fits the phone without scrolling (§6.2), fewer vibrations. Round 3 ✅: more motion (health bars, turns, defeated enemies, results, run screens; §6.5). Round 4 ✅: a guide for the first fight, long-press explanations (§6.6), and pictures for every enemy and card (§6.3). Next rounds follow feedback from playing on a phone |
| 10 | **Expansion** (in progress) | Acts 2–3 with their own enemies, elites and bosses, and boss relics ✅ (§5.6). Rare and Lasting cards, relics, recipes, potions by act and events ✅ (§5.7). Weather levels and records ✅ (§5.8). Later: Fog/Gale/Eclipse, a second character, iOS/desktop builds |

Milestones 1–3 prove the game's core idea. If combat with weather and brewing
is fun in a single fight on a phone, the rest is adding content.

---

## 9. Decisions So Far

| Topic | Decision |
|-------|----------|
| Platforms | Android APK first, plus web; iOS/desktop later if possible |
| Engine | TypeScript + Vite, wrapped with Capacitor for mobile |
| Art | Minimal for now (shapes, icons, color) |
| Recipe order | Does not matter |
| Weather timing | Each weather lasts a fixed 3 turns (weather cards can last 2 or 5), never random; weather that a card or enemy brings in between gets at least 2 turns, but doesn't restart the count (§12.27). 2 and 4 were tested too (§12) |
| Brewing location | Only inside fights; potions come from Bottling, rewards, and shops |
| Weather ↔ brewing | Exposure: out in the open, the weather drops its element (Rain → Water, Storm → Spark, Heatwave → Fire, Snow → Frost) into your cauldron each turn |
| Identity | Built A (Exposure), B (enemy cauldrons), C (Sky Deck), D (Distilling: 2 an act and 1 an elite, see §12.20) |
| Sludge | Friendly: a failed brew gives 2 Block |
| Act 1 structure | 10-floor branching map (4 lanes, paths never cross): fights, elites, events, rest sites, shops, then the boss. HP carries over (no free heal); rest sites heal 30%, Infuse or tune a card |
| Difficulty | A strong computer player wins about 60% of runs and random play never wins (§12). Healing brews are small (Tonic heals 2, Thaw 3, Downpour 3) and capped at 8 HP a fight, so fights can't be dragged out to heal |
| Rewards | Fights: 12–18 gold + pick 1 of 3 cards; elites: 28–35 gold + a relic + a card. Now and then a card is rare, more often after elites and in later acts; after an act's boss all three are (§5.7). Start with 50 gold |
| Shops | 2 common cards (40–55 gold) and 1 rare (70–85), 2 relics (110–140), a potion, a weather card and one card removal (60) per visit |
| Crowded hands | Cards keep their size and overlap instead of shrinking |
| Scope | One character (the Stormbrewer) for the MVP |
| Languages | English (default), Korean, Japanese, Simplified Chinese and Spanish, chosen in Settings (§6.4) |
| Run length | Three acts of 10 floors and a boss; a full heal and a choice of boss relics between acts (§5.6). The player has 80 max HP |
| Releases | Every version is tagged (`vX.Y.Z`) and published as a GitHub Release with the APK; test builds share one signing key so updates keep your progress |
| Sound | Made in code (Web Audio), no audio files; sound, vibration and weather effects each have an on/off setting (§6.5) |

## 10. Open Questions

1. **Difficulty for people**: the numbers were tuned with a computer player
   (§12). Playtesting on phones will show whether the game is too hard or too
   easy for people, and whether 3 turns of weather feels right.
2. **Store release**: sideloaded APK only, or eventually Google Play? (Google
   Play needs a one-time $25 developer account and a signed release build.)
3. **Stir cost**: Stir costs 0, and the Copper Cauldron became "start with an
   element" instead of "first brew free". Revisit during balancing.
4. **Identity**: which of the §11 features to build, and in what order.
5. **Snow** is the strongest weather for the player, because Block stacks up
   for as long as it lasts. Letting only half the Block wear off made little
   difference in the balance runs, so the simple rule stays; watch it in playtests.

---

## 11. Making Stormbrew Its Own Game

### 11.1 What is still *Slay the Spire*

Playtesting shows the core still feels like *Slay the Spire*: every turn is
"spend 3 energy on 5 cards, read the enemy's intent, end turn", and the run is
"pick 1 of 3 cards, walk a node map, rest or shop, beat the boss". Weather and
brewing are real, but they sit **on top of** that loop as modifiers instead of
**changing** it. The player's decisions each turn are almost the same as in
*Slay the Spire*; the cauldron is a side pocket.

The fix is not more content. It is a few rules that change *what the player
decides*, and they should all come from the two pillars: **the sky** and **the
cauldron**.

### 11.2 Proposed features

Each one is rated for how much it changes the game (impact) and how much work
it is (cost).

**A. Exposure: stand in the open or take cover** (impact: high, cost: small)
- Every turn you choose **Out** or **Under cover** (a toggle next to End turn).
- **Out**: the weather's element **falls into your cauldron** at the start of
  your turn (Rain drops 💧, Storm drops ⚡…) and you take the weather's harm
  (lightning, Burn). **Under cover**: safe from the weather, but no free element.
- Enemies have fixed positions too: flying enemies are always Out, burrowing
  ones always under cover, so the weather hits them differently.
- This replaces today's "every brew gets the weather's element for free" with a
  real choice made every turn, which *Slay the Spire* has nothing like.

**B. Enemies brew too** (impact: high, cost: medium)
- Some enemies have their own small cauldron on screen. Their intent shows the
  elements they are collecting; when it fills, their brew goes off (e.g. a
  Frost Golem brewing *Permafrost*).
- You can interfere: cards and brews that **steal** an element from an enemy
  cauldron into yours, or **spoil** it by adding a wrong element (their
  Fireball becomes Sludge).
- Fights become a race and a puzzle over *the same elements*, not just
  "block the attack intent".

**C. The Sky Deck: build your weather** (impact: high, cost: medium)
- The forecast is drawn from a second, small deck of **weather cards** that you
  build during the run, alongside your normal deck. You start with Clear, Rain,
  Storm, Heatwave and Snow.
- Rewards and shops sometimes offer weather cards (e.g. *Monsoon*: Rain for 5
  turns; *Dry Storm*: Storm whose lightning only hits enemies; *Aurora*: every
  brew gets one extra element). You can also **remove** weathers you don't want.
- Enemies and bosses **shuffle their weather into your sky** (the Storm Caller
  adds two Storms). Cards like *Read the Sky* look at and reorder the next
  weathers.
- Two decks to build (your hand and your sky) that have to work together: a
  deckbuilder idea of its own.

**D. Distilling: your deck grows from your brews** (impact: medium-high, cost: medium)
- After a fight, each recipe you brewed in it can be **distilled into a card**
  (e.g. brewing Magma unlocks a *Magma Flask* card). You choose one to add to
  the deck.
- The random "pick 1 of 3" card reward mostly goes away (shops still sell
  cards). Your deck becomes a record of what you learned to brew, and the
  Grimoire turns into deckbuilding, not just a list.
- Brewing still happens only in fights, as decided earlier.

**E. The storm front on the map** (impact: medium, cost: medium-large)
- A storm front moves up the map one row each time you move. Spots it covers
  become Storm fights with better rewards, and rest sites inside it are closed.
- You choose between racing ahead of the storm and diving into it for loot:
  the map itself becomes about weather, instead of a static node map.

**F. Elements replace energy** (impact: very high, cost: large; a bold option)
- No energy: cards cost elements from the cauldron, and the weather and Gather
  cards refill it. Brewing and playing cards become one system.
- This would make Stormbrew the least like *Slay the Spire*, but it means
  redesigning every card and rebalancing everything, so it should only be
  tried after A–D, as a separate experiment.

### 11.3 What was built (Identity milestone)

- **A. Exposure**: an Out/Cover toggle next to End turn. Out, you catch the
  weather's element each turn (it spills if the cauldron is full) but
  lightning and Heatwave Burn can reach you; under cover you're safe and catch
  nothing. Sheltered enemies (the Drizzle Slime) are never hit by the weather.
- **B. Enemy cauldrons**: the Mire Witch (Fireball, then Tonic), the Frost Golem
  (Permafrost) and the boss (brews what it steals from you) fill their own
  cauldrons; intents show an incoming brew's damage. *Pilfer* steals an element
  from an enemy's cauldron, *Curdle* spoils their next
  brew. Watching an enemy brew teaches you the recipe.
- **C. The Sky Deck**: the forecast is drawn from your weather cards. You start
  with one of each basic weather; shops sell more (Monsoon, Squall, Heat Dome,
  Deep Freeze, Calm, or basics), each fight offers two weathers to **start** in (§12.36),
  the Storm Caller shuffles Storms into your sky, and *Scatter Clouds* replaces
  the next forecast. (Special weathers like Dry Storm or Aurora are for later.)
- **D. Distilling**: every recipe brewed in a fight (by you or an enemy) can be
  offered as a card afterwards, in one of two forms picked at random: a
  **Flask** (the brew as a card) or an **Essence** (adds the recipe's elements
  to your cauldron). (Since §12.20 this costs one of a few **distills** and no longer
  takes the place of random reward cards; the rules below are the first version.) Both are generated from the recipe list: 2-element recipes
  cost 1, 3-element ones cost 2. To protect diversity:
  - Up to 2 of the 3 reward choices are distilled; **at least 1 is always a
    random card** from the normal pool.
  - A recipe already distilled into your deck is offered again with only a
    **25% chance** (no hard limit), so decks branch out instead of stacking one brew.
  - Enemy brews count, so different enemies lead to different options.
  - A simulation (60 auto-played runs, random reward picks) checks it: with
    distilling, distinct cards per card added went from 0.87 to 0.97, the
    similarity between two runs' decks from 0.14 to 0.06, and the number of
    different cards seen across runs from 22 to 61. A test fails if distilling
    ever makes decks less varied than random rewards alone. (After Milestone
    8's tougher enemies the random player dies sooner and adds fewer cards;
    the same measure now gives 0.98 → 0.99, 0.034 → 0.034 and 38 → 55
    different cards, and the test still passes.)
- Not built yet: **E (storm front)**, **F (elements as energy)**.

### 11.4 Recommendation

Build **A (Exposure)** first. It is small, it changes every turn, and it turns
the existing weather-element rule into a decision. Then **B (enemy
cauldrons)** and **C (the Sky Deck)**, which make the two pillars interact
with the enemies and the run. Then decide on **D (Distilling)** to replace
card rewards. Keep **E** for when the map needs more depth, and treat **F** as
a later experiment. Balancing (the old Milestone 7) should wait until these
are in, since they change the numbers.

---

## 12. Balance (Milestones 8 and 10)

### 12.1 How it was measured

Balancing by hand needs many runs, so the game plays itself:
- A **computer player** (`tests/helpers/smartplay.ts`) tries every card it can
  play, plays out the rest of the round on a copy of the fight, and picks what
  leaves it best off (its HP, the enemies' HP, Burn, Weak, what is in the
  cauldron…). It chooses Out or Cover the same way, rests when hurt, takes
  elites when healthy, and picks the best-looking card reward. It doesn't know
  where lightning will strike. It plays about as well as a strong player.
- **`npm run balance`** plays 200 runs with it and prints a report: win rate,
  where runs end, HP lost in each kind of fight, and how the weather behaved.
  It also plays 200 runs of random cards and random rewards, as a floor.
- A test (`tests/balance.test.ts`) plays 20 runs of each and fails if the
  computer player wins less than 20% or more than 80% of the three-act runs,
  or random play wins more than 5%, so later changes can't break the balance
  by accident.
- 200 runs can easily be 5 points off, so comparing two versions takes a
  thousand or more: `RUNS=1000 SEED=1001 npm run balance` plays more runs
  from another starting seed.

### 12.2 Targets and results

Before the balance pass the computer player won **100%** of runs, losing about
3 HP a fight: enemies hit too softly for a player who blocks well, and healing
brews let slow fights end with *more* HP than they started. The targets: a
strong player wins about 60%, random play never wins, easy fights cost a
few HP, hard fights about 10, elites about 20–30 and the boss about 35.

| | Before | After |
|---|---|---|
| Computer player wins | 100% | **59%** |
| Random play wins | – | **0%** |
| HP lost per fight | 2.5 | 12.4 |
| Easy fights (floors 1–3) | 0–2 HP | 1–9 HP |
| Hard fights | 0–5 HP | 4–14 HP |
| Elites | 2–10 HP | 20–28 HP |
| Boss | 6 HP, always won | 36 HP, won 72% of the time |

About half of the lost runs end at the boss, and most of the rest on floors 5–9.

What changed:
- Enemies hit harder (about 1.2–1.6×) and have a little more HP; elites and
  the boss more than the rest (see §5.3 for the numbers).
- Healing brews heal less: Tonic 5 → 2 (Block 5 → 7), Thaw 6 → 3, Downpour
  4 → 3 (Block 6 → 7).
- The **Frost Golem** no longer calls Snow: Snow kept the *player's* Block too,
  so the Golem could never hurt anyone. It now brews Ice Lance at you as well
  as Permafrost for itself.
- The **Snow Wolf** doesn't call Snow either; it hunts better in Snow when the
  sky brings it.
- Two-enemy fights pair a strong enemy with a weak one (a Drizzle Slime or a
  Spark Wisp), because two strong enemies together were much harder than
  anything else on the same floor.

### 12.3 The weather interval

The same 200 runs with every basic weather lasting 2, 3 or 4 turns:

| Interval | Won | Weathers seen per fight | Changes on schedule per fight |
|---|---|---|---|
| 2 turns | 59% | 3.4 | 1.9 |
| **3 turns** | 62% | 2.5 | 0.8 |
| 4 turns | 61% | 2.3 | 0.4 |

(Weathers are counted in fights before the boss, which changes the weather
every round anyway. These runs came before the last few enemy changes, so
their win rates are a little higher than the final 59%.)

Difficulty barely moves, so the interval is about feel. **3 turns stays**: the
sky changes in most fights and you see two or three weathers, but each one
lasts long enough to plan around and to play Attuned cards in it. At 2 the
weather flips almost every other turn; at 4 the schedule hardly matters,
because cards and enemies change the weather first.

### 12.4 What the numbers can't tell

A computer player can't say whether something is fun, readable or fair, and
people play differently (they'll lose more HP but may spot tricks it misses).
The next step is playtesting on real phones. If the game feels too hard, the
easiest levers are enemy damage in `src/data/enemies.ts`, the rest-site heal
(`REST_HEAL`) and gold rewards.

### 12.5 Three acts (Milestone 10)

With three acts, Act 1 is no longer the whole run, so it got a little easier
(Eye of the Storm 170 → 150 HP, Storm Roc 110 → 100 HP) and the player's max
HP went from 75 to 80. Acts 2 and 3 were tuned the same way as §12.1, with the
heuristic player playing whole runs (200 runs, `npm run balance`):

| | Result |
|---|---|
| Runs won by the heuristic player | 38% (random play: 0%) |
| Runs that clear Act 1 / Act 2 / Act 3 | 77% / 75% of those / 66% of those |
| Boss fights won | Eye of the Storm 88%, Frost Wyrm 90%, Heart of the Storm 80% |
| HP lost to each boss | about 28 / 38 / 38 |
| Elites | 87–100% won, 9–29 HP lost |
| Hardest normal fights | 91–94% won (Automaton + Wraith, Lava Lizard + Wraith, Sleet Sprites) |

Two lessons from the tuning:
- Enemies that call **Snow** made fights *easier*, because Snow keeps the
  player's Block too (the Frost Golem lost its Snow move for the same reason
  in §12.2). Act 2's cold enemies now **shatter** your Block, so Snow favours
  them instead. The first shatter hits were too strong (the Frost Wyrm won
  79% of fights *against* the player), so shattering attacks hit lighter (changed in §12.47).
- Two-enemy fights in Act 3 were the biggest killers (about 40% lost at
  first); lower Burn and Weak on the Ember Wraith and a little less HP fixed
  them.

The boss relics are close to each other: runs with the Philosopher's Stone won
63%, the Grand Grimoire, Sky Anchor and Bottomless Flask 55–56%, the Storm
Vow 46%.

### 12.6 Rare cards and more content (Milestone 10, part 2)

New content should add choices, not make runs easier or harder by accident.
Measuring that took more runs than before: the first 200-run report said the
heuristic player's wins fell from 38% to 28%, so both versions were played on
the same 2,000 seeds, and each new part was switched off, and on, by itself
(1,000 runs each).

| | Runs won |
|---|---|
| Before part 2 (v0.14.0), 2,000 runs | about 35% |
| Part 2, first version, 1,000 runs | about 29% |
| Part 2, tuned, 2,000 runs | about 32% (Act 1 cleared 75%, Act 2 52%) |

What each part did, switched on alone (1,000 runs, about ±2 points):
- **Rare cards** help the most (+4.5 points), mostly for Act 3: a deck with a
  rare in it is stronger for the rest of the run.
- The new **three-element recipes** cost 4 points and made Act 1 harder,
  where nothing else changed much. The biggest recipe always wins, so common
  cauldrons like 💧🪨🌬️ and 🔥🔥🪨 now made Tincture or Volcano *instead of* a
  two-element brew plus a kept element, and the first versions were weaker
  than that. Stronger versions (Volcano 12 fire and 3 Burn, Glacier 18 Block,
  Tincture 12 Block) are neutral. The two-weather-element recipes changed
  nothing.
- More **relics** and more **common cards** each cost 1–2 points: with bigger
  pools, the strongest old relics and cards come up less often. That is the
  price of variety; rares a little more often (8/14/20% by act), a potion
  with the Belt Pouch and small buffs to the weaker new commons make up most
  of it.
- The new **events** and **potions by act** changed nothing measurable.

The standard 200-run report after tuning: 33% of runs won (random play 0%);
the bosses are won 92% (Eye of the Storm), 84% (Frost Wyrm) and 82% (Heart of
the Storm) of the time. The Conductor and Sunbreak are the rares the
heuristic player takes most; Hoarfrost and Avalanche the least, since it
doesn't plan around Snow and Block. How strong the Lasting cards feel is a
question for playtesting.

### 12.7 Weather levels (Milestone 10, part 3)

The heuristic player's wins with one ladder raised (Storm: 600 runs each,
about ±4 points; the others 300 runs, about ±5; Rain 5 600 runs). Heatwave 4
was measured before its level 3 rule changed:

| Level | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|---|
| Storm | 33% | – | 28% | 24% | 18% | 16% | 14% | 8% | 4% |
| Rain | 33% | – | – | 26% | – | 21% | | | |
| Heatwave | 33% | – | – | 25% | 21% | 12% | | | |
| Snow | 33% | – | – | 27% | 21% | 15% | | | |

All four at level 1: 25%. All four at their highest: 1 of 300, a challenge for people who plan better than the heuristic
player does.

What the tuning changed:
- Storm 7 first added its damage in every act. That dropped it from 14% to 5%
  in one step, so it starts in Act 2.
- Heatwave 4 started fights with 2 Burn, which dropped it from 26% to 8%; 1
  Burn is enough.
- Rain 3 let enemies recover 2 HP a turn, which dropped it from 33% to 17%;
  that is now Rain 5. Rain 5 gave enemies Block each turn, which felt like the
  same rule twice; the small cauldron replaced it, as the milder Rain 3.
- Heatwave 3 took away a boss relic choice, which had nothing to do with heat;
  now it halves healing.

`STORM=3 SNOW=1 npm run balance` plays any mix (also `RAIN`, `HEATWAVE`).

### 12.8 A stronger computer player

The heuristic player picks one card at a time and looks to the end of the
round. The **expert** (`tests/helpers/expertplay.ts`) is for finding out what
skill can overcome:
- It only uses what a person can see. It imagines four versions of what is
  hidden (the order of the draw pile, the sky after the forecast, where
  lightning strikes) and picks what is best on average. A test shows that the
  real hidden order can't change its choices.
- It searches whole turns for combinations of cards, then plays its best three
  first moves one more turn ahead.
- Its idea of a good position was tuned on 400–600 fights that every version
  played: an enemy's HP is worth half as much as the heuristic player thought,
  and a win is worth no more than the HP left after it. HP lost per fight went
  from 12.9 to 6.5.
- Outside fights (cards, shops, paths) it still decides like the heuristic
  player.

| Runs won | Heuristic | Expert |
|---|---|---|
| No levels | 33% | 82% (200 runs, ±5) |
| Storm 8 | 4% | 55% |
| Rain 5 | 21% | 73% |
| Heatwave 5 | 12% | 80% |
| Snow 5 | 15% | 78% |
| All at their highest | 1 of 300 | 16% |

(The expert's level rows are 96 runs each, about ±9 points, on seeds where it
won 77% without levels.)

What it says about the levels: every one can be beaten by playing well, even
all together. Rain, Heatwave and Snow alone hardly slow the expert down, so
they are hard for average play but not for strong play; only Storm 8 is hard
for both.

`PLAYER=expert npm run balance` plays with it, at about 4 seconds a run (the
heuristic player takes 0.04, now that copying a fight is much faster).

### 12.9 Choosing cards, shops and paths

The **planned** player (`tests/helpers/plannedRun.ts`) also decides everything
outside fights well. Whether a run was won says little about one card, so it
learned from single fights instead:
- A small neural network guesses what a fight will cost (HP lost, and the
  chance of losing) from the deck, relics, potions, sky, weather levels,
  enemies and HP. It was trained on 57,000 fights: about 60% with made-up decks,
  the rest with decks an earlier version of it had built, changed a little at
  random. On
  fights it hadn't seen, it explains 74% of the differences in cost.
- A card, relic, infusion, removal or weather card is worth what it saves in
  the fights still to come. Skipping a card is a choice like any other.
- Paths are searched to the act's boss, weighing what each place gives against
  the danger of dying on the way.

| Runs won | Heuristic | Expert in fights | Planned |
|---|---|---|---|
| No levels | 33% | 79% | 97% |
| Storm 8 | 4% | 55% | 95% |
| Rain 5 | 21% | 73% | 95% |
| Heatwave 5 | 12% | 80% | 96% |
| Snow 5 | 15% | 78% | 98% |
| All at their highest | 1 of 300 | 18% | 70% |

(Planned: 200 runs a row, about ±3 points, ±6 in the last row, on seeds not
used for tuning. The expert's no-level and all-highest rows are on the same
seeds; its other rows are from 12.8.)

What it says about the game:
- Choosing the deck matters as much as playing it: the heuristic player with
  these choices wins 81% without levels.
- Smaller decks win: it skips about 38% of card rewards and ends with 23 cards,
  not 30.
- One ladder at its highest is easy for this player. Harder levels have room.
- It almost always takes Philosopher's Stone (97% of offers) and hardly ever
  Thunder Drum (2%) or Bottomless Flask (10%).
- It likes the flasks and essences of Thaw, Downpour and Tonic most, and never
  took many ordinary cards (Pilfer, Whisk, Forked Lightning, Hoarfrost, ...).
  Part of that can be the fight player not using a card well, so check before
  changing one.

`PLAYER=planned npm run balance` plays with it, at about 2 seconds a run. The
model has to be trained again when content or balance changes
(`tests/training/README.md`, about half an hour).

### 12.10 A balance pass with the planned player

`tests/training/measureContent.ts` plays the same fights with and without a
card (two copies) or boss relic, and compares the HP lost. That doesn't depend
on what the fight model believes. What it found, over 2,496 fights:
- **Healing had no limit in a fight.** The planned player came out of fights
  with 4 HP *more* on average, so ending a fight sooner was bad: most attacks
  were worse than a card that does nothing. Two copies of Deluge (💧💧, a Tonic)
  saved 6.3 HP a fight.
- **The Philosopher's Stone had no real price.** A bigger cauldron collects
  elements you don't want, so one slot less hardly hurt.

What changed:
- Brews and potions heal at most 8 HP a fight.
- Enemies have less HP: Act 1 ×0.8, Act 2 ×0.75, Act 3 ×0.7. Fights are shorter
  and attacks count for more.
- Most attack cards deal more (Ember Bolt 8 → 12, Lightning Storm 10 → 18, ...).
  Kindle also deals 5; Double Boil and Scatter Clouds also draw a card; Catalyst
  costs 0; Boil Over deals 8 per element; Conductor deals 8.
- Boss relics: see §5.6. The Iron Cauldron also gives 2 Block a brew.

| HP saved per fight | Before | After |
|---|---|---|
| Cards, best and worst (without Bottle It) | +6.3 to −5.8 | +1.9 to −1.9 |
| Philosopher's Stone | 8.8 | 1.5 |
| Sky Anchor | 9.4 | 3.0 |
| Storm Vow | 5.1 | 2.6 |
| Grand Grimoire | 1.8 | 2.6 |
| Thunder Drum | −1.3 | 2.8 |
| Bottomless Flask | (not comparable) | 3.8 |

(About ±0.5. Potions made in a fight counted as a cost before and count for
4 HP if kept now, so Bottle It and the Bottomless Flask can't be compared.)

| Runs won | Heuristic (1,000 runs) | Planned (200 runs) |
|---|---|---|
| No levels | 31% (was 33%) | 99% (was 97%) |
| Storm 8 | 2% | 98% |
| Rain 5 | 23% | 98% |
| Heatwave 5 | 10% | 99% |
| Snow 5 | 17% | 98% |
| All at their highest | – | 70% (was 70%) |

The model was trained again for these rules. With every level at its highest it
won 70%, and the old model 76% on the same seeds: too close to tell apart.

Still open: attacks are a little worse than Block, mostly in Act 1; and strong
play wins nearly always unless the ladders are combined, so they need harder
levels.

### 12.11 Ten levels for every weather, and fairer rules

Every ladder now goes to 10. Some of these rules changed again in 12.12; §5.8
has the current ones.

| Runs won | Heuristic (1,000 runs) | Planned (200 runs) |
|---|---|---|
| No levels | 30% | 100% |
| Storm 10 | 2% | 96% |
| Rain 10 | 14% | 99% |
| Heatwave 10 | 5% | 96% |
| Snow 10 | 5% | 96% |
| All at 5 | – | 90% |
| All at 8 | – | 37% |
| All at 9 | – | 9% |
| All at 10 | – | 1.5% (3 of 200) |

(Planned: ±3 points for one ladder, ±7 for the mixes, on seeds not used for
tuning.)

**What was unfair.** The first version of levels 6–10 was measured rule by rule:
the same 1,993 fights with and without each fight rule, and 1,000 runs of the
heuristic player with only that rule. Changed since:

| Rule | What was wrong | Now |
|---|---|---|
| Storm 10, damage through Block | The worst by far: 4.1 HP a fight, 7.3 against bosses, since each hit of a multi-hit attack counted | Once per attack |
| Rain 8, elements wash away | In every weather, so nothing to do about it; average play fell from 30% to 17% with this rule alone | Only in the open in Rain |
| Snow 7, Slush | 2 dead cards that kept coming back: 30% to 20%, and 1 fight in 9 cost 10 HP more | 1 card, gone once played |
| Heatwave 7, Burn that stays | Burn stuck to you even under cover (it cost little) | Only in the open |
| Heatwave 8, exhaustion | 5 HP a boss fight | 1 HP a turn, not 2 |

- Starting fights in Rain was tried for Rain 10 and *helped* the player (28% to
  36% for the heuristic one, from Act 1): the free 💧 is worth more than what
  the rain costs. Catching nothing as the weather changes took its place.
- Longer Rain, Heatwaves and Snow cost nothing on their own (under 0.1 HP a
  fight). They only matter with the other rules of their ladder.
- Alone, a ladder is still easy for strong play: the top levels are for mixes.
- The model was trained again on 61,000 fights with these rules.

### 12.12 Rules that did nothing

Eight rules cost nobody anything, alone or with the rest of their ladder, and
Heatwave 8 had little to do with heat. New ones took their places:

| Level | Was | Now | Heuristic player, only this rule (30% with none) |
|---|---|---|---|
| Rain 3 | Cauldron 1 smaller in Rain | Rain you didn't bring washes out 2 elements | 29% |
| Rain 4 | 1 card fewer in shops | Rain puts out Burn on enemies | 28% |
| Rain 7 | Rain 1 turn longer | No potions in Rain | 31% |
| Heatwave 3 | Healing halved in a Heatwave | 2 less Block in the open | 27% |
| Heatwave 6 | Heatwaves 1 turn longer | Heatwaves don't burn enemies | 29% |
| Heatwave 7 | Burn of 3 or less stays | All Burn stays (in the open) | 29% |
| Heatwave 8 | 1 HP a turn from turn 8 | Each brew in a Heatwave gives 1 Burn | 26% |
| Snow 3 | Keep at most 15 Block | At most 4 cards a turn in Snow | 30% |
| Snow 6 | Snow 1 turn longer | Enemies gain 6 Block when Snow starts | 28% |

(±2 points, so single rows can't be told apart from 30%; whole ladders can.)
They change how a weather is played, and most can be planned around, so some
still cost little: Rain 7, Snow 3 and Heatwave 6 most of all.

To keep mixes from getting harder, some harsh rules are milder: Storm 4 (rest
heals 25%, was 20%), Storm 8 (70% of missing HP between acts, was 50%), Storm 9
(5 HP of healing, was 4) and Snow 8 (1 Block a turn, was 2).

| Runs won | Heuristic (1,000 runs) | Planned (200 runs) |
|---|---|---|
| No levels | 30% | 100% |
| Storm 10 | 4% (was 2%) | 99% (was 96%) |
| Rain 10 | 10% (was 14%) | 94% (was 99%) |
| Heatwave 10 | 5% | 92% (was 96%) |
| Snow 10 | 4% (was 5%) | 95% (was 96%) |
| All at 5 | – | 88% (was 90%) |
| All at 8 | – | 26% (was 37%) |
| All at 9 | – | 15% (was 9%) |
| All at 10 | – | 2.5% (was 1.5%) |

(Planned: ±4 points for one ladder, ±6 for the mixes; new seeds.) At most 3
cards a turn in Snow was tried and made mixes much harder (all at 8: 31% to
19%). The model was trained again on 52,000 fights with these rules.

Still open: attacks are a little worse than Block, mostly in Act 1.

### 12.13 Finishing half-built decks, and what is really weak

Four kinds of deck had pieces but no payoff: Rain, Clear skies, potions, and
catching the sky. Ten cards and two relics fill them (§5.2, §5.4).

**The planned player was unfair to potions.** Its training counted a potion
made during a fight and then drunk as a potion lost, and one kept as nothing.
So it never took Bottle It, Quick Mix or the Bottomless Flask, which are among
the best cards and boss relics when measured. The training now counts how many
potions a fight costs or gains; it takes them, and wins 64% of runs with
everything at 7 (59% before; 200 runs, so this may be chance).

**Kinds of deck.** The same 655 fights with decks built from one kind of card
(5, 9 or 12 of them in Acts 1, 2 and 3) and two of its relics, compared with
random cards. HP saved per fight, ±1 to 2:

| Deck | HP saved | Fights won |
|---|---|---|
| The planned player's own choices | 9.8 | 100% |
| Changing the weather | 9.4 | 99% |
| Potions (new cards) | 9.0 | 96% |
| Rain (new cards) | 6.2 | 99% |
| Brewing often | 6.1 | 96% |
| Weak | 5.6 | 99% |
| Snow and Block | 5.1 | 96% |
| Clear skies (new cards) | 4.1 | 99% |
| Catching the sky (new cards) | 3.2 | 95% |
| Storm | -2.0 | 96% |
| Heatwave and Burn | -3.5 | 96% |
| Stealing from cauldrons | -11.3 | 83% |

Taking a kind's cards whenever they are offered (whole runs, everything at 7,
160 each) changed the runs won by +1 to -6 points, all within chance. But such a
deck ended with only 1 to 4 of its cards out of 22: there are now 51 common
cards, so a deck rarely comes together. This is a bigger obstacle than most
cards being weak.

**Cards nobody takes.** Two copies added to the same deck, HP saved per fight
(±0.5 in the planned player's decks, ±1 to 2 in the card's own kind of deck;
two Defends cost 0.9, two Strikes 1.8):

- **Really weak**: Curdle (-2.0, own deck -3.7), Hold the Sky (-1.2, -2.3),
  Double Boil (-1.6, -1.8), Undertow (-1.5, -1.5), Whisk (-1.3, -1.4), Summon
  Rain (-1.6, -0.7), Heat Shimmer (-1.9, -0.4), Weather Front (-1.9, -0.3).
  Of the new cards, Tidal Wave (own deck -2.8, even after it was made stronger),
  and like it Cloudburst (-1.7).
- **Fine, but passed over**: Raincoat (+0.1, +1.2), Basking (-0.5, +0.8),
  Shift Winds (own deck +1.1), Snowdrift (-0.1, -0.4), Hoarfrost (-0.5, -0.2).
- **Only in its own deck**: Noon Sun (one copy: -1.5, own deck +1.2) and
  Rising Tide (+0.6, +2.9).
- The Philosopher's Stone saves 1.4, the least of the boss relics (the others
  2.4 to 3.8). The Iron Cauldron, Cloud Seed, Alembic, Barometer, Sun Stone,
  Lightning Rod and Ember Charm save nothing that can be measured (±0.2 to 0.5).
  Relics that pay outside fights can't be measured this way.

Winning runs stayed about as hard: planned player with everything at 5, 8, 9 and
10: 82%, 30%, 9% and 1.5%; heuristic player 32.5% with no levels and 4 to 8%
with one ladder at 10.

Still open: Storm, Heatwave and stealing need stronger cards, and decks need a
way to find the cards of their kind.

### 12.14 Fixing the weak cards

The cards 12.13 found weak, and the Storm and Heatwave attacks. HP saved by two
copies in the card's own kind of deck (two Defends cost 0.4 there in Rain, 1.6
when brewing):

| Card | Change | Before | After |
|---|---|---|---|
| Curdle | Costs 0, not 1 | -3.7 | 0.0 |
| Tidal Wave | Costs 1: 6 to ALL and 💧; Rain: 5 more | -2.8 | +0.8 |
| Hold the Sky | 7 Block, not 4 | -2.3 | 0.0 |
| Double Boil | Costs 0, not 1 | -1.8 | +1.1 |
| Cloudburst | Also 4 Block | -1.7 | -0.4 |
| Undertow | Also 2 Block | -1.5 | -0.4 |
| Whisk | Also 2 Block | -1.4 | -1.1 |
| Heat Shimmer | Heatwave: 6 Block, not 2 Burn | -0.4 | +1.2 |
| Weather Front | Costs 0, not 1 | -0.3 | +1.0 |
| Sunstrike | Heatwave: 4 Burn, not 3 | -0.1 | -0.1 |
| Forked Lightning | Storm: 6 to ALL, not 4 | +0.9 | +0.7 |
| Kindle, Call Lightning, Lightning Storm | 2, 1 and 2 more damage | - | +2.7, +0.1, -0.3 |

(±0.4 to 1.7.) Summon Rain is weak too but stays as it was: it is in the starting
deck, and 4 Block on it alone won the heuristic player 10 more runs in 100.

**The first try was too strong.** Bigger numbers on all of them took the
heuristic player from 32.5% to 68% with no levels, though each card looked
only a little better on its own. The ones above are about half that.

| Runs won | Before | After |
|---|---|---|
| Heuristic, no levels | 32.5% | 45% |
| Heuristic, one ladder at 10 | 4-8% | 6-12% |
| Planned, all at 5 | 82% | 94% |
| Planned, all at 8 | 30% | 40% |
| Planned, all at 9 | 9% | 12.5% |
| Planned, all at 10 | 1.5% | 1% |

(1,000 heuristic and 200 to 240 planned runs, ±3 to 6 points.) So low and
middle levels are easier than before, and the top is about the same.

Kinds of deck didn't move much: Storm -1.1, Heatwave -3.6 and stealing -9.3
against random cards. Better single cards aren't enough for them.

**Cards in a run.** A won run without levels shows 59 cards on 20 reward
screens, 33 of them distilled; the planned player takes 16 (10 distilled), buys
1 and ends with 27. With everything at 8 it is 31 cards on 15 screens (Snow 5
takes a choice away), 12 taken, 23 at the end.

Worth watching: Weather Front, Curdle and Double Boil now cost nothing and
draw a card, so a very small deck might play them over and over. No measured
run was won with fewer than 16 cards.

### 12.15 Thief cards as counters, and cards without a concept

**Stealing is no longer a kind of deck.** Pilfer and Curdle are now good against
enemies with a cauldron (nine of them, with the bosses of Acts 1 and 3) and weak
against the rest. A new effect, `againstCauldron`, works only on those enemies.
An empty cauldron counts, because the Eye of the Storm fills its own only by
stealing. Block was tried against extra damage: 5 or 8 more damage helped little.

HP saved a fight by two copies (1,643 fights, 164 of them against brewing bosses):

| | Brewing boss | Brewing enemy | No cauldron |
|---|---|---|---|
| Curdle: 5 Block | 1.2 -> 7.4 | 1.3 -> 4.2 | 0.0 -> 0.0 |
| Pilfer: 6 Block | -2.2 -> 4.2 | -0.9 -> 1.9 | -1.4 -> -1.4 |

**Cards that belong to no concept** have to be worth taking alone (±0.4; Defend is
worth -0.7, Strike -1.8):

| Card | Change | Before | After |
|---|---|---|---|
| Brace | 9 Block, not 8 | 1.1 | 1.5 |
| Earthen Wall | 14 Block, not 12 | 1.1 | 1.3 |
| Gale Force | 7 to ALL, not 6; draws 1 | -0.3 | 0.7 |
| Boil Over | Costs 0, not 1; 10 per element, not 8 | -1.5 | 0.5 |
| Gather Gust | Also 2 Block | -1.0 | 0.1 |
| Thunderclap | 20 damage and 2 Weak, not 18 and 1 | -0.9 | -0.2 |

Stir (0.0) stays: it costs nothing, is in the starting deck and every brewing deck
needs it.

**Pilfer left the starting deck** for a third Strike. With it there the same
changes took the heuristic player from 45% to about 60%; without, to 51.5%.

| Runs won | Before | After |
|---|---|---|
| Heuristic, no levels | 45% | 51.5% |
| Heuristic, one ladder at 10 | 6-12% | 11-18% |
| Planned, all at 5 | 94% | 90% |
| Planned, all at 7 | 71% | 65% |
| Planned, all at 8 | 40% | 33% |
| Planned, all at 9 | 12.5% | 18.5% |
| Planned, all at 10 | 1% | 1.5% |

(±2 to 7 points: the planned player's numbers are the same within the error.)

### 12.16 Storm and Heatwave decks, and free cards that draw

**Free cards.** A card that costs 0 and isn't rare draws only when a condition
holds (a test checks this for every card):

| Card | Draws 1 when |
|---|---|
| Curdle | It spoils a brew (so not again until the enemy has brewed). Its 5 Block too |
| Double Boil | Your cauldron was full |
| Weather Front | Played in Clear |
| Scatter Clouds | Played in Storm |
| Clarity | Played in Clear (draws 3) |

To see if they can go round for ever, random decks with up to six free cards
played nothing but those. With 6 cards in the deck 20.5% never stopped before and
1.5% now; with 10, 3.7% and 0.6%; with 14 or more, 0.1% and none. What is left is
mostly Clarity in Clear. The effect `if` holds the conditions and replaces
`againstCauldron`.

**Storm and Heatwave** had no card that made the deck: they only had attacks, and
attacks alone save little HP. Each has a rare Lasting card now, and both give
Block for what the deck does anyway.

- **Thunderhead** (Storm: 4 Block for each attack): +2.4 in a Storm deck.
- **Hearth** (3 Block for each 🔥 into the cauldron, caught from the sky too): +1.8.
  Tried first and dropped: Burn that doesn't fade (-2.0), 3 Burn to ALL each turn
  in a Heatwave (-2.0) and 4 Block whenever you apply Burn (+1.1).
- Static Charge: 5 Block in Storm. Fan the Flames: 4 Block. Sunstrike and Heat
  Shimmer add 🔥 (-1.2 -> +1.1 and -0.3 -> +1.6 in a Heatwave deck).

| HP saved against random cards | Before | After | In Act 1, 2, 3 |
|---|---|---|---|
| Storm | -1.1 | +2.0 | -1.3, 1.7, 6.3 |
| Heatwave | -3.6 | +1.5 | -2.8, 2.7, 5.5 |

(±0.9; in the same fights Snow 2.5, Clear 2.1, brewing 2.8, Rain 6.6, changing
the weather 8.1.) Both still start slowly: they are weaker than random cards in Act 1.

| Runs won | Before | After |
|---|---|---|
| Heuristic, no levels | 51.5% | 59% |
| Heuristic, one ladder at 10 | 11-18% | 11-19% |
| Planned, all at 5 | 90% | 90.5% |
| Planned, all at 7 | 65% | 59.5% |
| Planned, all at 8 | 33% | 39% |
| Planned, all at 9 | 18.5% | 20% |
| Planned, all at 10 | 1.5% | 4.5% |

(±2 to 7 points.) The planned player takes Fan the Flames 63-93% and Sunstrike
43-79% of the time now, but Thunderhead and Hearth only 0-12%: it rarely has the
deck for them when they turn up. Its Curdle picks fell from 87-98% to 45-62%.

### 12.17 Cards nobody took, and why Lasting cards looked bad

**Distilled cards are taken because they are offered.** 77% of reward screens
without levels show two of them and one other card. Picking at random there would
take 67% distilled cards; the planned player takes 74%. The average distilled card
is worth about as much as the average other card (-0.2 and -0.1), but 15 of the 20
best cards are distilled (and 10 of the 20 worst). The reward odds stay as they are.

**The computer players dragged fights out.** They valued a Lasting card by the HP
the enemies had left, so with several in play hurting an enemy looked like a loss.
With six of them a normal fight took 37.6 turns, not 4.3, and 16 of 60 were lost. The
value is now capped at half of what that HP counts against them: 5.4 turns, none
lost. So **what 12.9 to 12.16 say about Lasting cards is too low** where a deck
has several, and Sky Harvest most of all. `tests/lastingPlay.test.ts` guards this.

**Six cards** that were hardly ever taken and did little even in their own deck. HP saved
there by two copies (one if rare), with the fixed player (892 fights, ±0.4 to 0.6):

| Card | Change | Before | After | Taken without levels |
|---|---|---|---|---|
| Catch the Sky | Costs 0, not 1; 2 Block, no draw | -1.1 | 0.3 | 0% -> 81% |
| Hailstones | Adds ❄️ | -0.6 | 0.4 | 6% -> 61% |
| Frostbite | Adds ❄️ | -0.6 | 0.2 | 1% -> 48% |
| Hoarfrost | 4 Block first; adds ❄️ | -0.5 | 0.6 | 0% -> 48% |
| Sky Harvest | Also 6 Block | -0.8 | 0.1 | 5% -> 37% |
| Scatter Clouds | 4 Block, no draw | -0.3 | 0.1 | 0% -> 10% |

Snow decks went from 2.5 to 4.8 and sky decks from 2.0 to 4.6 against random
cards. Random cards are better too, so Storm (0.2) and Heatwave (0.5) are about
level with them again.

| Runs won | Before | After |
|---|---|---|
| Heuristic, no levels | 59% | 71% |
| Heuristic, one ladder at 10 | 11-19% | 17-32% |
| Planned, all at 5 | 90.5% | 88% |
| Planned, all at 8 | 39% | 35% |
| Planned, all at 9 | 20% | 19.5% |
| Planned, all at 10 | 4.5% | 2.5% |

(±2 to 7 points.) The cards made the difference for the heuristic player: with the
old cards the fixed player wins 59% too. Runs without levels may be easy; the
levels are there for whoever wants more.

Still hardly taken: Noon Sun, Clarity, Basking, Sunbeam, Weather Front and Shift Winds,
which do work in decks built for them, and Hearth.

### 12.18 Storm and Heatwave decks again

After 12.17 both decks were only about level with random cards. Each card was tried
with several changes in its own deck, then whole decks in the same fights. Attacks
alone still save little HP. What helps is Block, or an element for the cauldron, on
the cards the deck plays anyway.

| Card | Change | Taken, no levels | Taken, all at 8 |
|---|---|---|---|
| Call Lightning | Adds ⚡; 10 damage, not 12 | 15% -> 30% | 61% -> 83% |
| Lightning Storm | 8 Block; 16 damage, not 20 | 11% -> 22% | 47% -> 59% |
| Forked Lightning | Storm: 4 Block too | 11% -> 15% | 37% -> 30% |
| Static Shock | Storm: adds ⚡ too | 3% -> 2% | 14% -> 15% |
| Kindle | 3 Block | 21% -> 47% | 39% -> 69% |
| Twin Embers | Heatwave: 6 Block | 15% -> 31% | 35% -> 76% |
| Sunstrike | Heatwave: 4 Block too | 35% -> 43% | 56% -> 59% |
| Ember Bolt | Heatwave: adds 🔥 | 0% -> 12% | 26% -> 37% |

| HP saved against random cards | Before | After | In Act 1, 2, 3 |
|---|---|---|---|
| Storm | +0.2 | +3.2 | 0.0, 2.1, 7.8 |
| Heatwave | +1.5 | +2.9 | -0.4, 3.1, 6.3 |

(959 fights, ±0.8; in the same fights Snow and catching the sky 4.3, Rain 4.8, Clear 0.0.)
The Heatwave deck measured here no longer has Ember Bolt and Gather Ember, two plain
cards that made it look about 1.5 worse than it was (so 0.5 in 12.17).

**Bonuses that need the weather hardly change the difficulty; the others do.** With
Call Lightning at 12 damage, Lightning Storm at 20 and Kindle at 5 Block, the heuristic
player won 79% without levels. Taking back one card at a time, those three made
up most of the rise and the five that need their weather almost none.

**No endless turns.** ⚡⚡ gives 2 energy, so Static Shock could have paid for itself
for ever. Random Storm decks of 6 cards never stopped 0.13% of the time (0.04% before),
and none of 8 or more did. Drawing a card instead of adding ⚡ made it 1.55%.

| Runs won | Before | After |
|---|---|---|
| Heuristic, no levels | 71% | 76.5% |
| Heuristic, Storm / Rain / Heatwave / Snow at 10 | 19 / 32 / 17 / 18% | 27 / 40 / 19 / 23% |
| Planned, all at 5 | 88% | 88% |
| Planned, all at 8 | 35% | 41.5% |
| Planned, all at 9 | 19.5% | 17% |
| Planned, all at 10 | 2.5% | 6% |

(±2 to 7 points.) `tests/balance.test.ts` now lets runs without levels be easy
and checks instead that all four weathers at 10 are nearly out of reach.

Still open: Rain at 10 is the easiest of the four by far (see 12.19); Static Shock, Thunderhead
and Hearth are seldom taken without levels; and a Clear deck is now only level with random cards.

### 12.19 Rain 10 again

The better cards of 12.14 to 12.18 made Rain 10 much easier than the other three:
40% of runs won by the heuristic player, against 19-27%. Going up the ladder one level at a
time, Rain 3, 6, 7 and 9 cost 0 to 4 points each. Rain also ended the
most runs in Act 1 (74% beat its boss) and the fewest later, so the new rules start after it.

| Level | Was | Now |
|---|---|---|
| Rain 7 | No potions in Rain | Beating an act's boss washes away your gold and potions (not the boss's rewards) |
| Rain 9 | Carry 1 potion fewer | From Act 2, your brews deal 5 less damage |

Tried and dropped, on Rain 10 (40-42% before):

- Enemies recovering 3 HP in Rain, not 2: 29%, but only 53% got past Act 1.
- Rules that only work in Rain, from Act 2 (1 less energy or 1 to 3 less damage in the open, more
  healing for enemies, healing when you brew): 0 to 4 points. It rains too seldom.
- Brews dealing 30-50% less: no better than a fixed number.
- No relics from elites: 33%, but then why fight them.
- Only 1 boss relic to choose from *helped* the heuristic player (35% to 44%): it picks badly among three.

| Runs won | Before | After |
|---|---|---|
| Heuristic, Storm / Rain / Heatwave / Snow at 10 | 27 / 40 / 19 / 23% | 27 / 28 / 19 / 23% |
| Planned, Rain at 10 | - | 94.5% |
| Planned, all at 5 | 88% | 92% |
| Planned, all at 8 | 41.5% | 37.5% |
| Planned, all at 9 | 17% | 7.5% |
| Planned, all at 10 | 6% | 1.5% |

(±2 to 7 points.) All four at 9 is now clearly harder. The model was trained again.
Still open: neither player spends its gold or potions because a flood is coming, so Rain 7
may be milder for a person; Rain 3 and 6 still do little.

### 12.20 Distilling as a chance you spend

Up to two of the three reward cards used to be distilled, so few of the made cards were
ever seen: about 3 of each weather's cards a run, too few to build a deck around one.

Now the reward is all random cards, and next to them you may **distill** instead:

- 2 distills every act and 1 for every elite beaten; at most 3 saved up.
- Two of the fight's brews are offered, each as a Flask or an Essence at random.
- A recipe already distilled into the deck isn't offered again.

Measured before building it (planned player, 100 runs without levels, 200 with all at 8):

| | Before | All brews offered | Two offered |
|---|---|---|---|
| Runs with 4+ cards of one concept, no levels | 20% | 55% | 57% |
| The same, all at 8 | 3% | 8% | 18% |
| Cards two runs' decks share, all at 8 | 6.5% | 12.2% | 8.1% |
| Runs with the most distilled card, all at 8 | 32% | 70% (Magma Essence) | 28% |

One distilled card and two random ones did less (47% and 2% of runs with 4+). With 1 distill
an act instead of 2 and all brews offered, wins and concepts were about the same.

It made single ladders 3 to 13 points easier, so Storm 3 (normal enemies +15% HP, was +10%), Rain 1
(35% less gold, was 25%) and Rain 2 (potions 75% less often, was 50%) got harder. Tried and
dropped: enemies recovering 3 HP in Rain (31%, but only 64% got past Act 1, against 81%).

| Runs won | Before | After |
|---|---|---|
| Heuristic, no levels | 76.5% | 82-84% |
| Heuristic, Storm / Rain / Heatwave / Snow at 10 | 27 / 28 / 19 / 23% | 31-34 / 35-37 / 22 / 27% |
| Planned, all at 5 | 92% | 94% |
| Planned, all at 7 | 70% | 74% |
| Planned, all at 8 | 37.5% | 35% |
| Planned, all at 9 | 7.5% | 12.5% |
| Planned, all at 10 | 1.5% | 3% |

(±2 to 10 points; the planned runs are only 96 each, and the model was not trained again.)
The planned player uses a distill when the brew is clearly better than the cards (a fixed
limit) and ends a run with about 2 left, so it may save too much; a person may do better.

**A flaw in the planned player.** It counted Block that lasts (in Snow) without a limit, and
lost those points by winning. So with a big pile of Block in Snow it left the last enemy at
1 HP and let the fight run to its 60-turn end, which counts as a loss. That is now capped
(20 Block). On the same 104 runs with all at 8 it won 37.5% before and 50% after; looking a
turn further ahead (`EXPERT`), 58%. The planned numbers above are from before the
fix; after it, all at 7 / 9 / 10 gave 72 / 12.5 / 8% (104 runs each), so only 8 clearly moved.

### 12.21 The Bog Toad that wouldn't end

With all levels at 8, a Bog Toad alone took the planned player 21.5 turns on average and up to
43. It called Rain (and gained 6 Block) every third turn, so the Rain never ended, and in
Rain it recovers 2 HP a turn (Rain 5) on top of its Mud. Now it croaks every fifth turn, without
Block: 12.4 turns alone, 11.8 with a Drizzle Slime (was 14.5). Less Block or less HP alone,
or brewing something else, did less.

Rain 10 got easier again with it: 41% of runs for the heuristic player (37% on the same seeds
before), against 87% getting past Act 1 (80%).

### 12.22 The weather fights start in, instead of charting the sky

Taking a weather card out of the sky at a rest site was almost never worth it: the planned
player did it in 1% of rests without levels and never with all at 8. Swapping a card for another
weather, or adding the best of three, did no better (4% at most). The reason: fights start in Clear, the
sky's first weather comes on turn 4, and any card or enemy that changes the weather starts
that count again. **81-84% of fights without levels end before the sky brings anything** (62-66% with
all at 8).

So rest sites now set the **weather fights start in**, until another is chosen. A deck built for a
weather loses 2 to 3 HP a fight less that way (all at 8: Storm 2, Rain 5, Snow 6, but Heatwave
2 *more*). In whole runs the planned player chose it in 30% of rests without levels and 17% with all
at 8, and its wins stayed within the error (98 against 100%, 52 against 48.5%, and 12 against 16% with all at 9).
The Thunder Drum's Storm replaces an earlier choice.

The lock on a weather's last card (from level 3) is gone: a player who spent every rest on dodging the
one weather with 10 levels won as often as before, or up to 5 points less.

**Weather cards removed in shops**: tested, not built. Even three cards fewer changed the HP lost in a fight by
less than 1. Free of charge the planned player removed 3 a run without levels and 2 with all at 8, and won
no more (100 against 100%, 51 against 55%).

**Are the weathers balanced?** HP lost a fight in Acts 2 and 3, decks of one weather's cards starting
in that weather (±1 or so):

| | Storm | Heatwave | Rain | Snow | Clear | Random cards, Clear |
|---|---|---|---|---|---|---|
| No levels | 7.2 | 5.5 | 4.7 | 4.1 | 13.6 | 14.9 |
| All at 8 | 21.3 | 30.5 | 26.7 | 22.8 | 33.4 | 46.4 |

And what starting in a weather saves a deck of random cards, against Clear: Snow 2.8, Rain 1.6, Storm 1.4,
Heatwave 0 (all at 8: 4.1 / 2.0 / 2.1 / -8.5). So a Clear deck is much the weakest, Snow is the
weather that suits everyone, and with levels Heatwave is one to stay out of.

One ladder at 10, heuristic player (2000 runs each, ±2): Storm 30%, Rain 40%, Heatwave 25%, Snow 31%. Rain is still the easy one.

### 12.23 A stronger Clear deck

A Clear deck did no better than random cards (12.22): Clear gives no element and its cards added none, so
it hardly brewed, and it had little that hurts.

| Card | Was | Now |
|---|---|---|
| Clear Skies | Clear, 6 Block | also draw 1 |
| Sunbeam | 9 damage, Clear: 6 more | also adds 🔥 |
| Basking | 5 Block, Clear: 1 energy | 8 Block |
| Noon Sun | each turn in Clear, 10 to ALL | 15 to ALL |

HP lost a fight in Acts 2 and 3, same fights: 17.2 before, 10.0 now (Storm deck 8.0, Rain 7.2,
random cards 17.7); all at 8: 32.1 before, 20.9 now (Storm 18.8, Rain 24.0, random 45.3). Each change alone gave
1.5 to 2.4.

Every fight starts in Clear unless another weather is chosen, so these cards must not be the best in any
deck. Two copies (one of a rare) in a deck of random cards saved: Sunbeam 2.3, Clear Skies 0.7, Basking -0.3, Noon
Sun -0.7; Hailstones 4.1, Deluge 3.8 and Sunstrike 2.3 (±0.7).

The heuristic player's wins hardly moved (84.5% without levels; one ladder at 10: Storm 31, Rain 39, Heatwave 23, Snow
31%), nor did the planned player's (all at 8: 53 to 55%). The fight model was not trained again here
(see 12.24), so the planned player still passed these cards over.

### 12.24 Training the planned player again, and why it takes so many attacks

**Training.** The first try, made as before, was worse: 35.5% of runs won with all at 8, against 57% for the old
model on the same seeds. Two reasons:

- The player in the fights now plays better, so only 586 of 57,000 fights were lost (1,644 before), and the
  model learned little about danger. Half of the made-up runs now have every ladder at 5 to 10.
- Luck: the same fights and another starting seed gave 49%. The model is now the average of three networks.

The new model wins 70% with all at 8 on new seeds (old: 57%, 200 runs each, ±6.5), 19% with all at 9 (old: 12.5%, 96
runs, ±7.5, so not certain) and 99% without levels. It takes Sunbeam six times as often (0.24 a deck), Basking in 7% of the
decks that win and Noon Sun never.

**Attacks.** Winning decks with all at 8 have 7.5 attack-role cards of 25 and only 3.6 for defence. What stops the enemies'
damage in Act 3 (14 Block a turn, 83% of the damage stopped):

| Block from | Share |
|---|---|
| Brews (played by drawing elements, also from attacks) | 45% |
| Element, distilled and other cards | 25% |
| Defence cards | 16% |
| Attacks that also give Block | 6% |
| The rest | 8% |

Half of the attacks add an element, so they brew too, and 60% of the enemies are Weak at the end of a turn. Attacks are
39% of the energy spent and 48% of the damage.

The same elite and boss fights (169, Acts 2 and 3, all at 8) with some cards swapped, HP saved (±1.5 to 3.6):

| Swap | HP saved | Fights won | Turns |
|---|---|---|---|
| None | 0 | 100% | 10.9 |
| 2 attacks for defence cards | -5.5 | 95% | 13.5 |
| 4 attacks for defence cards | -14.6 | 78% | 18.5 |
| 2 Defends for attacks | +2.4 | 100% | 9.2 |
| 2 Defends for Brace | +1.8 | 100% | 10.7 |
| 3 Strikes for better attacks | +1.5 | 99% | 10.1 |
| 3 Strikes for Brace | -3.3 | 96% | 12.4 |
| 3 element cards for defence cards | -2.1 | 98% | 11.5 |

In ordinary fights the same swaps are worth nothing either way (2 attacks for defence: +1.0 ±1.3). So long fights are what
attacks shorten, and there every turn saved is one attack less to stop.

### 12.25 Tested, not built: enemies that grow, and a quicker sky

No enemy gets stronger as a fight goes on, and enemies' attacks hardly grow between acts: with all at 8, ordinary
fights meet 9.7, 10.2 and 11.0 damage a turn in Acts 1 to 3, while the player's Block goes from 8.4 to 13.4.

**Growth**, planned player with one-turn search, all at 8, 160 runs on the same seeds (±7.5):

| Rule | Won | HP lost in ordinary fights, Acts 1/2/3 |
|---|---|---|
| Now | 68% | 9.1 / 7.4 / 6.1 |
| Ordinary enemies' attacks +10% in Act 2, +20% in Act 3 | 54% | 9.1 / 9.3 / 9.0 |
| Elites and bosses +2 attack from turn 7, again every 3 turns | 41% | 8.9 / 7.1 / 5.3 |
| The same, only in Acts 2 and 3 | 62.5% | 9.1 / 7.4 / 6.4 |
| That, and +20% in Act 3 | 54% | 9.1 / 7.4 / 9.2 |

In Act 1 the growing Eye of the Storm cost 34 HP instead of 21. Without levels Acts 2 and 3 growing
changed nothing (48 of 48 runs won either way).

Growth in long fights makes Defence cards worse, not better: 2 attacks swapped for them cost 4.6 HP a fight now and 7.9 with
growth; 4 cost 12.2 and 23.3 (205 elite and boss fights).

**Does the weather matter in short fights?** It changes in most fights, but seldom because of the sky:

| Fights where the weather is changed by | The player | An enemy | The sky | Anyone |
|---|---|---|---|---|
| Ordinary, no levels (4 turns) | 55% | 17% | 21% | 72% |
| Ordinary, all at 8 (6 turns) | 54% | 23% | 39% | 81% |
| Elites, all at 8 | 78% | 82% | 15% | 96% |
| Bosses, all at 8 | 86% | 96% | 12% | 98% |

So the forecast and the sky deck are what hardly matters. With the first weather lasting 2 turns the sky comes in 48% of
ordinary fights (all at 8), and with every basic weather lasting 2 turns in 60%, and in 69% of elite fights; runs won: 66% and
60% (now 68%, ±7.5). Cards with a bonus in some weather are rarely played in it: 0.04 to 0.08 a turn.

### 12.26 Stronger attacks in Acts 2 and 3, and a sky that turns every 2 turns

**In the game:** the attacks of ordinary enemies hit 10% harder in Act 2 and 20% harder in Act 3 (rounded; elites, bosses
and what enemies brew are the same). All at 8, 160 runs on the same seeds as 12.25, HP lost in ordinary fights in Acts 1 to 3:
9.1 / 9.0 / 8.6 (before: 9.1 / 7.4 / 6.1), so later acts are no longer easier. Wins: planned player 56% (68%, ±7.5), and 48 of 48
without levels. Heuristic player (1000 runs each, ±2.5 to 3): 73% without levels (84.5% before); one ladder at 10: Storm 20 (31),
Rain 28 (39), Heatwave 16 (23), Snow 20% (31).

**Tested, not built:** weather from the sky lasts 2 turns (long 4, short 1; the first weather too), while cards, brews and
enemies still set it for 3. With the stronger attacks in both:

| Fights where the sky changes the weather | Now | 2 turns |
|---|---|---|
| Ordinary, no levels | 22% | 34% |
| Ordinary, all at 8 | 39% | 48% |
| Elites, all at 8 | 19% | 29% |
| Bosses, all at 8 | 14% | 12% |

Wins stay the same (56 and 57% with all at 8), and decks of one weather lose nothing (within 0.4 HP a fight, 520 fights
each, no levels and all at 8). It helps only a little because the length is not the main reason: every weather that a card or an
enemy brings starts the count again, so the sky's turn keeps moving away.

### 12.27 A sky that keeps its own beat

The sky brings the next weather every 3 turns (or as long as its card says), whoever has changed the weather in between.
Two versions: the beat never moves, or weather that a card, brew or enemy brings still gets at least 2 of your turns, which can
put the sky off by a turn. Same seeds as 12.26.

| Fights where the sky changes the weather | Now | Fixed beat | At least 2 turns |
|---|---|---|---|
| Ordinary, no levels | 22% | 47% | 36% |
| Ordinary, all at 8 | 39% | 63% | 53% |
| Elites, all at 8 | 19% | 80% | 70% |
| Bosses, all at 8 | 14% | 32% | 27% |
| **Won, all at 8** (160 runs, ±7.7) | 56% | 49% | 59% |

HP that decks of one weather save against now (520 fights each; all at 8):

| | Clear | Storm | Rain | Heatwave | Snow |
|---|---|---|---|---|---|
| Fixed beat | -2.4 | -2.0 | -3.6 | +0.3 | -5.6 |
| At least 2 turns | +0.1 | -0.1 | -0.9 | +0.2 | -1.9 |

Without levels every deck stays within 0.7. So the fixed beat costs weather decks too much, while with at least 2 turns only
Snow loses something, and Snow is the best weather to start in (12.22).

**In the game since:** the version with at least 2 turns. *Hold the Sky* gives the weather 3 turns from now, as before, so it is the
one card that stops the sky. Played again with the real rules: 57.5% won with all at 8 (160 runs), the sky changes the weather
in 53% of ordinary fights, 70% of elite and 26% of boss fights. Heuristic player (800 runs each, ±3): 72% without levels; one
ladder at 10: Storm 20, Rain 30, Heatwave 16, Snow 18.5% (12.26: 73; 20, 28, 16, 20).

### 12.28 Defence cards that do something else too

Two copies of a card added to the planned player's decks, all at 8, elite, boss and ordinary fights, HP saved a fight (±1 or so). Cards that
only block were behind those that also brew (Deluge 3.4 to 3.9, Hailstones 2.8 to 3.4):

| Card | Was | Saved | Now | Saves |
|---|---|---|---|---|
| Brace | 9 Block | 1.9 | 8 Block, 1 Weak | 4.0 |
| Earthen Wall | 14 Block, add 🪨 | 2.6 | add 🪨🪨 | 4.1 |
| Raincoat | 6 Block, Rain: 5 more | 0.3 | 5 Block, add 💧, Rain: 4 more | 3.4 |
| Rime | 4 Block, add ❄️ | 1.7 | 6 Block | 3.8 |
| Fog Bank | 7 Block, change the next weather | 0.6 | 6 Block, 1 Weak to ALL, change the next weather | 2.9 |
| Snowdrift | 6 Block, Snow: draw 2 | 0.0 | 8 Block | 1.3 |
| Hold the Sky | 7 Block, stop the sky | 0.5 | also draw 1 | 1.2 |

Snowdrift and Hold the Sky are measured outside the decks they are for. Stronger versions were left out: Raincoat with 6 Block and
💧 saved 5.3, Earthen Wall with 16 Block and 🪨🪨 5.0, and a Snowdrift that adds ❄️ would have replaced Rime.

Wins, before (12.27) and now: planned player all at 8, 57.5 and 66% (160 runs, ±7.5); heuristic player (800 runs, ±3) without levels 72 and
75%, one ladder at 10: Storm 20 and 25, Rain 30 and 34.5, Heatwave 16 and 18, Snow 18.5 and 21%. The fight model hasn't been trained on
these cards, the stronger attacks (12.26) or the sky's beat yet.

### 12.29 The planned player trained on the new rules

99,640 new fights with stronger enemies (12.26), the sky's beat (12.27) and the new Defence cards (12.28); each moment of a played run is
now used for three fights, which gives almost three times as many. Won with all at 8: 69% (old model 57.5%, 400 runs each, ±4.7;
200 of them 74.5 against 58.5% and 200 63 against 56.5%). All at 9: 24.5% (20.5%, 200 runs, ±6, so not certain). 48 of 48 without levels.

Defence cards in the decks at the end of a run with all at 8 (copies a deck, 200 runs, before 12.28 and now): Fog Bank 0.04 and 0.27, Raincoat 0.15 and
0.39, Earthen Wall 0.24 and 0.40, Brace 0.07 and 0.26, Rime 0.20 and 0.33, Hold the Sky 0.07 and 0.12, Snowdrift 0.01 and 0.07.
Winning decks have 4.5 defence-role cards (3.8 before) and still 7.4 attacks.

Taken in fewer than 3 runs of 100: Shift Winds (never), Whisk, Noon Sun, Hearth, Clarity, Catalyst, Perfect Brew, Weather Front, Scatter Clouds,
Ember Bolt, Cloudburst and Double Boil.

### 12.30 The fight model knows the first weather

New inputs: the weather fights start in (or that the sky decides), and how much of the deck does more in it. The planned player now
chooses its first weather at a rest site with the model instead of trying it in short fights (which won no more, 76.5 against 78.5%, and took
over half as long again a run), and values cards for the weather it starts in.

Trained on 142,000 fights, 42,000 more than 12.29, so part of the gain may come from the extra fights. Won with all at 8: 78.5% (12.29's
model 69%, the same 400 runs, ±4). All at 9: 25.5% (24.5%, no real difference). 48 of 48 without levels.

First weather at the end of 200 runs with all at 8, before and now: Clear (not changed, mostly) 78 and 62%, Snow 14 and 28%, Rain 7
and 10%, Storm 2 and 0%, Heatwave never. Decks that start in Snow have 0.84 cards for it (0.33 before), nearly all Frostbite; decks that start in
Rain 0.67 (1.14 before, but only 14 and 20 runs). They won 98% (Snow) and 90% (Rain) against 62% for Clear, which isn't a fair comparison: runs that end early never
got to choose.

### 12.31 The five first weathers compared

The same runs played with each weather as the first one from the first fight on (never changed at a rest site; the Thunder Drum still
replaces it). Won, %:

| Player and levels | Clear | Rain | Storm | Heatwave | Snow |
|---|---|---|---|---|---|
| Planned, all at 8 (400 runs, ±5) | 71 | 87 | 70 | 29 | 90 |
| Heuristic, no levels (800, ±3) | 77 | 91 | 84.5 | 81 | 96 |
| Heuristic, Storm 10 (800, ±3.5) | 28.5 | 52 | 32 | 27 | 64 |
| Heuristic, Rain 10 | 33 | 57 | 41 | 33 | 76 |
| Heuristic, Heatwave 10 | 22 | 51 | 29 | 1 | 61 |
| Heuristic, Snow 10 | 23 | 52 | 34 | 29 | 37 |

- Snow and Rain are far better to start in than the others, for both players. Rain stays ahead even with Rain at 10.
- Heatwave is about as good as Clear, until the Heatwave ladder's rules, most of which only count in a Heatwave, make it a trap. Snow's
  ladder takes back about half of Snow's lead; Rain's and Storm's don't touch their own weather's.
- Storm is a little better than Clear, or no different.
- The planned player wins 97 to 100% with only Storm at 10 whatever the weather, so that says nothing about the weathers.

**What each weather gives and costs.** The same runs again (heuristic player, Storm 10, 1,600 runs, ±3), with one part of the first
weather switched off in turns 1 to 3. What each part adds to the wins, in points:

| | Rain | Storm | Heatwave | Snow |
|---|---|---|---|---|
| Catching its element | +34 | +19 | +13.5 | +36 |
| What else it does for you | none | +5 (lightning hits enemies) | +3 (enemies burn) | +9 (Block stays) |
| What it does to you | fire is weaker (not measured) | −7 (lightning hits you) | −13 (you burn) | not measured |
| All of it, against Clear | +26 | +8 | +4 | +37 |

The two weathers that hurt you also have the weaker elements: even without their harm (+15 and +17) they stay behind Rain and Snow.

### 12.32 Storm and Heatwave pay for their risk

Every weather keeps the same shape (one element, the same number of turns). Changed instead: lightning that hits you gives 1 more energy next
turn; burning enemies hit for 2 less in a Heatwave. Hurting enemies more hardly helps. HP saved a fight by starting in the weather,
against Clear (planned player's decks, levels Storm, Rain and Snow at 8, first test 2,064 fights ±0.4; Rain 1.6, Snow 2.6):

| Storm | | Heatwave | |
|---|---|---|---|
| As it was | 0.8 | As it was | 0.1 |
| Bolt does 8 or 10 to enemies | 1.1, 1.2 | 2 or 3 Burn for enemies | 0.2, 0.3 |
| Hits whoever has the most HP | 1.1 | You don't burn | 1.7 |
| Gives enemies 1 Weak | 1.3 | **Burning enemies hit for 2 less** | **1.5** |
| **Gives you 1 energy** | **1.6** | The same, 3 less | 2.2 |

Cards, two copies in their own weather with the new rules (1,431 and 1,618 fights, ±0.5; Raincoat in Rain 2.1, Frostbite in Snow 1.8, Kindle 2.0): the Storm cards saved
nothing (-0.7 to 0.3). Now Static Shock also gives 4 Block in Storm (5 saved 2.5), Static Charge 8 instead of 5 (1.8), Forked Lightning 8
instead of 4 (2.0), and Call Lightning 8 damage and 3 Block instead of 10 damage (8 and 5 saved 3.2). Ember Bolt with 5 Block in a Heatwave only saved 0.4 and
stays as it was; Hearth (0.0) and Thunderhead (0.1) are still weak.

Wins with each first weather, the heuristic player, points above Clear (1,200 runs, ±4) with Storm at 10: Rain +28, Snow +39, Storm +12 (about +9 before),
Heatwave +18 (+3 before). With Heatwave at 10 it is still a trap (1.5% wins). Planned player all at 8 (200 runs, not trained on this):
Storm 75.5%, Heatwave 41.5% (29% before), Clear 74%.

### 12.33 Heatwave attacks, and fewer cards give Block

Block had crept into most fixes, because the measure is HP saved a fight and Block is the shortest way there: 13 of 55 cards
gave Block in 0.18 and 35 of 68 after 12.32, attack cards 1 of 19 and then 11 of 24, weather bonuses 0 of 8 and then 7 of 16. Now 23 cards, one
attack (Pilfer) and one weather bonus (Raincoat). **A card is not fixed by adding Block**, unless defending is what it is for. Each
weather's cards have their own way: Storm energy and cards, Heatwave damage and Burn, Rain elements and cards, Snow Weak and Block.

**Heatwave** no longer tires burning enemies (12.32). Attack cards deal 5 more to burning enemies instead. HP saved a fight against Clear,
and turns a fight (1,278 fights, ±0.5; no rule -0.7 and 8.7 turns, Rain 1.6 and 9.7):

| In a Heatwave | Saves | Turns |
|---|---|---|
| Burning enemies hit for 2 less (12.32) | 0.6 | 8.6 |
| **Attack cards deal 4 or 6 more to burning enemies** (5 chosen) | 0.5, 1.0 | 7.9, 7.5 |
| Attack cards deal 50% more | 0.6 | 7.6 |
| The same, and enemies 25% more | -0.2 | 7.6 |
| The first attack each turn gives 1 energy | 1.1 | 8.1 |
| The first attack each turn draws a card | 0.4 | 8.3 |
| Attack cards add 2 or 3 Burn | -0.4, -0.3 | 7.7, 7.3 |
| Enemies' Burn hurts twice as much | -0.5 | 8.3 |

**Cards** (two copies, in their weather, 1,281 to 1,834 fights, ±0.6): with Block, and what they do now.

| Card | With Block | Now | Saves |
|---|---|---|---|
| Static Shock | 1.6 | Storm: +1 energy, add ⚡, draw 1 | 1.5 |
| Static Charge | 1.1 | Storm: +1 energy, draw 1 more | 1.2 |
| Forked Lightning | 1.4 | Storm: 6 to ALL, +1 energy, add ⚡ | 1.3 |
| Call Lightning | 1.8 | 14 damage, add ⚡ | 1.0 |
| Lightning Storm | 0.8 | 18 to ALL, add ⚡⚡ | 1.5 |
| Kindle | 2.1 | 9 damage, add 🔥, 3 Burn | 1.4 |
| Twin Embers | 0.8 | Heatwave: +1 energy, draw 1 | 1.4 |
| Sunstrike | 1.2 | Heatwave: hit again for 8 | 0.9 |
| Heat Shimmer | 1.1 | Heatwave: hit ALL again for 8 | 0.8 |
| Undertow (in Rain) | -0.5 | add 💧 | 2.2 |
| Cloudburst (from Clear) | -1.9 | add 💧💧 | 2.0 |

More damage or Burn alone hardly helps (Lightning Storm with 22 to ALL -1.4); elements, energy and cards do.

Wins with each first weather, points above Clear, heuristic player with Storm at 10 (1,200 runs, ±4): Rain +27.5, Snow +39, Storm +17,
Heatwave +21.5. Without levels (800, ±3): +10, +12, +5, +9.5. With Heatwave at 10 it wins 3% of runs started in one. Planned player all at 8
(200 runs, ±6, not trained on this): Clear 81, Rain 92.5, Storm 83, Heatwave 41, Snow 96.5%. The game got easier: Clear was 74% in 12.32.

### 12.34 Thunderhead, Hearth, the codex, and why Heatwave levels hurt

**Thunderhead** and **Hearth** gave Block, against 12.33, and saved about nothing. They were measured in decks with six Storm or seven
Heatwave cards added (HP saved a fight by one copy, 1,978 and 2,072 fights, ±0.4): as they were 0.6 and 0.4. Thunderhead: 1 energy a turn -0.8, a bolt for each attack
-0.1, the first attack each turn draws 2 0.5, each energy left deals 14 to ALL 0.1; **at cost 0 with 12 to ALL 0.8**. Hearth: attacks add 2 Burn -1.4,
5 damage to ALL for each 🔥 -0.2, a card for each 🔥 -0.4, burning enemies take 8 more from attack cards 0.0; **at cost 0 1.0**. A Lasting card that does nothing the
turn it is played costs too much at 1 energy. Thunderhead is the first card that uses the energy you have left; there is no card that
spends all of it.

**Codex** (title screen, `src/ui/codexView.ts`): every card (by group and weather), relic, brew, enemy and weather, nothing hidden for now. To unlock
things later, hide them there; the Grimoire still fills up by brewing.

**Heatwave levels.** Without them starting in a Heatwave is worth about 24 points over Clear (Storm 10), with Heatwave at 10 it wins 3.5% against 34%
(600 runs, ±4). No single rule does it: with only one of the eight rules about heat or Burn it wins 87 to 94% (95% with none), and leaving any
one of them out of level 10 wins 4 to 9%. They multiply: more Burn a turn (2), Burn that stays (7) and Burn that hurts more (9) turn three turns in the open from
3 HP into 53 (9 under cover), since Burn is paid again every turn until it wears off. Leaving those three out wins 18%. Level 6 also stops Heatwaves from burning enemies, which
takes away what the Heatwave gives attack cards.

### 12.35 Tested, not built: more weathers in a run

A run settles on one weather to start in, but fights don't stay in it. Planned player, all at 8 (155 runs): 93% of fights start in the
same weather as the one before and a run starts fights in 2.0 different weathers, never a Heatwave. Inside a fight there are 2.7
weathers in 7 turns, and 41% of turns are in the weather it started in.

**Rules bound to a weather** (13 of the 40: 4 Rain, 6 Heatwave, 3 Snow) mostly tell you to stay out of that weather. What they cost in
wins, one ladder at 10 (heuristic player, 600 runs each, ±5.5): starting in their own weather Heatwave 54, Snow 28, Rain 10 points; starting in
another 6 to 12 (Rain's 2 to 9).

**Ways to start in more weathers**, planned player, all at 8. *Without* means without those 13 rules (nothing put in their place):

| Fights start in | Runs | Won | Different weathers a run |
|---|---|---|---|
| Now | 155 | 83% ±6 | 2.0 |
| One weather an act, drawn | 166 | 63% ±7 | 2.7 |
| A different one each fight, drawn | 166 | 61% ±7 | 4.8 |
| The better of two drawn, never the last fight's | 119 | 83% ±7 | 3.9 |
| Any but the last fight's | 109 | 93% ±5 | 2.4 |
| Now, *without* | 160 | 94% ±4 | 2.1 |
| The better of two, *without* | 160 | 96% ±3 | 4.3 |

So overall rules alone don't bring more weathers into a run; a choice of two does, at no cost in wins. A Heatwave is still almost never chosen
(0 to 2%), with or without its rules.

### 12.36 A choice of two weathers, rules for every weather, and tuning a card

**In the game:** before each fight you choose the weather it starts in from two, never the last fight's. The map shows them. The Cloud
Seed offers three, the Thunder Drum always a Storm. The 12 level rules that only counted in one weather are replaced (§5.8).

**The next fight in any weather, at a rest site: tested, not built.** It saves 0.4 HP (751 fights, ±0.7), once, where resting heals about 20.
Best of two is already nearly as good as best of five. Holding that weather all fight, or an element or two more with it, adds nothing;
2 energy more on the first turn saves 3.4, once. What lasts, HP saved in each fight to come (all at 8, planned player's decks, 1,202 fights):

| Tune one card | Infuse one | Copy one | Remove one |
|---|---|---|---|
| **2.8 ±0.9** (a random one that can be) | 1.8 ±0.6 | 1.5 ±0.9 | 1.1 ±0.8 |

So rest sites **tune** a card: its weather bonus works in every weather. It fits fights that keep changing weather. 38% of the measured decks
had no card with a bonus; then there is nothing to tune. The planned player tunes in 16% of rests with all at 8 and 30 to 50% with fewer levels.

**The new rules.** Heuristic player, one ladder at 10 (1,200 runs, ±3): Storm 73.5, Rain 74, Snow 64, Heatwave 50% (it was 5 to 75% before, depending
on the weather runs started in). No levels: 97%. A first version of the Heatwave ladder won 7%, since more Burn and Burn that hurts more
multiplied again, so no rule makes Burn hurt more now.

All at 8 the first version won 18% (215 runs, ±5; 83% before the change), since nothing about the rules can be dodged any more. Each of ten rules cost
about 2 HP a fight. Losing an element to new weather and HP to reshuffling were the heavy ones and moved to level 10, the washing away, the Burn and
the guard were eased: **39.5%** (215 runs, ±6.5), 3.8 starting weathers a run (2.0 before).

Taken when offered, all at 8: Snow 87, Rain 79, Storm 56, **Heatwave 48**, Clear 0%. Heatwave was never chosen before; now Clear is the one nobody wants.
The planned player was trained again and weighs all five weathers for each choice.

### 12.37 Clear skies draw a card, and win rates by level

Clear did nothing while the others drop an element, so nobody chose it. HP saved a fight against the old Clear, the same fights
started in each (all at 8, 482 fights, ±1.0): Snow 2.6, Rain 2.4, Storm 0.4, Heatwave -0.4; Clear with **1 more card a turn 1.2**, 2 more cards 1.2,
1 energy 1.8, a card and 1 energy every other turn 2.8, both every turn 3.5. A second card adds nothing without energy to play it.

**In the game:** out in the open in Clear skies you draw 1 more card each turn; under cover you don't. That puts Clear between the others without
an element, and the Sunlit Lantern adds another card. Chosen when offered (planned player): 51% without levels, 34 to 42% on most, 22% with all at 8 (0% before).

Win rates. Heuristic player: 1,200 runs (±3). Planned player, trained again on 71,000 fights (R2 0.77): 120 runs (±9 at most).

| Levels | Heuristic | Planned |
|---|---|---|
| None | 97.9% | 99% |
| Storm 10 | 74.7% | 100% |
| Rain 10 | 75.6% | 100% |
| Snow 10 | 64.9% | 100% |
| Heatwave 10 | 52.1% | 100% |
| All at 3 | 57.3% | 100% |
| All at 5 | 10.7% | 99% |
| All at 8 | 0% | 49% |
| All at 10 | not run | 1% |

Open: the planned player now knows of tuned cards, but takes tuning in 0 to 5% of rests. The model only sees how much of the deck is tuned, not which
card, though tuning a random card measured best in §12.36. Heatwave is chosen 2 to 8% of the time except at all 8 (29%) and all 10 (57%).

### 12.38 A stronger Heatwave

In a Heatwave attack cards deal **12** more to burning enemies (5 before). HP saved a fight against starting in Clear (with its extra card), the same fights:

| Fight starts in | All at 8 (505 fights, ±1.1) | All at 3 (558, ±0.5) |
|---|---|---|
| Rain, Snow | 1.6, 1.5 | 1.1, 1.0 |
| Storm | -1.4 | 0.1 |
| Heatwave with 5 (before) | -1.2 | 0.1 |
| Heatwave with 8 | 0.3 | 0.4 |
| **Heatwave with 12** | **1.7** | **0.7** |
| 5, and the first attack each turn gives 1 energy | 2.2 | 1.0 |
| 5, and the first attack gives 1 energy and draws 1 | 3.7 | 1.4 |
| 8, and enemies gain 2 Burn a turn | 0.7 | 0.4 |

The energy did as well, but energy is what a Storm gives; damage keeps the weathers apart.

Planned player, trained again (R2 0.76), 120 runs each. Heatwave taken when offered, and wins (before, §12.37):

| Levels | Heatwave taken | Wins |
|---|---|---|
| None | 28% (3) | 100% (99) |
| All at 3 | 37% (2) | 99% (100) |
| All at 5 | 46% (3) | 97.5% (99) |
| Heatwave 10 | 54% (6) | 100% (100) |
| All at 8 | 67% (29) | 55% ±9 (49 ±9) |
| All at 10 | 98% (57) | 4% (1) |

Heuristic player, one ladder at 10 (1,200 runs, ±3): Storm 82, Rain 83.5, Snow 76, Heatwave 63%; all at 3 72.5%, all at 5 17.5%. Part of the gain is
that it now chooses a Heatwave more readily (`START_VALUE`). **Storm is now the weakest:** taken 6 to 11% on low levels (32 to 49% before), 25% with all at 8 or 10.

**The numbers between 8 and 12**, a larger test on new fights (HP saved a fight against starting in Clear):

| Starts in | All at 3 (762 fights, ±0.4) | All at 8 (1,310, ±0.7) | All at 10 (655, ±1.4) |
|---|---|---|---|
| Rain, Snow | 0.9, 1.1 | 2.0, 1.8 | 2.9, 2.7 |
| Heatwave with 8 | 0.1 | -0.8 | 4.8 |
| 9 | 0.3 | 0.0 | 5.5 |
| 10 | 0.6 | 0.3 | 6.3 |
| 11 | 0.5 | 0.8 | 6.4 |
| **12** (in the game) | 0.5 | 0.9 | 7.4 |

12 and 11 differ by 0.0 ±0.1 at 3, 0.1 ±0.3 at 8 and 0.9 ±0.4 at 10. So at 8 a Heatwave with 12 is still 1.0 ±0.6 behind Rain and Snow, not level with
them as the first test had it, while with all at 10 even 8 is ahead: this number can't fix that one.

**Why a Heatwave runs away with all at 10.** Its fights are short, and the rules added at 9 and 10 bite harder the longer a fight lasts. HP saved a fight by
starting in a Heatwave rather than in Rain or Snow (their mean), in fights of runs with all at 10 (1,283 and 1,115 fights):

| Left out | Heatwave ahead by | Turns: Rain, Snow, Heatwave |
|---|---|---|
| Nothing | 4.5 ±0.9 (again: 4.2 ±1.0) | 8.3, 7.9, 4.4 |
| All seven fight rules of levels 9 and 10 | -0.2 ±0.6 | 7.4, 7.0, 4.1 |
| Less energy every 5 turns | 2.5 ±0.8 | |
| New weather spills an element | 2.6 ±0.9 | |
| Reshuffling costs HP | 2.8 ±0.9 | |
| A card fewer every 4 turns | 3.4 ±0.9 | |
| 1 HP through Block; the healing cap | 4.0, 4.0 ±1.0 | |

It is an Act 1 matter: 5.2 ±0.9 there and 1.3 ±1.9 later. With all at 10 81% of the fights are in Act 1, since few runs get further (44% with all at 8, 35% at 3).
So the same three rules both end runs early and favour the Heatwave. Not changed yet.

### 12.39 Plain level rules

Rules that came round every few turns, or waited for a reshuffle, new weather or a second brew, are gone: 11 replaced (§5.8 has the new ones). Kept, since they are
the same every turn: enemies recover 1 HP (Rain 5) and gain 1 Block from Act 2 (Snow 8).

**The Heatwave no longer runs away.** In fights with all at 10 it was ahead of Rain and Snow by 4.5 ±0.9 HP a fight, now by 0.5 ±1.1 (368 fights, before the numbers below were eased).
First Heatwave 9 took 2 HP a fight, Heatwave 10 another 10 max HP and Snow 10 added 2 Slush: Heatwave 10 then won 22% (heuristic player) and the second Slush alone cost 3 HP a
fight. They are 1, 5 and 1 now.

| Levels | Heuristic (1,200 runs, ±3) | before | Planned, trained again (120 runs) | before |
|---|---|---|---|---|
| Storm 10 | 82% | 82 | | |
| Rain 10 | 83% | 83.5 | | |
| Snow 10 | 76% | 76 | | |
| Heatwave 10 | 42% | 63 | 100% | 100 |
| All at 5 | 12% | 17.5 | 99% | 97.5 |
| All at 8 | | | 74% ±8 | 55 ±9 |
| All at 10 | | | 13% ±6 | 4 ±4 |

Weather taken when offered (planned player):

| Levels | Clear | Rain | Storm | Heatwave | Snow |
|---|---|---|---|---|---|
| All at 5 | 56% | 84 | 16 | 23 | 80 |
| All at 8 | 80% | 79 | 14 | 35 | 54 |
| All at 10 | 74% (27) | 73 (37) | 10 (25) | 79 (98) | 30 (80) |

**The healing cap.** Healing up to 8 instead of 5 (without Storm 9) saves 0.1 HP a fight with all at 10 and nothing at 8, so that rule does next to nothing. No cap at all saves 0.2, but these
players never drag a fight out on purpose, which is what the cap of 8 is for (§12.10). Not changed yet.

Open: Storm is the weather nobody wants (10 to 16%).

### 12.40 A Storm you can count on

A Storm gave energy only when lightning struck you. HP saved a fight against starting in Clear (all at 8, 469 fights, ±0.8): Rain 0.6, Snow 0.1, Heatwave -1.2,
Storm as it was -0.9; 2 energy when struck -0.6; 1 energy wherever the bolt lands -0.8; a bolt of 12 for enemies -0.6; you and an enemy both struck -0.8;
**1 energy each turn in the open 0.5**; the same with a bolt of 8 for enemies 0.7. In the game: 1 energy each turn in the open, the bolt as it was.
Storm 9 was "heal at most 5 HP in a fight, not 8", which did nothing (§12.39); now elites and bosses deal 1 more damage per hit. The cap of 8 stays.

Planned player, trained again, 120 runs each (heuristic player: Storm 10 78%, Rain 81, Heatwave 45, Snow 72, all at 5 12%):

| Levels | Wins | Clear | Rain | Storm | Heatwave | Snow |
|---|---|---|---|---|---|---|
| None | 98% | 14 | 74 | 56 | 28 | 80 |
| Storm 10 | 100% | 10 | 80 | 65 | 29 | 73 |
| Heatwave 10 | 99% | 36 | 88 | 66 | 4 | 64 |
| All at 5 | 98% | 32 | 68 | 85 (16) | 12 | 60 |
| All at 8 | 75% ±8 | 61 | 64 | 92 (14) | 6 (35) | 37 |
| All at 10 | 12.5% ±6 | 71 | 60 | 89 (10) | 36 (79) | 6 |

How often a weather is taken makes small differences look big. The same fights in all five, HP saved against their mean:

| | Clear | Rain | Storm | Heatwave | Snow |
|---|---|---|---|---|---|
| All at 5 (259 fights, ±0.5) | 0.6 | 0.7 | 0.2 | **-1.7** | 0.2 |
| All at 8 (481, ±0.5) | 0.2 | 0.7 | 0.7 | **-1.7** | 0.0 |
| All at 10 (220, ±1.2) | 0.8 | 0.0 | 0.2 | -0.1 | -0.9 |

So four weathers are within a HP of each other, and the Heatwave is about 2 behind them up to level 8. These are the decks of a player who seldom chooses one.

### 12.41 The Heatwave with a deck made for it

§12.40 measured the Heatwave with the decks of a player who seldom chooses one. Letting the planned player value every card for one weather only
hardly changes its decks (0.2 more Sunstrikes a run), so that says little. Instead: decks of real runs (23 cards on average) with six of the cards they had added replaced by
six of one weather, the same places and the same fights, started in each weather (all at 8, 494 fights; all at 5, 176).

| Six cards for | HP saved in their own weather, against the other four: at 8 | at 5 | Whole deck in its own weather, against the run's own deck: at 8 | at 5 |
|---|---|---|---|---|
| Clear | 2.4 ±1.0 | 0.6 ±0.9 | **-4.7 ±1.1** | **-2.4 ±0.9** |
| Rain | 1.2 ±0.5 | 0.7 ±0.6 | 2.9 ±0.7 | 2.1 ±0.9 |
| Storm | 2.3 ±0.7 | 2.0 ±0.7 | 0.8 ±0.9 | 1.0 ±1.0 |
| **Heatwave** | **0.7 ±0.7** | 0.7 ±0.8 | 0.9 ±1.0 | 0.4 ±1.1 |
| Snow | 0.5 ±0.7 | 1.0 ±0.6 | 1.0 ±0.8 | 1.0 ±0.8 |

(Heatwave: Kindle, Twin Embers, Sunstrike, Heat Shimmer, Ember Bolt, Hearth. "The run's own deck" is its mean over the five weathers.)

- **With its cards the Heatwave is as good as the others**, and such a deck is level with Storm and Snow decks. Without them it is the worst choice (1.4 behind at 8).
  So it is a weather to build for, and its effect needn't change.
- With all at 8 it fades: 2.5 ±1.1 ahead in Act 2, 1.1 ±1.0 behind in Act 3. Not looked into.
- **The Clear deck is the weak one**: its six cards (Clarity, Weather Front, Sunbeam, Basking, Clear Skies, Noon Sun) are much worse than what runs take anyway.

### 12.42 Clear: play many cards, for nothing

Clear skies draw cards, but nothing in Clear gave energy to play them. HP saved a fight by six Clear cards in the decks of real runs against the run's own deck,
all fights started in Clear (all at 8 / all at 4; each group of rows is its own set of fights):

| Six Clear cards | At 8 | At 4 |
|---|---|---|
| As they were | -4.6 ±1.3 | -2.1 ±1.1 |
| Sunbeam and Basking cost 0 in Clear | -5.0 ±1.5 | -2.0 ±1.0 |
| Also: Noon Sun deals 5 for each card played for 0 | -4.3 ±1.5 | -2.3 ±1.1 |
| Also: Dazzle, 4 for each card played this turn, for Weather Front | -2.0 ±1.3 | -1.2 ±1.1 |
| Also: Noon Sun 8 | -1.6 ±1.2 | -1.2 ±1.1 |
| (second set) the same | -1.9 ±1.1 | -1.2 ±1.1 |
| ... Noon Sun 12 / Dazzle 5 / Sunbeam 13 | -1.0 / -1.4 / -1.3 | -0.4 / -1.1 / -0.9 |
| ... Clear Skies draws 2 instead of 6 Block | -3.4 ±1.2 | -2.0 ±1.1 |
| (third set) **Noon Sun 12, Dazzle 5, Sunbeam 12** | **-0.4 ±1.1** | **-0.4 ±1.1** |
| Rain cards / Storm cards in a Storm, the same fights | 2.1 / 1.0 | 2.5 / 0.9 |

Being free did nothing alone; the cards that reward playing many made the difference. Endless turns were already possible with several Clarities in 14 cards or fewer;
250 damage in the first turn now happens in at most 0.17% of such random decks, and never from 16 cards. Winning decks of the planned player have 21 or more.

Planned player, trained again, 120 runs each (before in brackets):

| Levels | Wins | Clear taken when offered |
|---|---|---|
| None | 100% (98) | 25% (14) |
| All at 5 | 97% (98) | 45% (32) |
| All at 8 | 71% ±8 (75) | 80% (61) |
| All at 10 | 12% ±6 (12.5) | 92% (71) |

Dazzle is taken in 63% of its offers at all 8 and 32% without levels (51 runs each, 27 and 50 offers; any card 46% and 29%), Sunbeam 29% and 23%.
Clarity and Noon Sun were never taken: they need the rest of the deck, and the model judges cards mostly one by one.

**Random play wins more.** Without levels, 600 runs each: 0% in 0.19.0, 2.7% with the choice of two weathers, 4.7% with Heatwave 12, 6.2% with the new Storm, 7.8% now.
That is fine for runs without levels: `tests/balance.test.ts` now plays 100 of them and allows 15.

### 12.43 Does the strong player see combinations?

Partly. Two copies of a card were added to decks of real runs, as they were ("alone") and with six cards that go with it in place of six others. HP saved a fight,
in the card's weather, all at 8, 521 fights:

| Card added | Alone: real | Model | With its cards: real | Model | Gain from its cards: real | Model |
|---|---|---|---|---|---|---|
| Rising Tide (Rain) | -0.6 ±0.9 | -0.4 | **2.9 ±1.2** | 0.6 | **3.5 ±1.3** | 1.1 |
| Dazzle (Clear) | -0.4 ±1.0 | 0.2 | 0.8 ±1.0 | 1.3 | 1.2 ±1.4 | 1.1 |
| Noon Sun (Clear) | -2.4 ±1.0 | -1.5 | -1.7 ±1.2 | -2.0 | 0.7 ±1.5 | -0.5 |
| Clarity (Clear) | -0.8 ±0.9 | -1.6 | -0.4 ±1.0 | -1.6 | 0.4 ±1.3 | 0.0 |

- The network does learn some: it sees Dazzle's, and the direction but only a third of Rising Tide's.
- It learns little about rare cards with few partners: random decks seldom hold a card together with the ones that go with it.
- Choosing is one step at a time: a card is worth what it does for the deck now, not for the deck it could become.
- So the player is right to leave Noon Sun: **it is weak even among its own cards.** (§12.42 left this open.)

Ways to teach it: training decks built around a weather or an element, and looking ahead to the cards likely to come.

### 12.44 Teaching the strong player combinations

Two changes to the training, tried one on top of the other:

1. Half of the random decks and a third of the decks from real runs are built around an element, a weather, brewing, changing the weather or free cards (`THEMES` in `makeFights.ts`).
2. Seven new numbers tell the network how many partners a card has in the deck (`BUILDS_ON` in `fightFeatures.ts`): Rising Tide, Conductor, Steady Hands, Noon Sun, Dazzle, Thunderhead and Hearth.
   The partners are written by hand; the network only learns what they are worth.

How much more HP two copies save among their cards than alone, 762 new situations at all 8:

| Card | Real | Before | Decks only | Decks and partners |
|---|---|---|---|---|
| Rising Tide | 3.6 ±1.2 | 1.0 | 1.7 | **3.6** |
| Conductor | 2.3 ±1.0 | 0.4 | 0.5 | 1.6 |
| Dazzle | 1.3 ±1.2 | 1.0 | 1.2 | 1.4 |
| Steady Hands | 6.0 ±1.7 | **2.9** | 2.1 | 2.2 |
| Hearth | -0.5 ±1.1 | 0.1 | 0.2 | 0.9 |
| Hoarfrost (no number of its own) | -0.8 ±1.1 | -0.2 | -0.6 | -0.6 |
| HP lost, R2 on these fights | | 0.486 | 0.495 | 0.503 |

Wins on the same seeds (all 5: 60 runs, the others 240):

| Levels | Before | Decks only | Decks and partners | Difference to before |
|---|---|---|---|---|
| All at 5 | 100% | 100% | 98% | -1.7 ±3.2 |
| All at 8 | 75% ±5 | 75% ±5 | 79% ±5 | +4.2 ±7.3 |
| All at 10 | 8% ±4 | 12% ±4 | 11% ±4 | +2.9 ±5.1 |

- The model with both is used now. It sees combinations better, but **that it wins more is not shown**: the differences are within the error.
- Rising Tide is taken in 26% of its offers at all 8 (12% before) and 38% at all 10 (17%), Thunderhead 67% (55%) and 83% (58%). Heatwave starts 24% of fights at all 10 (15%).
- Noon Sun and Clarity are still left (at most 2%). Noon Sun is weak even among its cards (§12.43).
- Steady Hands is seen a little worse than before, and Hearth is given a gain that was not measured.
- Choosing is still one step at a time: the player doesn't take a card for the deck it could become.

### 12.45 Noon Sun: any weather, for nothing

Noon Sun cost 1 and worked only while the sky was Clear, but fights last 5 to 6 turns and the sky moves on. HP saved a fight by one copy, all at 8, fights started in Clear.
"Clear cards" are decks of real runs with six cards swapped for Sunbeam ×2, Basking ×2, Stir and Dazzle. Each set has its own fights (795 and 706):

| Noon Sun | Any deck | With Clear cards |
|---|---|---|
| (first set) As it was: cost 1, 12 in Clear | -1.1 ±0.7 | -0.2 ±0.7 |
| Cost 0 | -0.2 | 0.3 |
| Cost 0, 16 damage | 0.1 | 0.5 |
| Cost 0, draw 1 | 0.2 | 1.0 |
| Cost 0, 8 for every card in Clear | 0.7 | 0.7 |
| Cost 0, 12 in any weather | 0.9 | 1.6 |
| (second set) the same | 0.8 | 1.7 |
| Cost 1, 12 / 16 in any weather | -0.4 / 0.1 | 1.3 / 2.0 |
| Cost 0, 15 in any weather | 0.9 | 2.3 |
| **Cost 0, 12 in any weather, draw 1** | **1.4 ±0.8** | **2.5 ±0.7** |
| Rising Tide with Rain cards, for comparison | | 2.8 ±0.8 |

It stays a card for Clear, where Sunbeam, Basking and Dazzle become free. More damage did little while the weather could switch it off.

Endless turns, in random decks of Clear cards and Noon Sun only (3000 each): 5.1% with 12 cards (3.0% before), 0.1% with 16, none with 20.
250 damage in the first turn: 4.0% with 12 cards (1.9%), 0.6% with 20 (0.03%).

Planned player, trained again, on the same seeds (none and all 5: 60 runs, the others 240):

| Levels | Before | Now | Difference | Noon Sun taken when offered |
|---|---|---|---|---|
| None | not run | 100% | | 92% |
| All at 5 | 98% | 98% | 0.0 ±4.6 | 100% (0%) |
| All at 8 | 79% ±5 | 84% ±5 | +5.4 ±6.8 | 97% (1%) |
| All at 10 | 11% ±4 | 18% ±5 | +7.1 ±6.0 | 93% (2%) |

- The old model in the new game wins as before: it never takes the card.
- **It is now taken in any deck, not only in Clear ones**: more often than any other card (next: Kindle 93%, Hailstones 90%; next rare: Hoarfrost 78%).
  Runs that hold it start as many fights in Clear as the others (23% and 19% in their second half, all at 8). A card that costs nothing and replaces itself is never a bad pick.

**Noon Sun draws only in Clear.** To make it a choice again, its card is now drawn only in Clear skies. One copy, 660 new fights at all 8, by the weather they start in (±0.75):

| Noon Sun draws | Clear | Clear, with Clear cards | Rain | Storm |
|---|---|---|---|---|
| Always | 1.5 | 1.9 | 1.4 | 1.0 |
| Never | 1.1 | 1.4 | 0.9 | 0.2 |
| **1 in Clear** | 1.5 | 1.8 | 0.9 | 0.2 |
| 2 in Clear | 1.4 | 2.2 | 0.9 | 0.3 |

Trained again: taken in 64% of its offers at all 8 (97%) and 50% at all 10 (93%). Wins 79% ±5 (84%) and 15% ±5 (18%), both changes within the error.

**Why a buffed card jumps past 80%.** A reward shows two cards, and the planned player always takes the one it values more, so a pick rate says whether a card beats its rival, not by how much.
Shifting the value of the 24 cards taken in 10 to 50% of 1635 offers moves their mean rate from 29% to 47% (+0.5 HP a fight), 63% (+1), 78% (+2) and 85% (+3).
Compare the value in fitting and other decks instead. Eight of 65 cards were above 80%.

### 12.46 Is tuning a card balanced?

HP saved a fight at all 8, 971 fights in the weather the planned player picks:

| Change | HP saved a fight |
|---|---|
| Tune a random card of the deck (729 fights with one to tune) | 1.0 ±0.4 |
| Tune all of them | 1.4 ±0.5 |
| Infuse a random card with a random element | 0.9 ±0.4 |
| Tune one added card, mean of all 18 | 0.7 ±0.1 |
| Best: Twin Embers 1.6, Clarity 1.5, Forked Lightning 1.4, Static Shock 1.2, Static Charge 1.1 | ±0.4 |
| Worst: Undertow 0.2, Raincoat 0.3, Sunstrike 0.3, Snowdrift 0.3, Ember Bolt 0.4 | ±0.3 |
| Noon Sun | 0.6 ±0.3 |

- Not too strong: level with infusing, and tuning more cards adds little. Resting heals 17 HP when the player chooses it at all 8, as much as a tuned card saves in 17 fights; a run has about 16.
- A quarter of the decks have nothing to tune; the others have 2.5 cards on average.
- The planned player never tuned in 172 rests at all 8 and did 3 times in 144 without levels; it infused 49 and 118 times. Tuning and infusing measure the same, so this is partly the player:
  its model is told how many cards are tuned, not which.
- Endless first turns, random decks of these cards started in Rain: none with up to 2 tuned, 1.3% with 4 tuned in 12 cards, none from 16 cards; with every card tuned 5.6%, 0.5% and none from 20.

**Teaching the player which cards are tuned.** The model got one number for all tuned cards, and counted their weather bonus as working in 30% of turns. Now each card that can be tuned has its own number, and the bonus of a tuned card counts in full.
On the same 971 fights, which training never saw:

| | Real | Before | Now |
|---|---|---|---|
| Correlation with the real gain of tuning, 18 cards | | -0.04 | **0.73** |
| Clarity / Static Shock / Static Charge | 1.5 / 1.2 / 1.1 | 0.7 / 0.6 / 0.6 | 1.5 / 1.2 / 0.9 |
| Twin Embers / Forked Lightning | 1.6 / 1.4 | 0.7 / 0.6 | 1.0 / 0.6 |
| Undertow | 0.2 | 0.6 | 0.3 |
| A random card of the deck | 1.0 | 0.7 | 0.6 |

240 runs each on the same seeds:

| Levels | Wins before | Now | Difference | Rests: heal / infuse / tune | Runs that tune |
|---|---|---|---|---|---|
| All at 8 | 79% ±5 | 78% ±5 | -1.7 ±7.1 | 68% / 27% / 5% | 27% |
| All at 10 | 15% ±5 | 14% ±4 | -1.7 ±5.7 | 76% / 17% / 7% | 21% |

- It tunes the cards that gain most: Forked Lightning, Static Shock, Twin Embers and Sunbeam, and no longer never. Resting stays the usual choice at high levels.
- It doesn't win more: tuning is worth about as much as the infusing it replaces. The new model is used because it judges tuning right, not because it plays better.

### 12.47 Shattering attacks can be blocked

A shattering attack broke all your Block before it hit, which felt unfair, and was: nothing helped. Planned player, all at 8, against the four enemies that do it (Frost Mammoth, Glacier Titan, Rime Witch, Frost Wyrm):

| | Shattering attacks | Their other attacks |
|---|---|---|
| HP lost to each | 10.6 | 0.9 |
| Block gained that turn | 8.9 | 14.9 |
| Block standing when it landed | 22.0 | 19.8 |
| Enemy beaten first | 10% | 12% |

It also made nearly all of these fights' difficulty: they cost 20.8 HP on average and about 0 without it. So it can't just go; the blow has to be heavier. HP lost a fight, each row in the same fights (1404 at all 8, 532 without levels):

| Shattering | All at 8 | No levels | Fully blocked | Over 15 HP | Most | Wins of the simple player |
|---|---|---|---|---|---|---|
| Breaks all Block (before) | 19.8 | 5.1 | 6% | 1% | 20 | 93% |
| Breaks half, damage ×2 | 15.4 | 3.2 | 32% | 15% | 37 | 86% |
| Double damage to Block, damage ×2 | 15.3 | 3.1 | 33% | 15% | 37 | 86% |
| **Triple damage to Block, damage ×1.5** | **15.0** | **3.1** | 23% | 9% | 30 | 92% |
| Triple damage to Block, same damage | 7.1 | 1.1 | 48% | 0% | 20 | |
| Four times to Block, same damage | 9.8 | 1.7 | 30% | 0% | 20 | |

(The last four columns are at all 8.) Breaking half and double damage to Block are the same but for the Block left over.

Now: 3 Block stop 1 damage. Trample 18 (was 12), Crush and Tail Sweep 20 (13), Ice Shards 6×3 (4×3), Glacial Bite 29 (19).
Under the enemy's next move the fight says what it is and how much HP it would cost with the Block you have now.

Planned player on the same seeds (none and all 5: 60 runs, the others 240):

| Levels | Before | New attacks, same player | New attacks, trained again | Difference to before |
|---|---|---|---|---|
| None | not run | | 100% | |
| All at 5 | not run | | 98% | |
| All at 8 | 78% ±5 | 80% ±5 | 86% ±4 | +8.8 ±6.9 |
| All at 10 | 14% ±4 | 16% ±5 | 15% ±5 | +0.8 ±5.7 |

- At all 8, 7 of 240 runs now end in Act 2 (29 before), but 19 end in Act 1 (9): the player gives up some early safety for later acts.
- At all 10 most lost runs end in Act 1 (114 of 205), before any shattering attack.
- Block is worth more: Earthen Wall is taken in 97% of its offers at all 8 and 10 (81% by the player from before), Brace in 76% (64%).
