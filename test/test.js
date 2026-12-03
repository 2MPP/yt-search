let yts = require( '../dist/yt-search.js' )

const fs = require( 'fs' )
const path = require( 'path' )

if ( !!process.env.debug ) {
  yts = require( '../src/index.js' )
}

// delay executions to avoid getting throttled by youtube
const _yts = yts
yts = async function ( o, c ) {
  let promise, _res, _rej

  if ( !c ) {
    promise = new Promise( function ( res, rej ) {
      _res = res
      _rej = rej
    } )
  }

  await new Promise( function ( res ) {
    setTimeout( res, 6000 )
  } )

  try {
    const r = await _yts( o )
    if ( c ) {
      c( undefined, r )
    } else {
      _res( r )
    }
  } catch ( err ) {
    if ( c ) {
      c( err )
    } else {
      _rej( err )
    }
  }

  return promise
}

const test = require( 'tape' )
const liveTest = process.argv.includes( '--offline' ) ? test.skip : test
const CHANNEL_SEARCH_FILTER = 'EgIQAg%253D%253D'

test( 'package API reads search, video, and playlist pages', async function ( t ) {
  const http = require( 'http' )
  const https = require( 'https' )
  const { once } = require( 'events' )
  const { promisify } = require( 'util' )
  const { gzipSync } = require( 'zlib' )

  const videoId = '_JzeIf1zT14'
  const listId = 'PLSwcuYF4r6MJHkUVYbDAekT7j0FvZ_B4X'
  const title = 'Example video'
  const searchData = {
    itemSectionRenderer: {
      contents: [
        { videoRenderer: {
          videoId,
          title: { simpleText: title },
          lengthText: { simpleText: '2:27' },
          viewCountText: { simpleText: '123 views' }
        } },
        { videoRenderer: {
          videoId: 'live-example',
          title: { simpleText: 'Example live stream' },
          viewCountText: { runs: [ { text: '7 watching' } ] }
        } },
        { channelRenderer: {
          channelId: 'example-channel',
          title: { simpleText: 'Example channel' },
          navigationEndpoint: { browseEndpoint: { canonicalBaseUrl: '/@Example' } }
        } }
      ]
    }
  }
  const videoData = {
    currentVideoEndpoint: { watchEndpoint: { videoId } },
    videoPrimaryInfoRenderer: { title: { simpleText: title } }
  }
  const playerData = { videoDetails: { lengthSeconds: '147', viewCount: '123', shortDescription: 'Example description' } }
  const playlistPage = fs.readFileSync( path.join( __dirname, 'stage/playlist-no-views.response-html' ) )
  const script = ( name, data ) => '<script>var ' + name + ' = ' + JSON.stringify( data ) + ';</script>'
  const pages = new Map( [
    [ '/results', gzipSync( script( 'ytInitialData', searchData ) ) ],
    [ '/watch', gzipSync( script( 'ytInitialData', videoData ) + script( 'ytInitialPlayerResponse', playerData ) ) ],
    [ '/playlist', gzipSync( playlistPage ) ]
  ] )

  const requests = []
  const server = http.createServer( function ( req, res ) {
    const url = new URL( req.url, 'http://127.0.0.1' )
    requests.push( url )
    const body = pages.get( url.pathname )
    if ( !body ) return res.writeHead( 404 ).end()
    res.writeHead( 200, {
      'content-type': 'text/html; charset=utf-8',
      'content-encoding': 'gzip',
      'x-fixture-padding': 'x'.repeat( 18 * 1024 )
    } )
    res.end( body )
  } )

  const get = https.get
  try {
    server.listen( 0, '127.0.0.1' )
    await once( server, 'listening' )
    const origin = 'http://127.0.0.1:' + server.address().port
    https.get = function ( url, options, callback ) {
      t.equal( url.hostname, 'www.youtube.com', 'request targets YouTube' )
      return http.get( new URL( url.pathname + url.search, origin ), options, callback )
    }

    const results = await promisify( _yts )( videoId )
    t.equal( results.videos[ 0 ]?.videoId, videoId, 'callback search returns video ID' )
    t.equal( results.videos[ 0 ]?.duration.seconds, 147, 'search result duration' )
    t.equal( results.videos.length, 1, 'live streams stay out of regular video results' )
    t.equal( results.live[ 0 ]?.watching, 7, 'live viewer count' )
    t.equal( results.channels[ 0 ]?.url, 'https://youtube.com/@Example', 'channel URL' )

    const video = await _yts( { videoId } )
    t.equal( video.videoId, videoId, 'promise lookup returns video ID' )
    t.equal( video.title, title, 'video title' )
    t.equal( video.duration.timestamp, '2:27', 'video lookup duration' )

    const playlist = await _yts( { listId } )
    t.equal( playlist.listId, listId, 'playlist lookup returns playlist ID' )
    t.equal( playlist.videos.length, 7, 'playlist includes its video entries' )
    t.deepEqual( requests.map( url => url.pathname ), [ '/results', '/watch', '/playlist' ], 'API makes one request to each route' )
    t.equal( requests[ 0 ]?.searchParams.get( 'search_query' ), videoId, 'search URL contains query' )
    t.equal( requests[ 1 ]?.searchParams.get( 'v' ), videoId, 'watch URL contains video ID' )
    t.equal( requests[ 2 ]?.searchParams.get( 'list' ), listId, 'playlist URL contains list ID' )
  } finally {
    https.get = get
    if ( server.listening ) await promisify( server.close.bind( server ) )()
  }
} )

