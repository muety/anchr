class InvalidTargetUrlError extends Error {
    constructor(message) {
        super(message)
        this.name = 'InvalidTargetUrlError'
        this.status = 400
    }
}

function validatePublicHttpUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim().length) {
        throw new InvalidTargetUrlError('No url given')
    }

    let url
    try {
        url = new URL(rawUrl)
    } catch (e) {
        throw new InvalidTargetUrlError('Invalid URL')
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new InvalidTargetUrlError('Only http and https URLs are allowed')
    }

    if (!url.hostname) {
        throw new InvalidTargetUrlError('Invalid URL')
    }

    return url
}

module.exports = { InvalidTargetUrlError, validatePublicHttpUrl }
