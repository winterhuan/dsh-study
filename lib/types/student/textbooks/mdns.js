/** Zero-dependency mDNS (Bonjour/Avahi) advertisement for Student phone LAN discovery. */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
/** Service type registered on the LAN for Student Phone discovery. */
export const STUDENT_MDNS_SERVICE_TYPE = '_dsh-student._tcp';
/** Deterministic instance name derived from the certificate pin prefix so updates replace the same record. */
export function mdnsInstanceName(pin) {
    return `dsh-student-${pin.slice(0, 12)}`;
}
/** TXT key/value records published over mDNS; exposes only public pin prefix and protocol version. */
export function mdnsTxtRecords(pin) {
    return ['v=1', `pin=${pin.slice(0, 16)}`, `id=${createHash('sha256').update(pin).digest('hex').slice(0, 12)}`];
}
/** Publish `_dsh-student._tcp` via OS-native mDNS daemon when available; fails silently without blocking Host startup. */
export function advertisePhoneMdns(options, onWarn) {
    // Never broadcast loopback test listeners on the LAN.
    if (options.host === '127.0.0.1' || options.host === '::1') {
        return { stop: async () => { } };
    }
    const instance = mdnsInstanceName(options.pin);
    const txt = mdnsTxtRecords(options.pin);
    let command;
    let args;
    if (process.platform === 'darwin') {
        command = '/usr/bin/dns-sd';
        args = ['-R', instance, STUDENT_MDNS_SERVICE_TYPE, 'local', String(options.port), ...txt];
    }
    else if (process.platform === 'linux') {
        command = 'avahi-publish-service';
        args = [instance, STUDENT_MDNS_SERVICE_TYPE, String(options.port), ...txt];
    }
    else {
        return { stop: async () => { } };
    }
    let child;
    let stopped = false;
    try {
        child = spawn(command, args, { stdio: ['ignore', 'ignore', 'ignore'] });
        child.once('error', error => {
            if (!stopped)
                onWarn?.(`Student mDNS advertisement unavailable (${command}): ${error.message}`);
            child = undefined;
        });
    }
    catch (error) {
        onWarn?.(`Student mDNS advertisement unavailable (${command}): ${error instanceof Error ? error.message : String(error)}`);
        child = undefined;
    }
    return {
        stop: async () => {
            stopped = true;
            const proc = child;
            child = undefined;
            if (!proc || proc.exitCode !== null || proc.signalCode !== null)
                return;
            await new Promise(resolve => {
                const timer = setTimeout(() => {
                    try {
                        proc.kill('SIGKILL');
                    }
                    catch { }
                    resolve();
                }, 1500);
                proc.once('exit', () => { clearTimeout(timer); resolve(); });
                try {
                    proc.kill('SIGTERM');
                }
                catch {
                    clearTimeout(timer);
                    resolve();
                }
            });
        },
    };
}
//# sourceMappingURL=mdns.js.map