liveTest( 'basic search', function ( t ) {
  t.plan( 5 )

  yts( 'philip glass koyaanisqatsi', function ( err, r ) {
    t.error( err, 'no errors OK!' )

    const list = r.videos

    const koyaani = list.filter( function ( song ) {
      const keep = (
        song.title.toLowerCase().indexOf( 'koyaani' ) >= 0 &&
        song.title.toLowerCase().indexOf( 'glass' ) >= 0 &&
        ( song.author.name === 'DJDumato' ) &&
        song.seconds > 100 &&
        song.duration.seconds > 100 &&
        song.views > ( 100 * 1000 )
      )

      // console.log( song )

      return keep
    } )[ 0 ]

    console.log( koyaani )

    t.ok( koyaani, 'found koyaani OK!' )
    t.equal( koyaani.videoId, '_4Vt0UGwmgQ', 'koyani video id equal!' )
    t.equal( koyaani.timestamp, '3:29', 'koyani video timestamp equal!' )
    t.ok( koyaani.description.indexOf(
      'Koyaanisqatsi: Life out of balance ∞ um documentário lan°ado em 1983 dirigido'
    ), 'koyani video timestamp equal!' )
  } )
} )

test( 'make sure CLI runs', function ( t ) {
  t.plan( 1 )

  const pkg = require( '../package.json' )
  const cp = require( 'child_process' )
  const path = require( 'path' )

  const prg = `${ process.execPath }`
  const bin = path.join( __dirname, '../bin/cli.js' )
  const args = [ bin, '-v' ]

  const buffer = []
  const spawn = cp.spawn( prg, args );

  spawn.stdout.on('data', function ( data ) {
    buffer.push(data)
  } )

  spawn.stderr.on('data', function ( data ) {
    buffer.push(data)
  } )

  spawn.on('close', function () {
    const output = buffer.toString().trim()
    t.equal( output, `${pkg.name}: ${pkg.version}`, 'cli -v OK' )
  } )
} )

liveTest( 'make sure no live streams show up in video results', function ( t ) {
  t.plan( 2 )

  yts( 'minecraft LIVE', function ( err, r ) {
    t.error( err, 'no errors OK!' )

    const list = r.videos
    t.plan( list.length * 2 + 1 + 1 ) // update plan count based on results
    list.forEach( function ( video ) {
      t.ok( video.views > 0, 'views OK!' )
      t.ok( video.ago, 'ago OK!' )
    } )

    t.ok( list.length > 0, 'found some videos among live OK!' )
  } )
} )

liveTest( 'videos, playlists and users/channels', async function ( t ) {
  t.plan( 3 )

  // Fri Oct 23 08:15:36 EEST 2020
  // looks like sometimes channel results don't show up, so combine a few
  // searches to try and ensure some show up
  const r1 = await yts( 'pewdiepie playlist' )
  const r2 = await yts( 'valkyrae channel' )

  const videos = r1.videos.concat( r2.videos )
  const channels = r1.channels.concat( r2.channels )
  const playlists = r1.playlists.concat( r2.playlists )

  t.ok( videos.length > 0, 'videos found' )
  t.ok( channels.length > 0, 'accounts/channels found' )

  t.ok( playlists.length > 0, 'playlists found' )
} )

liveTest( 'find live streams', function ( t ) {
  t.plan( 12 )

  yts( 'live streams', function ( err, r ) {
    t.error( err, 'no errors OK!' )

    const videos = r.videos
    const live = r.live

    t.ok( live.length > 0, 'live streams found' )

    const topLiveStream = r.live.sort( function ( a, b ) { return b.watching - a.watching } )[ 0 ]

    const descriptions = r.live.reduce( function ( a, c ) {
      return a + c.description
    }, '' )
    t.ok( descriptions.length > 3, '(all) descriptions probably OK!' )

    t.equal( topLiveStream.type, 'live', 'type "live" OK!' )
    t.ok( topLiveStream.videoId.length > 4, 'videoId probably OK!' )
    t.ok( topLiveStream.url.indexOf( 'http' ) >= 0, 'url probably OK!' )

    t.ok( topLiveStream.description.length >= 0, 'description probably OK!' )

    t.ok( topLiveStream.image.indexOf( 'http' ) >= 0, 'image probably OK!' )
    t.ok( topLiveStream.watching >= 1, 'watching probably OK!' )
    t.ok( topLiveStream.author, 'author probably OK!' )
    t.ok( topLiveStream.author.name, 'author name probably OK!' )
    t.ok( topLiveStream.author.url.indexOf( 'http' ) >= 0, 'author url probably OK!' )
  } )
} )

