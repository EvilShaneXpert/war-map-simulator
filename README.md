# War map simulator

A grand-strategy war map of today's world. Start any war, or several at once,
and watch every side take its own colour while the front line creeps and
flashes, jets fight over it and fleets meet at sea. Draw the attacks, send air
raids and fleets, paint borders and front lines, launch nuclear strikes, and
decide at the peace conference who gets what. Or switch on AI auto-war and watch
countries form alliances, encircle armies and take land on their own. Made for
screen-recording war videos.

**Play it: <https://evilshanexpert.github.io/war-map-simulator/>** (nothing to install)

![A made-up war of Turkey against four countries at once: Greece, Bulgaria and Cyprus fight as one side and Syria on its own, with fronts and troop numbers on land, fleets fighting in the Aegean, aircraft overhead and troops arriving from allies](public/preview.jpg)

This is a game. The figures are approximate, and nothing in it predicts a real
event.

## How to play

| To do this | Use this |
| --- | --- |
| Start a war | **War**: click the attacker, then its target, then **Start the war**. Choose what allies do: stay out, send troops, or join in |
| Help a country at war | Click it, then **Help an ally**, or let its friends do it: **Allies at peace send troops** under **Wars** |
| Fight several countries at once | **War**: click every target before you start. Each one becomes a war of its own with its own front and its own peace. Countries that are allied with each other fight together |
| Attack | **Attack**: drag from a country into its target. Across water it becomes a landing |
| Bomb a country | **Air raid**: click the country that sends its aircraft, then a target |
| Send a fleet | **Fleet**: click a fleet or its country, then where it should sail |
| Build aircraft and ships | **Air Forces** and **Navies**: click a country, then **Build**. Orders are here too: decide alone, attack or defend, blockade or guard |
| Follow the fighting | **Air Battles** and **Naval Battles**: what is going on now, and who lost what |
| Hold a line | **Defend**: drag along the ground a country at war should hold |
| Form an alliance | **Alliance**: click the two countries |
| Move borders or a front | **Borders**: drag from a country into its neighbour. *Border* changes the owner for good, *Front line* only who holds the land |
| Spark an uprising | **Riot**: click a state |
| Create a country | **New nation**: click or drag over the states it should have |
| Launch a nuclear strike | **Nuke**: click a country with warheads, then a target |
| Change a country | Click it and open **Edit**: name, leader, ideology, capital, colour, flag, economy and stability. **Troops and weapons** adds or removes divisions, aircraft, ships and warheads at once |
| Make peace | The peace conference opens when a country is beaten, or any time under **Wars**. Click states to annex them, hand them back, free them or give them to a new nation, or make a whole country a puppet |
| Let countries fight on their own | Switch on **AI auto-war** |
| Record a video | **Clean view** hides the menus. The options menu decides what stays on screen |

Mountains, rivers and cities help the defender. Divisions cut off from their
capital run out of supplies and collapse, so encircle them. Long wars and
blockaded ports tire a country out, unrest grows, and occupied states rise up
and can win their independence.

Every country has the aircraft and ships it has today, and uses them by itself.
Fighters stop enemy raids, attack aircraft hit divisions and bombers wreck
industry. Fleets hunt each other, protect landings and blockade ports, and
carriers bring their own aircraft. What is lost stays lost until factories and
shipyards have replaced it, which takes months, and only a country with a coast
can build ships.

Allies who fight the same enemy fight side by side, and friends who are at peace
can send troops from their reserves, which fight under their own flag.

A nuclear missile flies from the launching country to its target while the clock
waits. The strike wipes out the divisions around it, leaves a crater, ruins the
local economy for good and shakes the whole country: a few hits on large cities can
force it to give up. The fallout drifts east and wears down every division that
stays in it, yours included.

## The war look

As soon as somebody fights, the world goes dark and every side gets a colour: the
attacker red, its first enemy blue, each further enemy green, purple, orange,
teal, yellow or pink. Land taken in the war has a lighter shade, and the front
flashes wherever it moves. With three sides or more a list shows who wears which
colour; click a name to see that war. When the last war is over the map turns
bright again.

M or the buttons at the top switch to the plain country colours, unrest or
terrain.

## Zoom

