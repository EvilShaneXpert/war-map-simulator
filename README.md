# War map simulator

A war map of today's world that you control. Pick any two of 200 countries and
start a war, draw the attacks yourself, or switch on AI auto-war and watch
countries form alliances, encircle armies and take land on their own. Made for
screen-recording war videos.

**Play it: <https://evilshanexpert.github.io/war-map-simulator/>** (nothing to install)

![France and Germany at war in the simulator, with numbered divisions, the front line and attack arrows](preview.jpg)

This is a game. The figures are approximate, and nothing in it predicts a real
event.

## How to play

| To do this | Use this |
| --- | --- |
| Start a war | Pick an attacker and a defender on the start screen, or click a country and choose **Declare war** |
| Attack | The **Attack** tool: drag from a country into its target. Across water it becomes a naval invasion |
| Hold a line | The **Front line** tool: drag along the ground a country at war should hold |
| Take land | The **Annex** tool: drag over the land |
| Change an army, economy or stability | Click the country and edit any number |
| Make peace, form an alliance or annex a whole country | Click the country and use the buttons |
| Let countries fight on their own | Switch on **AI auto-war** |
| Record a video | **Clean view** hides the menus and goes full screen |

Keys: Space plays and pauses. 1, 2 and 5 set the speed. V, A, F, X and N pick a
tool. Ctrl+Z undoes. H is Clean view.

The game saves itself in the browser you play in.

## Run it on your own computer

Choose **Code > Download ZIP**, unzip it and double-click `index.html`. It needs
a browser with WebGL 2, such as a current Chrome, Edge, Firefox or Safari
(tested in Chrome).

## For developers

Plain files, no build step. Every push to `main` updates the live site.

| File | What it does |
| --- | --- |
| `index.html` | Page and styles |
| `ui.js` | Tools, panels, playback, start screen, saving |
| `render.js` | Draws the map (WebGL 2 and canvas) |
| `sim.js` | War engine: movement, supply, battles, AI, diplomacy |
| `countries.js` | Figures for the 200 countries |
| `map-data.js` | 3,464 provinces and 6,645 cities |
| `tools/` | Scripts that built the two data files, a local server and the page check |

- Engine check: `node test.js` prints `ok`.
- Page check: run `node tools/serve.cjs .`, open <http://localhost:8137> and
  enter `await eval(await (await fetch('tools/uitest.js')).text())` in the
  console. `bad` and `errs` should come back empty.

## Sources

- Borders, provinces and cities: [Natural Earth](https://www.naturalearthdata.com/)
  (public domain). It shows who controls land in practice.
- Flags: [flag-icons](https://github.com/lipis/flag-icons), MIT licence, see
  `flags-LICENSE.txt`.
- Economy: IMF 2026. Military budgets: SIPRI 2025. Troops: IISS. Warheads:
  Federation of American Scientists 2026. Aircraft and ships: IISS 2020.
- Industry, population and stability: World Bank (CC BY 4.0).
- Leaders and equipment tables: Wikipedia (CC BY-SA 4.0), December 2026.
- The front line in Ukraine is a rough late-2026 position.