liveTest( 'test order and relevance', function ( t ) {
  t.plan( 2 )

  const opts = {
    search: "Josh A & Jake Hill - Rest in Pieces (Lyrics)"
  }

  yts( opts, function ( err, r ) {
    t.error( err, 'no errors OK!' )

    const topVideos = r.videos.slice( 0, 5 )

    let hasTitle = false
    topVideos.forEach( function ( v ) {
      if ( v.title.match( /josh.*jake.*hill.*rest.*piece.*lyric/i ) ) {
        hasTitle = true
      }
    } )

    t.ok( hasTitle, 'relevance and order OK' )
  } )
} )

liveTest( 'test non-en same top results and duration parsing', function ( t ) {
  t.plan( 4 )

  const opts = {
    search: "Josh A & Jake Hill - Rest in Pieces (Lyrics)"
  }

  yts( opts, function ( err, r ) {
    t.error( err, 'no errors OK!' )

    const topVideo = r.videos[ 0 ]

    yts( {
      search: opts.search,
      hl: 'fi'
    }, function ( err, r ) {
      t.error( err, 'no errors OK!' )

      const videos = r.videos

      t.equal( topVideo.title, videos[ 0 ].title, 'top result title the same!' )
      t.equal( topVideo.duration.timestamp, videos[ 0 ].duration.timestamp, 'top result timestamp the same!' )
    } )
  } )
} )

liveTest( 'search by video id', function ( t ) {
  t.plan( 3 )

  const opts = {
    search: "_JzeIf1zT14"
  }

  yts( opts, function ( err, r ) {
    t.error( err, 'no errors OK!' )

    const video = r?.videos.find( result => result.videoId === opts.search )
    t.equal( video?.videoId, opts.search, 'search returned the requested video ID' )
    t.ok( /josh.*jake.*hill.*rest.*piece.*lyric/i.test( video?.title ), 'video title matched' )
  } )
} )

liveTest( 'video metadata by id', function ( t ) {
  t.plan( 14 )

  yts( { videoId: 'e9vrfEoc8_g' }, function ( err, video ) {
    t.error( err, 'no errors OK!' )

    const MILLION = 1000 * 1000

    t.equal( video.title, 'Superman Theme', 'title' )
    t.equal( video.videoId, 'e9vrfEoc8_g', 'videoId' )
    t.equal( video.url, 'https://youtube.com/watch?v=e9vrfEoc8_g' )

    t.equal( video.timestamp, '4:13', 'timestamp' )

    t.equal( video.seconds, 253, 'seconds (duration)' )

    t.ok(
      (video.description === 'The theme song from Superman: The Movie') ||
      (video.description === 'The theme song from Superman: The Movie.')
    , 'description' )

    t.ok( video.views > ( 35 * MILLION ), 'views over 35 Million' )

    t.ok(
      video.genre === 'music' || video.genre === ''
    , 'genre is music' )
    if (
      (video.genre !== 'music') &&
      (video.genre === '')
    ) {
      t.comment( 'warn: genre/category unavailable' )
    }
    t.equal( video.uploadDate, '2009-7-27', 'uploadDate' )

    const years = new Date( Date.now() - new Date( '2009-7-27' ) ).getFullYear() - 1970
    t.ok( [ `${years} years ago`, `${years}y ago` ].includes( video.ago ), 'relative upload age' )

    // t.equal( video.author.id, 'Redmario2569', 'author id' )
    // t.equal( video.author.url, 'https://youtube.com/user/Redmario2569', 'author url' )
    // Sun Jan 31 13:33:55 EET 2021 it's inconsistent which url youtube servers
    // give, could be either at the moment, they're maybe slowly deprecating
    // user/xxx urls
    // const urlOK = (
    //   video.author.url === 'https://youtube.com/user/Redmario2569' ||
    //   video.author.url === 'https://youtube.com/channel/UCARqIOgzDc-UUAREIitbBwA' ||
    //   video.author.url === 'https://www.youtube.com/@Redmario2569'
    // )
    t.equal( video.author.url, 'https://youtube.com/@Redmario2569', 'author url' )

    t.comment(video.image)
    t.ok( video.image.indexOf('https://i.ytimg.com/vi/e9vrfEoc8_g/') >= 0, 'image' )
    t.equal( video.image, video.thumbnail, 'common alternative' )
  } )
} )

