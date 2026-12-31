const htmlparser = require('htmlparser2'),
    cache = require('memory-cache'),
    config = require('../../config/config'),
    { validatePublicHttpUrl } = require('../utils/url'),
    { cancelResponseBody, getContentLength, isHtmlContentType, readResponseText } = require('../utils/http')

const CACHE_TIMEOUT = 1000 * 60 * 60 * 24

class PageMetaService {
    constructor() {
        if (!PageMetaService._instance) {
            PageMetaService.instance = this
        }
        return PageMetaService._instance
    }

    async fetchTitle(url) {
        // note: technically, there's a small chance of a dns rebinding attack here, because there's a gap between the validator resolving dns and the actual request being run – acceptable for now though
        const targetUrl = await validatePublicHttpUrl(url)
        const maxHtmlSizeBytes = config.maxHtmlSizeKb * 1024

        function done(title) {
            cache.put(url, title, CACHE_TIMEOUT)
            return title
        }

        const cachedValue = cache.get(url)
        if (cachedValue) return done(cachedValue)
        else if (cache.keys().includes(url)) return done(null)

        cache.put(url, null, CACHE_TIMEOUT) // prevent redirect loops

        const headResponse = await fetch(targetUrl, {
            method: 'head',
            headers: { Accept: 'text/html' },
        })

        if (!isHtmlContentType(headResponse.headers.get('content-type'))) return done(null)

        const headContentLength = getContentLength(headResponse)
        if (headContentLength !== null && headContentLength > maxHtmlSizeBytes) return done(null)

        const response = await fetch(targetUrl, {
            method: 'get',
            headers: { Accept: 'text/html' },
        })

        if (!isHtmlContentType(response.headers.get('content-type'))) {
            await cancelResponseBody(response)
            return done(null)
        }

        const contentLength = getContentLength(response)
        if (contentLength !== null && contentLength > maxHtmlSizeBytes) {
            await cancelResponseBody(response)
            return done(null)
        }

        const data = await readResponseText(response, maxHtmlSizeBytes)
        if (data === null) return done(null)

        let title = null

        // parse the html dom and extract trimmed text of the <title> element
        const handler = new htmlparser.DomHandler((error, dom) => {
            if (error) throw new Error(error)

            const htmlNode = dom.filter((n) => {
                return n.type === 'tag' && n.name === 'html'
            })[0]
            if (!htmlNode || !htmlNode.children) return

            const headNode = htmlNode.children.filter((n) => {
                return n.type === 'tag' && n.name === 'head'
            })[0]
            if (!headNode || !headNode.children) return

            const titleNode = headNode.children.filter((n) => {
                return n.type === 'tag' && n.name === 'title'
            })[0]
            if (!titleNode || !titleNode.children || !titleNode.children[0] || !titleNode.children[0].data) return

            title = titleNode.children[0].data.trim()
            title = title.replace(/&#(\d+);/g, (match, dec) => String.fromCharCode(dec)).replace(/&.+;/g, '')
        })

        const parser = new htmlparser.Parser(handler)
        parser.parseComplete(data)

        return done(title)
    }
}

module.exports = PageMetaService
