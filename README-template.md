# yt-search

YouTube search API and command-line tool. This repository is based on [talmobi/yt-search](https://github.com/talmobi/yt-search), originally created by Talmo Christian.

## What changed

- Fixed `Header overflow` errors in YouTube searches and video lookups by increasing the response header limit for requests made by this library.
- Added support for YouTube’s newer playlist layout, including video titles, durations, thumbnails, and channel links.
- Added a playlist parser regression test and updated live tests for current YouTube playlists and channel results.

## Installation

```bash
git clone https://github.com/2MPP/yt-search.git
cd yt-search
npm install
npm run build
```

## Easy to use
```javascript
const yts = require( './' )
%f_search%
```

###### output
```javascript
%f_search_output%
```

#### single video
```javascript
%f_video%
```
###### output
```javascript
%f_video_output%
```

#### single playlist
```javascript
%f_playlist%
```
###### output
```javascript
%f_playlist_output%
```

## CLI Usage (interactive)
```bash
node bin/cli.js superman theme
```

If you have `mpv` installed, yt-search can directly play yt videos (or audio only)
```bash
yt-search-video Dank Memes Videos
yt-search-audio Wagner
```

If you don't have `mpv` installed, you can alternatively try installing `yt-play-cli`
```bash
npm install -g yt-play-cli
```

see: https://github.com/talmobi/yt-play


## About
Simple function to get youtube search results.

## Why
Not sure..

## How
Using HTTP requests and parsing the results with [cheerio](https://github.com/cheeriojs/cheerio).

CLI interactive mode with [node-fzf](https://github.com/talmobi/node-fzf)

## Options
```bash
var opts = { query: 'superman theme' }
yts( opts, function ( err, r ) {
	if ( err ) throw err
	console.log( r.videos ) // video results
	console.log( r.playlists ) // playlist results
	console.log( r.channels ) // channel results
	console.log( r.live ) // live stream results
} )

var opts = { videoId: 'e9vrfEoc8_g' }
yts( opts, function ( err, video ) {
	if ( err ) throw err
	console.log( video ) // single video metadata
} )

var opts = { listId: 'PL7k0JFoxwvTbKL8kjGI_CaV31QxCGf1vJ' }
yts( opts, function ( err, playlist ) {
	if ( err ) throw err
	console.log( playlist ) // single playlist metadata
	console.log( playlist.videos ) // playlist videos
} )
```

## Alternatives
[ytsr](https://www.npmjs.com/package/ytsr)

## Test

Build the package and run the offline checks used by GitHub Actions and `npm publish`.

```
npm test
```

Run the live YouTube checks separately with `npm run test:live`. These checks depend on current search results and playlist contents.

## Development / Debugging
Modify `debug.js` by adding another mXX function and calling it at the top.

Run with the debug flag ex: `DEBUG=1 node debug.js`

The HTML response received by yt-search is written to `dasu.response`.

Prettify `dasu.response` for easier debugging ex: `prettier --parser html`
-- save it as a temporary file so it's not overwritten when you call the
debug fn again if necessary ex: `pewdiepie.channel` or `superman.results`

Most/all relevant data for parsing is found in the results inside the
`ytInitialData` object.

We're using `jsonpath-plus` for resilient parsing of the `ytInitialData`
object that is subject to continuous modifications by YouTube.