liveTest( 'video metadata by faulty/non-existing id', function ( t ) {
  t.plan( 1 )

  yts( { videoId: 'X9vrfEoc8_g' }, function ( err, video ) {
    t.ok( err, 'video unavailable ok' )
  } )
} )

liveTest( 'video metadata by id -ObdvMkCKws (special character "-" at beginning of id)', function ( t ) {
  t.plan( 7 )

  yts( { videoId: '-ObdvMkCKws' }, function ( err, video ) {
    t.error( err, 'no errors OK!' )

    const MILLION = 1000 * 1000

    t.ok( video.title.indexOf("Top 20 Most Popular Songs by NCS") >= 0, 'title ok' )
    t.equal( video.videoId, '-ObdvMkCKws', 'videoId' )

    t.equal( video.timestamp, '1:12:47', 'timestamp' )
    t.equal( video.seconds, 4367, 'seconds (duration)' )

    t.ok( video.description.indexOf( 'Top NCS full' ) >= 0, 'description ok' )

    t.ok( video.views > ( 30 * MILLION ), 'views over 30 Million' )
  } )
} )

liveTest( 'video metadata by id _JzeIf1zT14', function ( t ) {
  t.plan( 13 )

  yts( { videoId: '_JzeIf1zT14' }, function ( err, video ) {
    t.error( err, 'no errors OK!' )

    const MILLION = 1000 * 1000

    t.comment(video.title)
    t.ok(
      (video.title === 'Josh A & Jake Hill - Rest in Pieces (Lyrics)' ) ||
      (video.title === 'Josh A & Jake Hill - Rest in Pieces Lyrics' ) ||
      'title' )
    t.equal( video.videoId, '_JzeIf1zT14', 'videoId' )
    t.equal( video.url, 'https://youtube.com/watch?v=_JzeIf1zT14' )

    t.comment(video.timestamp)
    t.ok(
      ( video.timestamp === '2:27' ) ||
      ( video.timestamp === '2:32' )
      , 'timestamp ok')
    t.equal( video.seconds, 147, 'seconds (duration)' )

    t.ok(
      (video.description.indexOf( 'Produced by: Josh' ) >= 0) || (
        (video.description.indexOf( 'Subscribe & turn ON' ) >= 0) &&
        (video.description.indexOf( 'Subscribe & turn ON' ) < 10)
      )
      , 'description' )
    if (
      (!video.description.indexOf( 'Produced by: Josh' ) >= 0) &&
      (video.description.indexOf( 'Subscribe & turn ON' ) >= 0) &&
      (video.description.indexOf( 'Subscribe & turn ON' ) < 10)
    ) {
      t.comment( 'warn: full video description not available' )
    }

    t.ok( video.views > ( 1 * MILLION ), 'views over 1 Million' )

    t.ok(
      video.genre === 'music' || video.genre === ''
    , 'genre is music' )
    if (
      (video.genre !== 'music') &&
      (video.genre === '')
    ) {
      t.comment( 'warn: genre/category unavailable' )
    }

    t.equal( video.uploadDate, '2018-10-12', 'uploadDate' )

    // t.equal( video.author.id, 'UCF7YjO3SzVUGJYcXipRY0zQ', 'author id' )
    t.equal( video.author.url, 'https://youtube.com/@DesazMusicYt', 'author url' )

    // TODO test fails sometimes?
    t.comment( video.image )
    t.ok( video.image.indexOf('https://i.ytimg.com/vi/_JzeIf1zT14/') >= 0, 'image' )
    t.equal( video.image, video.thumbnail, 'common alternative' )
  } )
} )

test( 'playlist video lockup renderer', function ( t ) {
  t.plan( 8 )

  const thumbnail = 'https://i.ytimg.com/vi/example/hqdefault.jpg'
  const lockupViewModel = {
    contentId: 'example',
    contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
    contentImage: {
      thumbnailViewModel: {
        image: { sources: [ { url: thumbnail + '?size=large' } ] },
        overlays: [ {
          thumbnailBottomOverlayViewModel: {
            badges: [ { thumbnailBadgeViewModel: { text: '2:34' } } ]
          }
        } ]
      }
    },
    metadata: {
      lockupMetadataViewModel: {
        title: { content: 'Example video' },
        metadata: {
          contentMetadataViewModel: {
            metadataRows: [ { metadataParts: [ { text: {
              content: 'Example channel',
              commandRuns: [ { onTap: { innertubeCommand: {
                commandMetadata: { webCommandMetadata: { url: '/@Example' } }
              } } } ]
            } } ] } ]
          }
        }
      }
    }
  }
  const sectionListRenderer = {
    contents: [ { itemSectionRenderer: { contents: [ { lockupViewModel }, { continuationItemViewModel: {} } ] } } ]
  }
  const initialData = {
    contents: { twoColumnBrowseResultsRenderer: { tabs: [ { tabRenderer: { content: { sectionListRenderer } } } ] } },
    microformat: { microformatDataRenderer: { urlCanonical: 'https://www.youtube.com/playlist?list=PL-test', title: 'Example playlist' } }
  }
  const body = '<script>var ytInitialData = ' + JSON.stringify( initialData ) + ';</script>'

  _yts._parsePlaylistInitialData( body, function ( err, playlist ) {
    t.error( err, 'parsed playlist' )
    t.equal( playlist.videos.length, 1, 'skips continuation rows' )
    const video = playlist.videos[ 0 ]
    t.equal( video.videoId, 'example', 'video ID' )
    t.equal( video.listId, 'PL-test', 'playlist ID' )
    t.equal( video.title, 'Example video', 'video title' )
    t.equal( video.thumbnail, thumbnail, 'normalized thumbnail' )
    t.equal( video.duration.seconds, 154, 'video duration' )
    t.deepEqual( video.author, { name: 'Example channel', url: 'https://youtube.com/@Example' }, 'video author' )
  } )
} )

