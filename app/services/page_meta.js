const htmlparser = require('htmlparser2'),
    cache = require('memory-cache'),
    config = require('../../config/config'),
    { validatePublicHttpUrl } = require('../utils/url')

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

        function done(title) {
            cache.put(url, title, CACHE_TIMEOUT)
            return title
        }

        const cachedValue = cache.get(url)
        if (cachedValue) return done(cachedValue)
        else if (cache.keys().includes(url)) return done(null)

        cache.put(url, null, CACHE_TIMEOUT) // prevent redirect loops

        return await fetch(targetUrl, {
            method: 'head',
            headers: { Accept: 'text/html' },
        })
            .then((response) => {
                const contentType = response.headers.get('content-type')
                const contentLenth = parseInt(response['content-length']) / 1000

                if (!contentType.includes('text/html') && (!contentLenth || contentLenth > config.maxHtmlSizeKb)) {
                    return done(null)
                }

                return fetch(targetUrl, {
                    method: 'get',
                    headers: { Accept: 'text/html' },
                })
            })
            .then((response) => {
                if (!response) return

                const contentType = response.headers.get('content-type')
                if (!contentType.startsWith('text/html')) return done(null)

                return response.text()
            })
            .then((data) => {
                let title = null

                const handler = new htmlparser.DomHandler((error, dom) => {
                    if (error) throw new Error(error)

                    const htmlNode = dom.filter((n) => {
                        return n.type === 'tag' && n.name === 'html'
                    })[0]
                    const headNode = htmlNode.children.filter((n) => {
                        return n.type === 'tag' && n.name === 'head'
                    })[0]
                    const titleNode = headNode.children.filter((n) => {
                        return n.type === 'tag' && n.name === 'title'
                    })[0]

                    title = titleNode.children[0].data.trim()
                    title = title.replace(/&#(\d+);/g, (match, dec) => String.fromCharCode(dec)).replace(/&.+;/g, '')
                })

                const parser = new htmlparser.Parser(handler)
                parser.parseComplete(data)

                return done(title)
            })
    }
}

module.exports = PageMetaService