From afar the map shows countries and the total troops on each front. Closer in
come states, terrain, cities and every group of divisions, and close up each
counter opens into a card with type (infantry, armoured, mechanised, artillery),
exact number of troops, organisation and strength. Borders, coasts and rivers stay sharp all the way in. The streets,
woods and fields of the closest view are decoration, not real places.

At 1x a second is one day, at 2x two and a half, at 5x eight and at 10x thirty.

Keys: Space plays and pauses. 1, 2, 5 and 0 set the speed (0 is 10x). V, A, D, B,
F, W, L, X, R, C and N pick a tool. M changes the map colours, H is Clean view, Ctrl+Z
undoes and Esc puts a tool away.

The game saves itself in the browser you play in. The options menu opens your
last game, a new world, or time travel to any day since 1914.

## Run it on your own computer

Choose **Code > Download ZIP**, unzip it and double-click `docs/index.html`. It
needs a browser with WebGL 2, such as a current Chrome, Edge, Firefox or Safari
(tested in Chrome).

## For developers

TypeScript, React and PixiJS, built with Vite. Needs Node 24 or newer.

```
npm install
npm run dev      # the game on http://localhost:8137
npm test         # engine check, ends with "ok"
npm run build    # writes the finished site to docs/
```

GitHub Pages serves the `docs/` folder of `main`, so run the build before you
push.

| Folder | What is in it |
| --- | --- |
| `src/data/` | The world on any day: countries, borders, front lines, alliances, wars (`worldData.ts` puts it together) |
| `src/engine/SimulationEngine.ts`, `war.ts`, `politics.ts`, `AICommander.ts`, `TreatySystem.ts` | The engine: the clock and saving, movement and battles, unrest and diplomacy, the AI, peace terms |
| `src/engine/forces.ts`, `airwar.ts`, `seawar.ts`, `aid.ts` | Building and losing aircraft and ships, air raids and dogfights, fleets and sea battles, troops sent to allies |
| `src/engine/MapRenderer.ts`, `frontline.ts`, `camps.ts`, `overlay.ts`, `labels.ts`, `sprites.ts`, `VFXEngine.ts` | Drawing the map with PixiJS: land, the moving front, side colours, counters, names, nuclear strikes |
| `src/engine/planes.ts`, `warships.ts`, `craft.ts`, `sparks.ts` | Drawing aircraft, ships, their battles, shots, smoke and explosions |
| `src/components/`, `store.ts`, `input.ts` | The interface (`HUD.tsx`) and everything the player can do |
| `public/` | The map (3,461 states, 6,661 cities), country figures and flags |
| `tools/` | Scripts that made the data files from the sources below |
| `docs/` | The finished site. Made by the build, not edited by hand |

## Sources

- Borders, states and cities: [Natural Earth](https://www.naturalearthdata.com/)
  (public domain). It shows who controls land in practice. Historical borders and
  front lines are drawn over it by hand and are approximate. The front line in
  Ukraine is a rough late-2026 position.
- Population: HYDE 2023, Gapminder 2022 and UN World Population Prospects 2024,
  via [Our World in Data](https://ourworldindata.org/).
- Economy: [Maddison Project Database 2023](https://www.rug.nl/ggdc/historicaldevelopment/maddison/)
  (Bolt and van Zanden), IMF 2026 for today.
- Armies: [Correlates of War](https://correlatesofwar.org/), National Material
  Capabilities 7.0. Today: IISS for troops, aircraft and ships, SIPRI 2025 for
  budgets. Ships are counted by type; how many aircraft are fighters, attack
  aircraft or bombers is an estimate.
- Nuclear warheads: Federation of American Scientists 2026, via Our World in Data.
- Governments and stability: V-Dem 2026, via Our World in Data, and the World Bank.
- Leaders: Archigos 4.1 (Goemans, Gleditsch and Chiozza). Today: Wikipedia
  (CC BY-SA 4.0), December 2026.
- Industry and population today: World Bank (CC BY 4.0).
- Flags: [flag-icons](https://github.com/lipis/flag-icons), MIT licence, see
  `public/flag-icons-license.txt`. Historical flags are simplified drawings made
  for this game.
- Code in the finished site: React and PixiJS, licences in `docs/licenses.md`.