liveTest( 'playlist metadata by id', function ( t ) {
  t.plan( 15 )

  yts( { listId: 'PL7k0JFoxwvTbKL8kjGI_CaV31QxCGf1vJ' }, function ( err, playlist ) {
    t.error( err, 'no errors OK!' )
    if ( err ) return t.end()

    t.equal( playlist.title, 'Superman Themes', 'title' )
    t.equal( playlist.listId, 'PL7k0JFoxwvTbKL8kjGI_CaV31QxCGf1vJ', 'listId' )
    t.equal( playlist.url, 'https://youtube.com/playlist?list=PL7k0JFoxwvTbKL8kjGI_CaV31QxCGf1vJ', 'playlist url' )
    t.ok( playlist.size >= playlist.videos.length, 'total size includes visible videos' )
    t.ok( playlist.videos.length > 0, 'visible videos found' )
    t.ok( playlist.views > 300, 'views over 300' )
    t.equal( typeof playlist.alertInfo, 'string', 'alert text' )
    t.ok( /^\d{4}-\d{1,2}-\d{1,2}$/.test( playlist.date ), 'last update date' )
    t.ok( playlist.image?.startsWith( 'https://' ), 'playlist image' )
    t.equal( playlist.image, playlist.thumbnail, 'common alternative' )
    t.ok( playlist.videos.every( v => v.title && v.videoId && v.listId === playlist.listId ), 'visible video titles and IDs' )
    t.ok( playlist.videos.some( v => v.duration.seconds > 0 ), 'at least one video duration parsed' )
    t.equal( playlist.author.name, 'Cave Spider10', 'author name' )
    t.equal( playlist.author.url, 'https://youtube.com/@cavespider1074', 'author url' )
  } )
} )

liveTest( 'successfully parse metadata with hidden likes/dislikes sentiment bar', async function ( t ) {
  // https://github.com/talmobi/yt-search/issues/68
  t.plan( 3 )

  const video = await yts({ videoId: '62ezXENOuIA' });

  t.ok( video.title, 'FINAL FANTASY XIV: Scions & Sinners – A Long Fall Music Video (THE PRIMALS)', 'title ok' )
  t.ok( video.url, 'https://youtube.com/watch?v=62ezXENOuIA', 'url ok' )
  t.ok( video.thumbnail, 'https://i.ytimg.com/vi/62ezXENOuIA/hqdefault.jpg', 'thumbnail ok' )
} )

test( 'parsePlaylistLastUpdateTime', function ( t ) {
  t.plan( 2 )

  const DAY_MS = 1000 * 60 * 60 * 24
  const d1 = new Date( Date.now() - 2 * DAY_MS ) // 2 days ago
  const d2 = new Date( Date.now() - 1 * DAY_MS ) // yesterday

  t.equal(
    _yts._parsePlaylistLastUpdateTime( 'Updated 2 days ago' ),
    `${ d1.getFullYear() }-${ d1.getMonth() + 1 }-${ d1.getDate() }`,
    'updated 2 days ago OK'
  )

  t.equal(
    _yts._parsePlaylistLastUpdateTime( 'Updated yesterday' ),
    `${ d2.getFullYear() }-${ d2.getMonth() + 1 }-${ d2.getDate() }`,
    'updated yesterday ok'
  )
} )

