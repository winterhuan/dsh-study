/** Service type registered on the LAN for Student Phone discovery. */
export declare const STUDENT_MDNS_SERVICE_TYPE = "_dsh-student._tcp";
/** Options for publishing the Student phone LAN HTTPS endpoint over mDNS. */
export interface PhoneMdnsOptions {
    port: number;
    pin: string;
    host: string;
}
/** Active mDNS advertisement handle that stops cleanly on transport teardown. */
export interface PhoneMdnsHandle {
    stop(): Promise<void>;
}
/** Deterministic instance name derived from the certificate pin prefix so updates replace the same record. */
export declare function mdnsInstanceName(pin: string): string;
/** TXT key/value records published over mDNS; exposes only public pin prefix and protocol version. */
export declare function mdnsTxtRecords(pin: string): string[];
/** Publish `_dsh-student._tcp` via OS-native mDNS daemon when available; fails silently without blocking Host startup. */
export declare function advertisePhoneMdns(options: PhoneMdnsOptions, onWarn?: (message: string) => void): PhoneMdnsHandle;
//# sourceMappingURL=mdns.d.ts.map