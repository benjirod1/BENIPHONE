# Song vote

Live song voting for a service: the room votes on the next song while you play the current one.

| Page | Who uses it |
|---|---|
| `/` | Everyone's phone (what the QR code opens) |
| `/screen` | Big screen: QR code, live bars, winner |
| `/operator` | Whoever runs Playback. Needs the PIN |

## Run it

Needs Node 18 or newer. There is nothing to install.

    OPERATOR_PIN=choose-one node server.js

It prints the addresses to open. Without `OPERATOR_PIN` it makes up a new PIN each start.

- **On a laptop at church:** phones must be on the same Wi-Fi, and that Wi-Fi must let devices reach each other. Many guest networks block this, so test it.
- **On a web host:** any host that runs a Node server works. Run **one** instance only, with start command `node server.js`. Set `OPERATOR_PIN` and `PUBLIC_URL` (e.g. `https://example.com`), which the QR code uses. If the host puts idle apps to sleep, open the page a few minutes early.

## Change the songs

Edit `songs.json` and restart. Each era takes 2 to 4 songs. `default` is the song that wins if nobody votes or it is tied for the lead (0 is the first). `key` is optional and shows on the operator page.
After changing songs, press "Clear all votes and start over" on the operator page.

## Running the show

1. Put `/screen` up with the QR code.
2. Start the opener in Playback, then **Open vote 1**.
3. About a minute before the song ends, press **Close in 30 seconds**. The vote locks itself.
4. Start the winner in Playback, then **Open next vote**. Repeat.
5. After the last vote: closing song, then the thank you screen.

This does not control Playback or ProPresenter. The operator starts each winning song by hand.

One vote per browser. Someone determined could vote again from a private tab.

Tests: `npm test`
