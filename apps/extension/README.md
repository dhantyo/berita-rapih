# Browser extension (Chrome, Edge, Firefox, Brave, Opera, Vivaldi)

On a computer, Berita Rapih runs on its own whenever you open an article from a supported site. On Android it works the same in Edge and Firefox.

## Install

From the store for your browser:

- [Chrome Web Store](https://chromewebstore.google.com/detail/cnpcdeijcckcobfngmglmdfgfcdlnglc) (also Brave, Opera, Vivaldi)
- [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/bhdciokajcobbbajokfomgjoonofcdbj)
- [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/berita-rapih/)

The store keeps it up to date. Site fixes arrive on their own within a day, without an update.

### By hand (testing a release before the stores have it)

1. Download **berita-rapih-extension-….zip** from the [Releases](https://github.com/dhantyo/berita-rapih/releases/latest) page and unzip it.
2. Open `chrome://extensions` (Brave: `brave://extensions`, Edge: `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped folder.

A copy installed this way doesn't update itself: when a new version is out, a box appears above the article (**"Berita Rapih … sudah tersedia"**). Download the new zip, replace the folder's contents and click ↻ on the extension card. Store installs never show that box.

## For developers

1. `npm run build` writes `content.js` and `manifest.json` here.
2. Load this folder unpacked as above. The DevTools console shows `[sapuberita]` debug logs.
3. After changing code or rules, run `npm run build` again and click ↻ on the extension card.

To test the **mobile** layouts (Tribun and Liputan6 serve different markup), turn on DevTools' device toolbar (Ctrl+Shift+M) and reload.
