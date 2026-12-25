# War map simulator

A grand-strategy war map of the world from 1914 to today. Pick a year, start any
war and draw the attacks yourself, or switch on AI auto-war and watch countries
form alliances, encircle armies and take land on their own. Made for
screen-recording war videos.

**Play it: <https://evilshanexpert.github.io/war-map-simulator/>** (nothing to install)

![Germany and Poland at war in September 1939, with numbered divisions, the front line, a destroyed pocket and the battle of Katowice](public/preview.jpg)

This is a game. The figures are approximate, and nothing in it predicts a real
event.

## Start in any year

The start screen offers 1914, 1936, 1939, 1945, 1962, 1991 and today, and a
slider for any other day in between. Borders, names, capitals, leaders,
alliances, armies and economies change with the date, and the wars of that day
can already be under way. What happens next is up to you and the AI: later
history is not scripted.

## How to play

| To do this | Use this |
| --- | --- |
| Start a war | Click a country and choose **Declare war**, or use the **War** tool |
| Attack | **Attack**: drag from a country into its target. Across water it becomes a landing |
| Hold a line | **Defend**: drag along the ground a country at war should hold |
| Form an alliance | **Alliance**: click the two countries |
| Move borders | **Transfer**: click the country that gets the land, then drag over states |
| Spark an uprising | **Riot**: click a state |
| Create a country | **New nation**: click or drag over the states it should have |
| Launch a nuclear strike | **Nuke**: click a country with warheads, then a target |
| Change a country | Click it and open **Edit**: name, leader, ideology, capital, colour, flag, army, economy and stability |
| Dictate a treaty | **Wars**, then **End this war** |
| Let countries fight on their own | Switch on **AI auto-war** |
| Record a video | **Clean view** hides the menus. The options menu decides what stays on screen |

Mountains, rivers and cities help the defender. Divisions cut off from their
capital run out of supplies and collapse, so encircle them. Long wars and
blockaded ports tire a country out, unrest grows, and occupied states rise up
and can win their independence.

Keys: Space plays and pauses. 1, 2 and 5 set the speed. V, A, D, W, L, X, R, C
and N pick a tool. M changes the map colours, T opens time travel, H is Clean
view, Ctrl+Z undoes and Esc puts a tool away.

The game saves itself in the browser you play in.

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
| `src/nations.ts`, `history.ts`, `era.ts` | The world on any day: countries, borders, front lines, alliances, wars |
| `src/war.ts`, `politics.ts`, `game.ts` | The engine: movement, supply, battles, unrest, diplomacy, AI, saving |
| `src/map.ts`, `overlay.ts`, `labels.ts`, `sprites.ts` | Drawing the map with PixiJS |
| `src/ui.tsx`, `editor.tsx`, `travel.tsx`, `store.ts` | The interface and everything the player can do |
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
  budgets.
- Nuclear warheads: Federation of American Scientists 2026, via Our World in Data.
- Governments and stability: V-Dem 2026, via Our World in Data, and the World Bank.
- Leaders: Archigos 4.1 (Goemans, Gleditsch and Chiozza). Today: Wikipedia
  (CC BY-SA 4.0), December 2026.
- Industry and population today: World Bank (CC BY 4.0).
- Flags: [flag-icons](https://github.com/lipis/flag-icons), MIT licence, see
  `public/flag-icons-license.txt`. Historical flags are simplified drawings made
  for this game.
- Code in the finished site: React and PixiJS, licences in `docs/licenses.md`.
