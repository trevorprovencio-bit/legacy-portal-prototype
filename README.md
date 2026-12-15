# Co-op parent portal prototype

A clickable prototype of a redesigned parent portal for a homeschool co-op. "Cedar Grove Co-op" and every name, class, price and message in it are sample data.

**Live site:** https://trevorprovencio-bit.github.io/legacy-portal-prototype/

Click around like a parent would, or use **All screens** in the bottom-left corner to jump anywhere.

## What's in it

| Area | Screens |
| --- | --- |
| Weekly essentials | Home, Schedule, a page for each class, Volunteering |
| Money and sign-ups | Payments, Checkout (one payment split to each teacher), Class registration (4 steps), Events, Order lunch |
| Everything else | Messages, Resources, sample PDF viewer, Account, Sign in |
| Phone | Home, Schedule, Find a shift, Pay, More |
| Marketing | Promo kit: announcement bar, featured banner, feature tiles, sidebar promo, event card |
| Admin (best guess) | Home, texts and announcements, teacher payouts, shift coverage |

## How it's built

A static site in `docs/`, served by GitHub Pages. No build step and no server.

- `index.html` loads the screens and the "All screens" menu.
- `boards.js` holds every screen's markup and behavior.
- `dc-lite.js` is a small script that draws a screen, runs its clicks and typing, and moves between screens.
- `img/` holds the photos.

## Photo credits

Free photos from [Unsplash](https://unsplash.com), used under the Unsplash License.