test( 'playlist metadata by id with no views', function ( t ) {
  t.plan( 15 )

  const body = fs.readFileSync( path.join( __dirname, 'stage/playlist-no-views.response-html' ), 'utf8' )

  // pre-fetched results for playlist id with no views
  // ref: https://www.youtube.com/playlist?list=PLSwcuYF4r6MJHkUVYbDAekT7j0FvZ_B4X
  _yts._parsePlaylistInitialData( body, callback )

  function callback ( err, playlist ) {
    t.error( err, 'no errors OK!' )

    t.equal( playlist.title, 'gitt', 'title' )
    t.equal( playlist.listId, 'PLSwcuYF4r6MJHkUVYbDAekT7j0FvZ_B4X', 'listId' )

    t.equal( playlist.url, 'https://youtube.com/playlist?list=PLSwcuYF4r6MJHkUVYbDAekT7j0FvZ_B4X', 'playlist url' )

    t.equal( playlist.videos.length, 7, '7 videos ok' )
    t.equal( playlist.views, 0, '0 views ( no views ) ok' )

    t.equal( playlist.videos[ 0 ].duration.seconds, 60 * 25 + 17, 'play list video 1 duration.seconds ok' )
    t.equal( playlist.videos[ 0 ].duration.timestamp, '25:17', 'play list video 1 duration.timestamp ok' )

    t.equal( playlist.videos[ 3 ].duration.seconds, 60 * 41 + 11, 'play list video 2 duration.seconds ok' )
    t.equal( playlist.videos[ 3 ].duration.timestamp, '41:11', 'play list video 2 duration.timestamp ok' )

    t.equal(
      playlist.videos.filter( v => v.title ).length,
      playlist.videos.length,
      'no video titles are empty'
    )

    t.equal( playlist.author.name, 'Jangan Dikick, pls', 'author name' )
    // t.equal( playlist.author.channelId, 'UCdwR7fIE2xyXlNRc7fb9tJg', 'author channelId' )
    t.equal( playlist.author.url, 'https://youtube.com/channel/UCLsfC1kDr0VOvwPEsACWKvA', 'author url' )

    t.equal( playlist.image, 'https://i.ytimg.com/vi/moDdhDxzg2k/hqdefault.jpg', 'playlist image' )
    t.equal( playlist.image, playlist.thumbnail, 'common alternative' )
  }
} )

liveTest( 'playlist metadata by id with 100+ items', function ( t ) {
  t.plan( 15 )

  yts( { listId: 'PL67B0C9D86F829544' }, function ( err, playlist ) {
    t.error( err, 'no errors OK!' )

    t.equal( playlist.title, 'Epic Music', 'title' )
    t.equal( playlist.listId, 'PL67B0C9D86F829544', 'listId' )

    t.equal( playlist.url, 'https://youtube.com/playlist?list=PL67B0C9D86F829544', 'playlist url' )

    t.ok( playlist.videos.length >= 100, '100+ videos' )
    t.ok( playlist.videos.length < playlist.size, 'maxed out at 100+ videos as expected' )
    t.ok( playlist.size > 120, 'over 120 videos' )
    t.ok( playlist.views > 1e6, 'over a million views' )

    console.log( playlist.views )

    t.equal( playlist.videos[ 0 ].duration.seconds, 60 * 2 + 51, 'play list video 1 duration.seconds ok' )
    t.equal( playlist.videos[ 0 ].duration.timestamp, '2:51', 'play list video 1 duration.timestamp ok' )

    t.equal(
      playlist.videos.filter( v => v.title ).length,
      playlist.videos.length,
      'no video titles are empty'
    )

    t.equal( playlist.author.name, 'ThePhipppy', 'author name' )
    // t.equal( playlist.author.channelId, 'UCdwR7fIE2xyXlNRc7fb9tJg', 'author channelId' )
    t.equal( playlist.author.url, 'https://youtube.com/@ThePhipppy', 'author url' )

    t.equal( playlist.image, 'https://i.ytimg.com/vi/dJ-QLl5qjLg/hqdefault.jpg', 'playlist image' )
    t.equal( playlist.image, playlist.thumbnail, 'common alternative' )
  } )
} )

liveTest( 'playlist metadata by faulty/non-existing id', function ( t ) {
  t.plan( 1 )

  yts( { listId: 'XLhf_RSaUvUVvuJHpeiTvnk5n99rlRM' }, function ( err, playlist ) {
    t.ok( err, 'playlist unavailable ok' )
  } )
} )

liveTest( 'playlist metadata by unviewable id', function ( t ) {
  t.plan( 1 )

  yts( { listId: 'RDGMEM_v2KDBP3d4f8uT-ilrs8fQ&' }, function ( err, playlist ) {
    t.equal( err.message, 'playlist error: This playlist type is unviewable.' )
  } )
} )

