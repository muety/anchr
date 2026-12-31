const dns = require('dns'),
    net = require('net')

class InvalidTargetUrlError extends Error {
    constructor(message) {
        super(message)
        this.name = 'InvalidTargetUrlError'
        this.status = 400
    }
}

const blockedIPv4 = new net.BlockList()
const blockedIPv6 = new net.BlockList()

// IPv4: loopback, private, link-local, CGNAT, documentation, benchmarking, multicast, reserved
blockedIPv4.addSubnet('0.0.0.0', 8, 'ipv4')
blockedIPv4.addSubnet('10.0.0.0', 8, 'ipv4')
blockedIPv4.addSubnet('100.64.0.0', 10, 'ipv4')
blockedIPv4.addSubnet('127.0.0.0', 8, 'ipv4')
blockedIPv4.addSubnet('169.254.0.0', 16, 'ipv4')
blockedIPv4.addSubnet('172.16.0.0', 12, 'ipv4')
blockedIPv4.addSubnet('192.0.0.0', 24, 'ipv4')
blockedIPv4.addSubnet('192.0.2.0', 24, 'ipv4')
blockedIPv4.addSubnet('192.168.0.0', 16, 'ipv4')
blockedIPv4.addSubnet('198.18.0.0', 15, 'ipv4')
blockedIPv4.addSubnet('198.51.100.0', 24, 'ipv4')
blockedIPv4.addSubnet('203.0.113.0', 24, 'ipv4')
blockedIPv4.addSubnet('224.0.0.0', 4, 'ipv4')
blockedIPv4.addSubnet('240.0.0.0', 4, 'ipv4')
blockedIPv4.addSubnet('255.255.255.255', 32, 'ipv4')

// IPv6: unspecified, loopback, IPv4-compatible/mapped, NAT64, discard, documentation, unique-local, link-local, multicast
blockedIPv6.addSubnet('::', 96, 'ipv6')
blockedIPv6.addSubnet('::1', 128, 'ipv6')
blockedIPv6.addSubnet('::ffff:0:0', 96, 'ipv6')
blockedIPv6.addSubnet('64:ff9b::', 96, 'ipv6')
blockedIPv6.addSubnet('100::', 64, 'ipv6')
blockedIPv6.addSubnet('2001:db8::', 32, 'ipv6')
blockedIPv6.addSubnet('fc00::', 7, 'ipv6')
blockedIPv6.addSubnet('fe80::', 10, 'ipv6')
blockedIPv6.addSubnet('ff00::', 8, 'ipv6')

function normalizeIP(address) {
    if (typeof address !== 'string') return null
    const ip = address.startsWith('[') && address.endsWith(']') ? address.slice(1, -1) : address
    return net.isIP(ip) ? ip : null
}

function validatePublicIp(address) {
    const ip = normalizeIP(address)
    if (!ip) return false

    if (net.isIP(ip) === 4) return !blockedIPv4.check(ip, 'ipv4')
    return !blockedIPv6.check(ip, 'ipv6')
}

async function validatePublicHttpUrl(rawUrl) {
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

    const hostname = url.hostname.startsWith('[') && url.hostname.endsWith(']') ? url.hostname.slice(1, -1) : url.hostname

    let addresses
    if (net.isIP(hostname)) {
        addresses = [hostname]
    } else {
        try {
            const results = await dns.promises.lookup(hostname, { all: true, verbatim: true })
            addresses = results.map((result) => result.address)
        } catch (e) {
            throw new InvalidTargetUrlError('Unable to resolve host')
        }
    }

    if (!addresses.length || addresses.some((address) => !validatePublicIp(address))) {
        throw new InvalidTargetUrlError('URL resolves to a non-public IP address')
    }

    return url
}

module.exports = { InvalidTargetUrlError, validatePublicHttpUrl, validatePublicIp }
