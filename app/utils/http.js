function isHtmlContentType(contentType) {
    return typeof contentType === 'string' && contentType.toLowerCase().includes('text/html')
}

function getContentLength(response) {
    const header = response.headers.get('content-length')
    if (!header || !/^\d+$/.test(header.trim())) return null

    const length = Number(header)
    return Number.isFinite(length) ? length : null
}

async function cancelResponseBody(response) {
    if (!response || !response.body) return
    try {
        await response.body.cancel()
    } catch (e) {
        // ignore cancellation errors on unused response bodies
    }
}

async function readResponseText(response, maxBytes) {
    if (!response.body) return ''

    const reader = response.body.getReader()
    const chunks = []
    let total = 0

    while (true) {
        const { done, value } = await reader.read()
        if (done) break

        total += value.byteLength
        if (total > maxBytes) {
            try {
                await reader.cancel()
            } catch (e) {
                // ignore cancellation errors on oversized response bodies
            }
            return null
        }
        chunks.push(value)
    }

    return Buffer.concat(chunks, total).toString('utf8')
}

module.exports = {
    cancelResponseBody,
    getContentLength,
    isHtmlContentType,
    readResponseText,
}