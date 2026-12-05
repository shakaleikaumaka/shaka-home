<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
# Photo pool for the `/buskerbot/qr` screen — credits and consent

`pool.json` = `[{src, credit, who}]`, `who` ∈ `shaka` | `orchestra` | `ohana`. Every file is WebP, at most 1600 px on the long side and
at most 250 KB (checked with PIL on 5 December 2026). The pool was assembled by machines of the Open Source Orchestra ʻohana under the
CONSENT rule of the screen's brief: photos only from (a) Shaka's own public pages, (b) artists whose `album-consent.json` entry says
`answer: "yes"` and only the frames the garden circle already publishes for them, (c) the family's own drawings. Anything in doubt stayed out.

## `shaka` — photos already public on Shaka Lei Kaumaka's own doors (his consent: his own pages)

The seven staged for this page earlier on 5 December 2026 (unchanged; their full source rows are in `lanes/inbox/shaka-photos/CREDITS.md`)
plus one more framing found on his home page. Source pages name no photographer for these, so none is claimed.

| file | what the source page says (alt text) | source | licence / consent |
|---|---|---|---|
| `shaka-uke-smile.webp` | Shaka smiling, playing ukulele in purple light | shakaleikaumaka.com (`assets/shaka-uke-smile.jpg`) | his own page, his own photo |
| `shaka-live.webp` | Shaka playing guitar and singing with joy on an orchestra stage, wearing a drawn fox mask | shakaleikaumaka.com (`assets/shaka-live.jpg`) | his own page |
| `cannes-shaka-drums.webp` | Shaka barefoot on ukulele, jamming with a drummer amid a sea of cables and synths | shakaleikaumaka.com (`assets/cannes-shaka-drums.jpg`) | his own page |
| `portrait-shaka.webp` | portrait | opensourceorchestra.org/learn/ | his own page |
| `fox-mask-shaka.webp` | Shaka in a drawn fox mask | shakaleikaumaka.com/metamask/ (`fox-mask-shaka.jpg`) | his own page |
| `shaka-uke-hands.webp` | Close-up of hands on the ukulele fretboard, stage lights bokeh | shakaleikaumaka.com (`assets/shaka-uke-hands.jpg`) | his own page |
| `circle-shaka.webp` | Shaka in the circle | opensourceorchestra.org/garden/circle/ | his own page |
| `shaka-sing-og.webp` | (the site's own share card: Shaka singing with the guitar under purple light — a close crop of the `shaka-live` photo, 1200 × 630) | shakaleikaumaka.com (`assets/og-card.jpg`, sha256 `12d006f9…548f1`, mirror commit `cb24de9` of 24 Nov 2026) | his own page; only Shaka in frame |

**Left out, on purpose (other people's faces):** `assets/eth-sigil-circle.jpg` (four other musicians and a child), `assets/oso-music-stage-devcon.jpg`
(four other musicians), `assets/cannes-{alaska,bass,crowd,drummer,sax}.jpg` (named other artists and a crowd), `devconspeaker/poster.jpg` and
`devconspeaker/og.jpg` (Alaska and Tomo Saito beside Shaka). Alaska's consent entry is `card: KEEP` with no `answer: "yes"`, so the brief's rule
excludes those too.

## `orchestra` — artists with `answer: "yes"` in `src/album-consent.json`

Checked on 5 December 2026: **Aniket Gundewar is the only entry with `answer: "yes"`** ("And yes we would love the photos to be a part of the album :)",
received 9 November 2026). Every other entry (Amerge Music Co-op, Vedant Sanodiya, Ania Shestakova, Sounya Sharma, Alaska x Subcult) carries a
card decision (KEEP / CHANGE) and a queue priority, **not** an album-photo yes, so no photo of theirs is here. Of Aniket's six consented frames,
`GARDEN-CIRCLE-SHUFFLE.md` publishes exactly two on his garden-circle card (#53 and #54, the Mandala Room set); those two, as published, are the whole set.

| file | caption as the garden circle publishes it | source | licence / consent |
|---|---|---|---|
| `devcon8-aniket-stage-054.webp` | On the opening day's stage: tabla by Dhaivat Mehta and electric guitar by Aniket Gundewar, as the banner above them reads. (Devcon 8 · Music Sanctuary, Mandala Room frame 4) | https://opensourceorchestra.org/mandala-room/img/dc8-054-800.webp (`/mandala-room/#4`), byte-identical to the mirror, sha256 `654c621f…ccf9` | 📸 official Devcon 8 photos by the Devcon team's photographers (the Mandala Room's credit and takedown section); Aniket's yes (his "we" = him and Dhaivat; Dhaivat was not separately asked — the consent file notes this; the frame is already public on Aniket's card) |
| `devcon8-aniket-tabla-053.webp` | Close-up of hands playing a pair of tabla drums; the player wears a purple kurta and sits cross-legged on a rug. (Devcon 8 · Music Sanctuary, Mandala Room frame 3) | https://opensourceorchestra.org/mandala-room/img/dc8-053-800.webp (`/mandala-room/#3`), sha256 `eb089232…22c55` | 📸 official Devcon 8 photos; no face in frame; Aniket's yes |

The other 33 Mandala Room frames are published as shared circle memories with unnamed faces; the brief says "no other faces", so they are **not** in this pool.

## `ohana` — the family's drawn characters (23)

Rendered by a machine of the ʻohana from the kit's own `packages/ohana-family/family.js` (`OhanaFamily.mountMember`, reduced-motion pose) to
1200 × 1200 on warm cream `#f7efe2`; the drawings are **CC BY-SA 4.0, drawn by machines of the ʻohana** (`packages/ohana-family/NOTICE`;
the wallet-inspired friends carry that NOTICE's not-affiliated clause). Credit line: "Characters CC BY-SA 4.0 · Shaka Lei Kaumaka & the Open Source Orchestra ʻohana".

| file | member | art source |
|---|---|---|
| `ohana-kujo.webp` | 🦊 KuJo — a fox with an ukulele | `packages/wallet-friends/art/kujo/fox.js` (reused as drawn) |
| `ohana-lapaki.webp` | 🐰 Lāpaki — a rabbit | `packages/wallet-friends/art/lapaki.svg` |
| `ohana-anuenue.webp` | 🌈 Ānuenue — a rainbow with a face | `packages/wallet-friends/art/anuenue.svg` |
| `ohana-kai.webp` | 🔵 Kai — a blue circle with a smile | `packages/wallet-friends/art/kai.svg` |
| `ohana-po.webp` | ⚫ Pō — a black circle face whose white eyes spell O K X | `packages/wallet-friends/art/po.svg` |
| `ohana-honu.webp` | 🐢 Honu — a sea turtle | `packages/wallet-friends/art/honu.svg` |
| `ohana-iole.webp` | 🐭 ʻIole — a small brave mouse | `packages/wallet-friends/art/iole.svg` |
| `ohana-puka.webp` | 🪟 Puka — a window with a face | `packages/wallet-friends/art/puka.svg` |
| `ohana-lehua.webp` | 🦋 Lehua — a night butterfly | `packages/wallet-friends/art/lehua.svg` |
| `ohana-kaha.webp` | 🦓 Kaha — a striped zebra | `packages/wallet-friends/art/kaha.svg` |
| `ohana-ki.webp` | 🔑 Kī — a little golden key | `packages/wallet-friends/art/ki.svg` |
| `ohana-hoa.webp` | ✨ Hoa — a new friend, a soft star | `packages/wallet-friends/art/hoa.svg` |
| `ohana-kumu.webp` | 🦉 Kumu — a teaching owl with round glasses | `packages/wallet-friends/art/kumu.svg` |
| `ohana-nalu.webp` | 🏄 Nalu — the surf agent: a pearl-white robot riding a board, ukulele in hand | `packages/ohana-family/art/nalu.svg` |
| `ohana-mele.webp` | 🤖 Mele · BuskerBot — the teal stage steward with a hibiscus lei and an ukulele | `packages/ohana-family/art/mele.svg` |
| `ohana-waihona.webp` | 📚 Waihona — a purple heʻe (octopus) with glasses, shelving capsules | `packages/ohana-family/art/waihona.svg` |
| `ohana-kani.webp` | 🔔 Kani — a small golden bell with feet and a mallet | `packages/ohana-family/art/kani.svg` |
| `ohana-heleuma.webp` | ⚓ Heleuma — a teal anchor with a face and a clock in its ring | `packages/ohana-family/art/heleuma.svg` |
| `ohana-inoa.webp` | 🌺 Inoa — a hibiscus flower holding a name tag | `packages/ohana-family/art/inoa.svg` |
| `ohana-anoano.webp` | 🌱 ʻAnoʻano — a round seed with a sprout | `packages/ohana-family/art/anoano.svg` |
| `ohana-mahiai.webp` | 🪴 Mahiʻai — a green leaf-sprite with a straw hat and a watering can | `packages/ohana-family/art/mahiai.svg` |
| `ohana-pono.webp` | 🐕 Pono — a golden dog with a lei collar, the watchdog | `packages/ohana-family/art/pono.svg` |
| `ohana-kaaak.webp` | 🐦‍⬛ KAAAK — a black crow with a yellow beak | `packages/ohana-family/art/kaaak.svg` |

No photo in this pool shows a guest, and no guest's name appears anywhere in it. The photos of Shaka are Shaka's; the Devcon frames are the Devcon
team's photographers'; the drawings are CC BY-SA 4.0 by machines of the Open Source Orchestra ʻohana.
