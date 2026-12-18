# Warden’s Island · New Build

A browser-based 3D exploration game built with Three.js and Vite.

## Run locally

- `npm install` installs dependencies.
- `npm run dev` starts development at the URL printed in the terminal.
- `npm run build` creates the production game in `dist/`.
- `npm run preview` serves that production build locally.
- `npm run offline` creates a single-file local game in `dist/Wardens-Island.html`.
  Open it directly in a WebGL 2 browser. This build omits multiplayer and cloud sync.
  The production build clears the output directory, so build the local copy last.
- `npm test` checks routes, terrain, movement, interactions, input and notifications.

## The lantern walk

Walk towards the stone gate and press E near the blue lantern. Follow the paths
to the pond and Hollow Hill. Lighting all three earns 25 shells once, in any order.
The journal keeps the next clue. The same trail network appears on the map.

Desktop browsers use captured mouse-look when supported. If capture is
rejected (including in the embedded browser), gameplay starts with right-button
drag to look. WASD moves and Escape pauses in either mode. Touch devices use
the existing virtual joystick and touch-look controls.

## Controls

WASD / arrows move; Shift sprints; Space jumps (hold while falling to use an
unlocked glider); V switches camera; E interacts; J opens the journal;
M opens the map; Escape releases mouse capture. Menu → Settings opens settings. M opens one island map; K goes directly to Journal → Daily. Opening a main panel releases the cursor and stops local movement. Back or Escape returns to the pause menu; Resume exploring returns to play.

## Underwater exploration

From a boat in deep water, press Z (or tap the dive button) to dive.
Diving detaches your character from the boat so swimming does not snap you
back to its position.

- Desktop: WASD / arrows swim, mouse look steers, Space rises, Q descends,
  and Shift swims faster. Forward/backward follow your viewing angle.
- Touch: drag the left side to swim and the right side to aim, including up/down.
- Z / the dive button returns you to your original boat. Running out of air
  uses the same safe return. Your boat stays in place while you explore.

Automated checks exercise the real desktop and touch player controllers with
DOM event targets: boarding, diving, horizontal movement, desktop ascent/descent,
and returning to the boat. A physical-device underwater playtest is still needed.

## Graphics

Graphics settings persist in this browser.

- **Balanced** defaults to a pixel ratio of up to 1.5 on desktop or 1 on touch devices.
- **Performance** caps the pixel ratio at 1, cuts the grass radius and disables shadows.
- **High quality** supports up to 2× resolution and more distant foliage.

Always show daylight brightens the scene while preserving the real clock for events.
The renderer batches fixed scenery and culls terrain, trees and water in tiles.
Four local lights follow the nearest active sources. Shadows refresh up to 15 times
per second. Hidden tabs skip rendering. Menus freeze local simulation, retain
multiplayer updates and redraw the background up to four times per second.

## Interface

- Avatar colour is preselected; colour and optional name are remembered locally.
- Entry hides gameplay controls. During play, Map / Journal / Menu share one bar.
- Settings, controls and photo capture live in the pause menu; P still saves photos.
- The optional minimap (including player dots) is in Settings → Navigation.
- Currency appears briefly on changes; totals remain in Journal → Records.
- Journal defaults to Beginnings on first use, remembers its tab, and lets you
  pin one suggested activity. Unread story fragments are summarized.
- Map markers cluster nearby places; the discovered-place picker exposes every
  location individually for keyboard and touch use.
- Mobile emotes expand from one button. Reading panels have explicit Back buttons.
- Scheduled events remain in Journal → Daily; the HUD announces active events
  and countdowns only within 30 minutes.

The loading screen paints before the game module runs. The production build
caches Three.js separately from game code. The multiplayer module loads
after entry. Initial terrain and forest construction is synchronous. Grass
and small ground details regenerate in a moving window around the camera.

## Movement polish

Desktop jumping accepts a press up to 140 ms before landing and allows a
100 ms grace period after leaving a ledge. A jump consumes that grace period,
so it cannot be used for double jumps. Pausing, losing focus, and teleporting
clear queued jump input. Walking off a ledge correctly clears grounded state.

## Validation

Run the test suite and both builds before publishing. The tests check route
clearance, portal landings, the lantern reward, mesh batching, the light limit,
and agreement between sampled ground heights and raycast terrain triangles.

To check rendering, walk from the gate through the campus, visit the pond
and cave, then warp to the peaks. Test each graphics setting on a phone and
desktop. Check frame times after shader compilation and again while moving
between forest tiles. Mesh counts alone cannot predict frame rate.

## Northkeep Castle

Enter the west courtyard stair to reach the Undercroft. Look for brass
diamonds. Use E or the touch interaction button to inspect an amber seal.
The upper end gives a clue. The lower end opens the route and takes you
through it. Green seals stay usable in both directions on this browser.
The Story tab lists unlocked connections. The original well, Deep Door,
royal vault and Deep Road still have their own unlocks.

<details>
<summary>Castle route guide (spoilers)</summary>

| From below | Returns to | Mechanism |
| --- | --- | --- |
| Crypt | Wine cellar | Funeral seal |
| Archive | Royal library | Blue volume |
| Forge | Kitchen | Coal hoist |
| Fungal Grotto | North rampart | Watch ladder |
| Sump | Cistern | Overflow wheel |

Enter the pump room from the west wall of the Cistern. Turn the wheel to
raise the Cell Block grate. Three more routes are open from the start.
The ore rails connect the Grotto to the Gallery, the bell passage joins
the Forge to the Archive, and the net passage links the Sump to the Rest.

</details>

## Basement camera

Desktop and touch share an orbit camera that respects underground floors.
Walls, floors, and the undercroft ceilings shorten the camera boom while
preserving the requested view angle. The camera eases back out after an
obstruction and hides the avatar at very short distances so it cannot fill
the view. Changing camera mode preserves the character's underground height.

For a visual regression check, run the development server and open
`/new_build/tests/camera-preview.html`. This loads the actual castle geometry
and Deep Halls with a stationary avatar, room picker and viewing angles, without requiring
pointer lock or joining multiplayer. Check horizontal, upward and downward
views beside walls and at the entrance to the undercroft.