liveTest( 'search results: playlist', function ( t ) {
  t.plan( 6 )

  yts( 'superman theme list', function ( err, r ) {
    t.error( err, 'no errors OK!' )

    // console.log(r)

    const lists = r.playlists

    // Superman Theme Songs Playlist
    const sts = lists.filter( function ( playlist ) {
      // console.log('---------------')
      // console.log(playlist.title)
      // console.log(playlist.author)
      // console.log(playlist.videoCount)
      // console.log()
      const keep = (
        playlist.title.toLowerCase() === 'superman theme songs' &&
        playlist.author.name === 'AJ Lelievre' &&

        // is exactly 21 as of now but test with some leeway
        playlist.videoCount >= 12
      )

      return keep
    } )[ 0 ]

    // console.log(sts)

    t.equal( sts.url, 'https://youtube.com/playlist?list=PLYhKAl2FoGzC0IQkgfVtM991w3E8ro1yG', 'playlist url' )
    t.equal( sts.listId, 'PLYhKAl2FoGzC0IQkgfVtM991w3E8ro1yG', 'playlist id' )
    t.equal( sts.image, 'https://i.ytimg.com/vi/yCCq_6ankAI/hqdefault.jpg', 'playlist image' )
    t.equal( sts.image, sts.thumbnail, 'common alternative' )
    t.equal( sts.type, 'list', 'playlist type' )
  } )
} )

test.skip( 'search results richGridRenderer: playlist', function ( t ) {
  // TODO this test is obsolete?
  t.plan( 6 )

  const body = fs.readFileSync( path.join( __dirname, 'stage/richGridRenderer.response-html' ), 'utf8' )

  // pre-fetched results for basic search 'superman theme list' in richGridRenderer format
  _yts._parseSearchResultInitialData( body, function ( err, results ) {
    const list = results

    const videos = list.filter( _yts._videoFilter )
    const playlists = list.filter( _yts._playlistFilter )
    const channels = list.filter( _yts._channelFilter )
    const live = list.filter( _yts._liveFilter )
    const all = list.filter( _yts._allFilter )

    // return all found videos
    callback( null, {
      all: all,

      videos: videos,

      live: live,

      playlists: playlists,
      lists: playlists,

      accounts: channels,
      channels: channels
    } )
  } )

  function callback ( err, r ) {
    t.error( err, 'no errors OK!' )

    const lists = r.playlists

    // Superman Theme Songs Playlist
    const sts = lists.filter( function ( playlist ) {
      // console.log('---------------')
      // console.log(playlist.title)
      // console.log(playlist.author)
      // console.log(playlist.videoCount)
      // console.log()
      const keep = (
        playlist.title.toLowerCase() === 'superman theme songs' &&
        playlist.author.name === 'AJ Lelievre' &&

        // is exactly 21 as of now but test with some leeway
        playlist.videoCount >= 12
      )

      return keep
    } )[ 0 ]

    t.equal( sts.url, 'https://youtube.com/playlist?list=PLYhKAl2FoGzC0IQkgfVtM991w3E8ro1yG', 'playlist url' )
    t.equal( sts.listId, 'PLYhKAl2FoGzC0IQkgfVtM991w3E8ro1yG', 'playlist id' )
    t.equal( sts.image, 'https://i.ytimg.com/vi/yCCq_6ankAI/hqdefault.jpg', 'playlist image' )
    t.equal( sts.image, sts.thumbnail, 'common alternative' )
    t.equal( sts.type, 'list', 'playlist type' )
  }
} )

liveTest( 'search results: channel', function ( t ) {
  t.plan( 6 )

  yts( 'PewDiePie', function ( err, r ) {
    t.error( err, 'no errors OK!' )

    const channels = r.channels
    const topChannel = channels[ 0 ]

    t.ok( topChannel, 'topChannel OK' )
    t.equal( topChannel.name, 'PewDiePie', 'channel name' )
    t.equal( topChannel.url, 'https://youtube.com/@PewDiePie', 'channel url' )

    t.ok( topChannel.videoCount === -1, 'video count unavailable' )

    t.ok( topChannel.image, 'channel image exists OK' )
  } )
} )

liveTest( 'search results: channel updates (baseUrl,id,about,verified) | PR77 @TOXIC-DEVIL', function ( t ) {
  // https://github.com/talmobi/yt-search/pull/77
  t.plan( 6 + 6 )

  yts( { query: '王菲 Faye Wong', sp: CHANNEL_SEARCH_FILTER }, function ( err, r ) {
    t.error( err, 'no errors OK!' )

    const topChannel = r?.channels.find( channel => channel.id === 'UCos8gkwQivJ_hHeoCcs6yXg' )

    t.ok( topChannel?.name.startsWith( 'Faye Wong Official Channel' ), 'channel name' )
    t.equal( topChannel?.baseUrl, '/@fayewongofficialchannel560', 'faye baseUrl OK')
    t.equal( topChannel?.id, 'UCos8gkwQivJ_hHeoCcs6yXg', 'faye channel id OK')
    t.equal( topChannel?.about, 'Faye Wong Official Channel.', 'faye about section OK')
    t.equal( topChannel?.verified, true, 'verified true OK')

    // wait to avoid throttling
    setTimeout(function () {
      yts( { query: 'irregular pineapples', sp: CHANNEL_SEARCH_FILTER }, function ( err, r ) {
        t.error( err, 'no errors OK!' )

        const topChannel = r?.channels.find( channel => channel.id === 'UC9QpW9rzIx2nk0yBrnPQvoA' )

        t.equal( topChannel?.name, 'Irregular Pineapples', 'channel name' )
        t.equal( topChannel?.baseUrl, '/@IrregularPineapples', 'irreg pine baseUrl OK')
        t.equal( topChannel?.id, 'UC9QpW9rzIx2nk0yBrnPQvoA', 'irreg pine channel id OK')
        t.equal( topChannel?.about, '', 'irreg pine about section OK')
        t.equal( topChannel?.verified, false, 'verified false OK')
      } )
    }, 5000)
  } )
} )

