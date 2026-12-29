// Git LFS v1 pointers are small Git blobs, not the requested media.
(function (root) {
    'use strict';

    const version = 'version https://git-lfs.github.com/spec/v1';
    function candidate(size) {
        // Canonical v1: version, 64 hex digits and a decimal size (LF or CRLF).
        return size >= 125 && size <= 144;
    }

    function parse(data) {
        if (data.byteLength < version.length || data.byteLength > 1024) return null;
        const lines = new TextDecoder().decode(data).trimEnd().split(/\r?\n/);
        if (lines[0] !== version) return null;
        const hash = /^oid sha256:([0-9a-f]{64})$/.exec(lines[1]);
        const size = /^size ([0-9]+)$/.exec(lines[2]);
        if (lines.length !== 3 || !hash || !size || !Number.isSafeInteger(Number(size[1]))) {
            throw new Error('Invalid or unsupported LFS pointer');
        }
        return {oid: hash[1], size: Number(size[1])};
    }

    function mediaUrl(raw) {
        const url = new URL(raw);
        if (url.origin !== 'https://raw.githubusercontent.com') throw new Error('Expected GitHub Raw');
        return 'https://media.githubusercontent.com/media' + url.pathname;
    }

    async function verify(data, pointer) {
        if (data.byteLength !== pointer.size) return 'size';
        if (!root.crypto || !root.crypto.subtle) return 'unavailable';
        const bytes = await root.crypto.subtle.digest('SHA-256', data);
        const hash = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
        return hash === pointer.oid ? null : 'hash';
    }

    root.DownGitLfs = {candidate, parse, mediaUrl, verify};
})(typeof window === 'undefined' ? globalThis : window);
