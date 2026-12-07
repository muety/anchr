const DOWNLOAD_TIMEOUT_MS = 60 * 1000

const fs = require('fs'),
    path = require('path'),
    stream = require('stream'),
    { pipeline } = require('stream/promises'),
    URLChecker = require('./checker')

class RemoteFileChecker extends URLChecker {
    constructor(opts) {
        super(opts)
        this.fileContent = null
        this.dataFile = path.resolve(this.opts.dataDir, this.getDataFileName())
        this.dataUrl = this.getDataUrl()
    }

    getDataFileName() {
        throw new Error('not implemented')
    }

    getDataUrl() {
        throw new Error('not implemented')
    }

    async initialize() {
        try {
            await this.readFile()
        } catch (e) {
            await this.updateData()
        }
    }

    async updateData() {
        await this.downloadData()
        await this.readFile()
    }

    async downloadData() {
        const res = await fetch(this.dataUrl, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) })
        if (res.status !== 200) throw new Error(`failed to fetch ${this.dataUrl}, got status ${res.status}`)

        // pipeline() forwards errors from either side (connection reset, disk error)
        // and destroys both streams, instead of crashing on an unhandled 'error' event.
        // Download to a temp file and only replace the blocklist once the download completed,
        // so a failed download never leaves a truncated file behind.
        const tmpFile = `${this.dataFile}.tmp`
        try {
            await pipeline(stream.Readable.fromWeb(res.body), fs.createWriteStream(tmpFile))
            await fs.promises.rename(tmpFile, this.dataFile)
        } catch (e) {
            await fs.promises.rm(tmpFile, { force: true })
            throw e
        }
    }

    async readFile() {
        this.parsedFilters = {}
        await new Promise((resolve, reject) => {
            fs.readFile(this.dataFile, 'utf-8', (err, content) => {
                if (err) return reject(err)
                this.fileContent = content
                resolve()
            })
        })
    }
}

module.exports = RemoteFileChecker