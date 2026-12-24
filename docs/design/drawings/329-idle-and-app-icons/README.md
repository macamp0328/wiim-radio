# On Air: the idle tab icon and the app icon (#329)

> **Where it stands:** **Waiting for Miles.** Nothing in the product has changed.
>
> Issue [#329](https://github.com/macamp0328/wiim-radio/issues/329). The same page as a browser draws it: [`page.html`](page.html).

Only the stations have colour (#228), and two icons are still orange, close to KEXP: the tab's with nothing
playing and the installed app's. While a station plays the tab takes its colour, and that stays in every option.

<img src="img/all.webp" width="427" alt="Today and options A, B and C side by side: the app icons, and the tab icons idle and playing">

*Today, A, B and C side by side*

## The options

- **A. Cream key (my pick).** Idle, the tab is a cream key with its lamp dark, like every page key. The app is
  today's boombox on a cream burst, its handle no longer red.
  - **Gains:** one rule everywhere: cream is the page, colour is a station. The boombox you chose stays.
  - **Costs:** on a light home screen it is the quietest of the three.
- **B. Off the air.** Idle, the key is the grey of the unlit ON AIR letters. The app is the boombox at night.
  - **Gains:** the clearest "nothing is on" in a tab. The boombox stands out on a light home screen.
  - **Costs:** on a dark tab bar the idle key is faint, and on a dark home screen so is the edge of the icon.
- **C. One key (the most reduced).** The app is one large key with its lamp lit, the tab's own shape. Idle, the
  tab's lamp is an empty ring.
  - **Gains:** the tab and the app are plainly the same thing, and it reads at any size.
  - **Costs:** the boombox is gone from the home screen, which undoes half of your pick in "Icons"
    (`decisions.md`, section 15). On a dark home screen the dark ground all but disappears.

A tab and an app icon from different columns can be mixed. All three keep the small coloured speakers and station
keys of the boombox (C has none): I read them as a drawing of a radio, not as the page's colour. If you want those
cream too, say so.

The yellow of KXLU is the station nearest to a cream idle key. In A and C the yellow and the red lamp still set
it well apart.

<img src="img/today.webp" width="427" alt="Today: the orange icons on home screens and tabs">

<img src="img/a-cream-key.webp" width="427" alt="A: cream key, on home screens and tabs">

<img src="img/b-off-the-air.webp" width="427" alt="B: off the air, on home screens and tabs">

<img src="img/c-one-key.webp" width="427" alt="C: one key, on home screens and tabs">

## An icon already on a home screen

From Chrome's own account of [how it updates installed web apps](https://developer.chrome.com/blog/improvements-to-web-app-updates)
(from Chrome 144, not tried on your phone):

- Chrome looks at the icons again only if the manifest's list of them changes, so the new pictures need **new file
  names**. The app keeps its `id`, so it stays the same installed app.
- A change this large is **not applied by itself**: the ⋮ menu offers "Review app update", and whoever installed it
  may accept or ignore it. Until they accept, the orange icon stays.
- A shortcut that is not an installed app (the house's plain `http` page, "Add to Home screen") should keep its old
  picture until it is removed and added again. An iPhone is, as far as I know, the same.

## Tinted, one-colour icons

On Air ships no one-colour icon, and as far as I could find Chrome does not use one from a web app. A phone set to
tint icons may recolour the picture itself; the row in the drawing is my approximation of that, not a screenshot.

## If one is picked

`web/src/features/player/tabIcon.ts` (the idle colours), `web/icons/tab.svg`, `app.svg`, `app-maskable.svg`, then
`npm run icons`, the new file names in the manifest, and the two lines in `decisions.md` and `tokens.md` that say
the icons keep #254's pick.

The pictures are drawn with the tab icon's own shapes and today's app drawing. The home screens, their other icons
and the tab bars are stand-ins.
