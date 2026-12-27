import * as http from 'node:http';
import * as https from 'node:https';
/** Keep explicit review routing independent of the process-wide fetch dispatcher. */
export function reviewTransport(endpoint, configured, env = process.env) {
    const url = new URL(endpoint);
    const explicit = configured?.trim() || env.TYPESAFE_PROXY_URL?.trim();
    const address = explicit || (url.origin === 'https://api.typesafe.ai' && (env.https_proxy || env.HTTPS_PROXY));
    if (!address)
        return fetch;
    const proxy = new URL(address);
    if (!/^https?:\/\/[^/?#@\\\s]+\/?$/iu.test(address) || proxy.pathname !== '/')
        throw new Error('Invalid Jev proxy');
    const proxyEnv = { HTTPS_PROXY: proxy.origin, HTTP_PROXY: proxy.origin, NO_PROXY: explicit ? '' : env.no_proxy ?? env.NO_PROXY ?? '' };
    const transport = url.protocol === 'https:' ? https : http;
    return async (_endpoint, init) => {
        const options = { keepAlive: false, proxyEnv };
        const agent = new transport.Agent(options);
        try {
            return await new Promise((resolve, reject) => {
                const req = transport.request(url, { agent, method: init.method, headers: init.headers, signal: init.signal }, res => {
                    const status = res.statusCode ?? 500;
                    const chunks = [];
                    let size = 0;
                    res.on('error', reject);
                    res.on('data', (chunk) => {
                        size += chunk.length;
                        if (size > 4 * 1024 * 1024)
                            res.destroy(new Error('Review response too large'));
                        else
                            chunks.push(chunk);
                    });
                    res.on('end', () => {
                        if (status < 200 || status > 599)
                            return reject(new Error('Invalid review status'));
                        resolve(new Response([204, 205, 304].includes(status) ? null : Buffer.concat(chunks), { status }));
                    });
                });
                req.on('error', reject);
                req.end(init.body);
            });
        }
        finally {
            agent.destroy();
        }
    };
}
//# sourceMappingURL=review-network.js.map