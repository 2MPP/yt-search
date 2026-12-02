const http = require( 'http' )
const https = require( 'https' )
const { pipeline, Writable } = require( 'stream' )
const { URL } = require( 'url' )
const zlib = require( 'zlib' )

// Some YouTube pages exceed Node's default 16 KiB response header limit.
const MAX_HEADER_SIZE = Math.max( http.maxHeaderSize, 64 * 1024 )
const MAX_REDIRECTS = 3
const decoders = new Map( [
  [ 'br', zlib.createBrotliDecompress ],
  [ 'deflate', zlib.createInflate ],
  [ 'gzip', zlib.createGunzip ]
] )

module.exports = function requestPage ( uri, headers, callback ) {
  const options = {
    headers: Object.assign( { 'content-type': 'text/plain' }, headers ),
    maxHeaderSize: MAX_HEADER_SIZE
  }

  getPage( uri, options, MAX_REDIRECTS ).then( function ( { response, body } ) {
    callback( null, response, body )
  }, callback )
}

function getPage ( uri, options, redirectsLeft, base ) {
  return new Promise( function ( resolve, reject ) {
    const url = new URL( uri, base )
    const transport = url.protocol === 'https:' ? https : http
    const request = transport.get( url, options, function ( response ) {
      const { headers, statusCode } = response
      if ( redirectsLeft && statusCode >= 300 && statusCode < 400 && headers.location ) {
        response.on( 'error', reject )
        response.resume()
        resolve( getPage( headers.location, options, redirectsLeft - 1, url ) )
        return
      }

      const chunks = []
      const sink = new Writable( {
        write ( chunk, encoding, done ) {
          chunks.push( chunk )
          done()
        }
      } )
      const streams = [ response ]
      const decode = decoders.get( headers[ 'content-encoding' ] )
      if ( decode ) streams.push( decode() )
      streams.push( sink )

      pipeline( streams, function ( err ) {
        if ( err ) return reject( err )
        resolve( { response, body: Buffer.concat( chunks ).toString( 'utf8' ) } )
      } )
    } )
    request.on( 'error', reject )
  } )
}
