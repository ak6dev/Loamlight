# Loamlight

An original voxel sandbox game that runs in a web browser. You wander, gather, build, glide and
wake eight cold beacons. Its name, blocks, art, places, creatures, sounds and music were all made
for this game. Nothing is copied from another game, and there are no image or sound files: every
texture, tree and note is made by the code when the game starts.

## Play

Double-click **`Play Loamlight.cmd`**. It opens the game in its own window on your fast graphics
card. It needs [Node.js](https://nodejs.org) and one of Brave, Chrome or Edge. Closing the game
window ends everything it started.

Other ways, which use whichever graphics card your browser is using:

- Open `index.html` in a current Chrome, Edge, Brave or Firefox.
- Run `node serve.mjs` and open http://localhost:5178.

Each of these keeps its own saved world, because the world is saved in the browser that shows it.
The game window's world and settings are in the `.player` folder here. Deleting that folder erases
them.

| Do this | With this |
|---|---|
| Walk, run, jump | W A S D, Shift, Space |
| Glide | Space again while in the air, then look down to dive or up to climb |
| Gather, place | Left mouse, right mouse |
| Fell a tree, plant one | Hold left on the trunk, place a seed on level ground |
| Choose a block, change brush size | 1 to 8 or the wheel, `[` and `]` |
| Undo | Z |
| Patterns, map, picture mode | E, M, P |
| Lantern, rest, hide everything | L, T, H |
| Fly, in free building | F |

Phones and gamepads work too.

## Choosing the graphics card

Open **Settings, Graphics card** in the game.

- **Started with `Play Loamlight.cmd`:** it lists the cards in the computer. Choosing the other one
  saves your world and opens the window again on that card.
- **In a browser or another program:** the game can only ask. The program showing the page decides,
  and on Windows most ignore the request. The setting says which card is really in use. To change
  it, open Windows Settings, System, Display, Graphics, choose that program, set it to High
  performance, then quit the program completely and open it again.

The title screen says so whenever the game is running on a slow chip.

## If the picture looks soft or slow

- **Settings, Detail** shows the level in use and how sharp the picture is.
- **Automatic** softens the picture while the computer is slow, for example in a low power mode, and
  sharpens it again afterwards. Pick a level yourself to keep full sharpness at all times.

## Where things are

| Folder | What is in it |
|---|---|
| `js/shared` | The land, blocks, places, plants and painted leaves. Also runs in the background workers |
| `js/gfx` | Light, sky, water, trees and the rest of the drawing |
| `js/game` | Player, building, creatures, quest, sound, saving and menus |
| `js/main.js` | Start-up, the main loop and the picture-mode viewpoints |
| `play.mjs` | Opens the game window on the chosen graphics card |

Good places to start changing things: block colours in `js/shared/materials.js`, buildings in
`js/shared/places.js`, tree shapes and colours in `js/gfx/trees.js`, leaves and grass in
`js/shared/painter.js`, and the colours of each hour in `js/gfx/day.js`.
