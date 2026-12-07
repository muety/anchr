const config = require('../../config/config'),
    logger = require('../../config/log')(),
    cron = require('node-cron'),
    _ = require('underscore')

const BLACKLIST = [
    /.*bit\.ly.*/i,
    /.*goo\.gl.*/i,
    /.*confirm.*/i,
    /.*verif.*/i,
    /.*account.*/i,
    /.*secur.*/i
]

// Singleton
class LinkCheckerService {
    constructor() {
        if (!LinkCheckerService._instance) {
            this.initialized = false
            this.checkers = [
                new (require('../../lib/urlcheck/ublock_badware'))({}),
                new (require('../../lib/urlcheck/phishingarmy'))({}),
                // new (require('../../lib/urlcheck/openphish'))({}), // already contained in phishingarmy
                new (require('../../lib/urlcheck/simple_blacklist'))({}, BLACKLIST),
            ]

            if (config.googleApiKey) {
                this.checkers.push(
                    new (require('../../lib/urlcheck/safe_browsing'))({}, config.googleApiKey, 'anchr.io')
                )
            }

            logger.default(`Enabled link safety checking with ${this.checkers.length} checkers`)

            LinkCheckerService._instance = this
        }
        return LinkCheckerService._instance
    }

    async initialize() {
        if (this.initialized) return
        this.initialized = true

        // Schedule updates first, so a checker whose initial download failed gets retried on the next run
        cron.schedule(config.cron.linkcheckUpdate, () => {
            this.checkers.forEach(c => c.updateData().catch(e => logger.default(`Failed to update link checker data: ${e.message}`)))
        })

        const results = await Promise.allSettled(this.checkers.map(c => c.initialize()))
        results
            .filter(r => r.status === 'rejected')
            .forEach(r => logger.default(`Failed to initialize link checker: ${r.reason && r.reason.message}`))
    }

    // returns true (malicious) or false (safe) for each url
    async check(urls) {
        const results = _.zip(...(await Promise.all(this.checkers.map(c => c.checkBulk(urls)))))
        return results.map(r => _.some(r))
    }
}

module.exports = LinkCheckerService
