# Song vote

Live song voting for a service: the room votes on the next song between songs, when the operator opens the vote.

| Page | Who uses it |
|---|---|
| `/` | Everyone's phone (what the QR code opens) |
| `/screen` | Big screen: QR code, live bars, winner |
| `/operator` | Whoever runs Playback. Needs the PIN |
| `/link` | A computer at church, in Chrome. Sends winners to Playback over MIDI. Needs the PIN |

## Run it

Needs Node 18 or newer. There is nothing to install.

    OPERATOR_PIN=choose-one node server.js

It prints the addresses to open. Without `OPERATOR_PIN` it makes up a new PIN each start.

- **On a laptop at church:** phones must be on the same Wi-Fi, and that Wi-Fi must let devices reach each other. Many guest networks block this, so test it.
- **On a web host:** any host that runs a Node server works. Run **one** instance only, with start command `node server.js`. Set `OPERATOR_PIN` and `PUBLIC_URL` (e.g. `https://example.com`), which the QR code uses. If the host puts idle apps to sleep, open the page a few minutes early.

## Change the songs

Edit `songs.json` and restart. With no `opener`, the first vote picks the opening song; add `"opener": { "era": "", "title": "", "key": "" }` to start with a fixed one instead. Each era takes 2 to 4 songs. `default` is the song that wins if nobody votes or it is tied for the lead (0 is the first). `key` is optional and shows on the operator page.
After changing songs, press "Clear all votes and start over" on the operator page.

## Lyric slides

`node slides/make.js` makes a numbered folder of 1920x1080 pictures per song in `slides/out/`, plus `cue-sheet.csv` listing which words go with which slide. It needs Playwright with Chromium.

- Put lyrics in `slides/lyrics/`, named after the song: "Way Maker" is `way-maker.txt`.
- One line per sung line. A blank line starts a new page. Repeat a chorus as often as you sing it.
- `@credit ...` on its own line prints on the title slide.
- Songs without a file there use stand-in hymn verses from `slides/sample-lyrics/`, marked STAND-IN WORDS. The script lists any still in use.
- `slides/lyrics/` is kept out of git because this repo is public and most lyrics are copyrighted.

Each song is a title slide, one slide per line, then blank paper to hold on while the pad rings. The paper itself comes from `python3 slides/paper.py`, and `node slides/make.js --textures` rebuilds the ink wear on the voting pages.

## Starting songs in Playback automatically

Open `/link` in Google Chrome on a computer that has a MIDI connection to Playback, over https or on `localhost` (Chrome blocks MIDI elsewhere).

1. **MIDI connection.** Playback on the same Mac: choose "Playback Port 1", which Playback creates itself, to send songs. To receive cues, turn on the IAC Driver in Audio MIDI Setup and listen on "IAC Driver Bus 1"; in Playback, Settings, MIDI, set Aux 1 to that port on channel 16. Playback on an iPad: use a MIDI network session.
2. Choose the connection on the page.
3. In Playback, choose Edit, MIDI Mapping. Tap a song's title, then press Send beside that song on the page. Needs Playback Premium. Mappings belong to that setlist on that device, so do this after the songs are final.
4. Press **Go live**.

When a vote closes, the page sends the winning song's note once. According to MultiTracks, a song picked while another is playing starts when the current section ends. Opening, reloading or reconnecting the page never starts a song.

Optional: MIDI cues in Playback can mark a song as started and close a vote. They never open one. The page lists them.

Everything uses channel 16.

Tested with Playback 8.7.2 on a Mac, using this page and real votes:

- With a song playing, the next song's note queues it, and it starts when the current section ends.
- With nothing playing, the note only selects the song. Teach Playback the Play button too, and set "When nothing is playing yet" to Play. That starts it. Play also pauses, so it must only be sent when nothing is playing.

Not yet tested: cues coming back from Playback. Playback does not save MIDI cues to its cloud, so set them up on the Mac used for the service.

## Winner on the confidence monitor

`node stage.js 192.168.1.50:1025` shows "NEXT: Friend of God" on ProPresenter's stage screen when a vote closes, and clears it when the song starts. Lyrics are not affected. Run it on a computer on ProPresenter's network, and leave it open.

1. In ProPresenter, turn on Settings, Network, and use the address and port shown there.
2. Add a Stage Message to the stage layout, next to the lyrics.
3. Add `--test` to the command to show a test message.

It watches the live site unless you add another address at the end. Tested against a stand-in for ProPresenter, not ProPresenter itself.

## Lyrics on phones

`stage.js` can also put each line on everyone's phone as it is sung. It asks for the operator PIN when it starts; press Return to skip lyrics.

- It follows the slide ProPresenter is showing, so no extra cues are needed. The slides must be the ones made by `slides/make.js`, in order: title, one slide per line, blank paper. The presentation must be named after the song ("Amazing Grace" or "16-amazing-grace").
- Words come from `slides/lyrics/` on the computer running it, which stays out of git. Stand-in words are never sent to phones.
- Votes open as a sheet under the words. After voting it shrinks to one line.
- If that computer or ProPresenter stops answering, the words leave the phones after about 25 seconds.
- Check that your lyric license covers showing words on people's phones.

Tested against a stand-in for ProPresenter, not ProPresenter itself. Before the service, check that the line on a phone matches the screen: this assumes ProPresenter counts slides from 0.

## Running the show

1. Put `/screen` up with the QR code.
2. During the welcome, **Open vote 1** to pick the opening song.
3. To end a vote, press **Close in 30 seconds**. The vote locks itself. During a song, do this about a minute before it ends.
4. When the winner starts in Playback, tap **Song started**. After the song, open the next vote when the MC says "vote now". Repeat.
5. After the last vote, its winner is the last song. Press **Last song started**, then show the thank you screen when it ends.

The big screen and ProPresenter are not controlled from here. Songs can start by themselves; see below.

One vote per browser. Someone determined could vote again from a private tab.

## Photos on phones

While a song is on, phones show photos from that song's era, and people can tap hearts that float up on every phone. The vote slides up when the countdown starts, then the winner takes over. Everyone sees the same photo at the same time.

Photos of people never go in this public repo (`photos/*/` is ignored). Sort the originals into folders that start with the era's number, then make small copies without location data (macOS):

    swiftc -o /tmp/prepare photos/prepare.swift && /tmp/prepare "$HOME/Desktop/Church Photos" photos

Restart the server afterward. Photos are only handed out while their song is on. An era without photos borrows another era's. With any photos in place, phones never show lyrics.

Tests: `npm test`