liveTest( 'search results: channel sub count', function ( t ) {
  t.plan( 5 )

  yts( 'minecraft mojang channel', function ( err, r ) {
    t.error( err, 'no errors OK!' )

    const channels = r.channels
    const topChannel = channels[ 0 ]

    t.ok( topChannel, 'topChannel OK' )
    t.equal( topChannel.name, 'Minecraft', 'channel name' )
    t.ok( topChannel.subCount > 5000000, 'sub count more than' )
    t.ok( topChannel.subCount < 100000000, 'sub count less than' )
  } )
} )

liveTest( 'search results: all', function ( t ) {
  t.plan( 2 )

  yts( 'minecraft', function ( err, r ) {
    t.error( err, 'no errors OK!' )

    t.equal(
      r.videos.length + r.lists.length + r.channels.length + r.live.length,
      r.all.length,
      'all length OK'
    )
  } )
} )

liveTest( 'search "王菲 Faye Wong"', function ( t ) {
  t.plan( 6 )

  yts( { query: '王菲 Faye Wong', sp: CHANNEL_SEARCH_FILTER }, function ( err, r ) {
    t.error( err, 'no errors OK!' )

    const topChannel = r?.channels.find( channel => channel.id === 'UCos8gkwQivJ_hHeoCcs6yXg' )

    t.ok( topChannel, 'topChannel OK' )
    t.ok( topChannel?.name.startsWith( 'Faye Wong Official Channel' ), 'channel name' )
    t.equal( topChannel?.url, 'https://youtube.com/@fayewongofficialchannel560', 'channel url' )

    t.ok( topChannel?.videoCount === -1, 'video count unavailable' )

    t.ok( topChannel?.image, 'channel image exists OK' )

    // const channelImageUrl = (
    //   'https://yt3.ggpht.com/a/AATXAJxg1ZCD6conNklSAF7wwtwlx5q4FlO7EpNRi_nSpw=s88-c-k-c0x00ffffff-no-rj-mo'
    // )

    // lsp(
    //   topChannel?.image,
    //   channelImageUrl,
    //   { tolerance: 15 }, // ref: https://github.com/gemini-testing/looks-same
    //   function ( err, r ) {
    //     t.ok( r.equal, 'channel image OK!' )
    //   }
    // )
  } )
} )

liveTest( 'long video correct seconds & timestamp | #issue49', function ( t ) {
  // ref: https://github.com/talmobi/yt-search/issues/49
  t.plan( 3 )

  yts( { videoId: 'K3dXnyQjnx8' }, function ( err, video ) {
    t.error( err, 'no errors OK!' )

    t.ok(
      (video.timestamp === '12:00:00') ||
      (video.timestamp === '12:00:01')
    , 'timestamp' )
    t.ok(
      (video.seconds === 12 * 60 * 60) ||
      (video.seconds === 12 * 60 * 60 + 1)
    , 'seconds (duration)' )
  } )
} )

liveTest( 'test promise support ( search by video id )', async function ( t ) {
  t.plan( 2 )

  const opts = {
    search: "_JzeIf1zT14"
  }

  const r = await yts( opts )

  const video = r.videos.find( result => result.videoId === opts.search )
  t.equal( video?.videoId, opts.search, 'search returned the requested video ID' )
  t.ok( /josh.*jake.*hill.*rest.*piece.*lyric/i.test( video?.title ), 'video title matched' )
} )

liveTest( 'search title and video metadata title are the same', async function ( t ) {
  // ref: https://github.com/talmobi/yt-search/issues/50
  t.plan( 2 )

  const id = 'z95fi3uazYA'
  const videoIdSearch = await yts({ videoId: id });
  await new Promise(function (resolve, reject) { setTimeout(resolve, 1000 * 2) })
  const res = await yts( videoIdSearch.title );

  const video = res.videos.filter(function (v) {
    const keep = (
      v.title.toLowerCase().indexOf('dragon ball z') >= 0 &&
      v.videoId === videoIdSearch.videoId
    )
    return keep
  })[0]

  t.equal( video?.videoId, videoIdSearch?.videoId, 'ids equal' )
  t.ok( video?.title.toLowerCase().indexOf('dragon ball z') >= 0 && videoIdSearch?.title.toLowerCase().indexOf('dragon ball z') >= 0, 'titles are similar' )
} )
