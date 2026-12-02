/* Contrat Maudit — keccak256 (celui d'Ethereum, pas SHA3-256) en JavaScript pur */
(function (G) {
  "use strict";
  const M64 = (1n << 64n) - 1n;
  const RC = [
    0x0000000000000001n, 0x0000000000008082n, 0x800000000000808An, 0x8000000080008000n,
    0x000000000000808Bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
    0x000000000000008An, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000An,
    0x000000008000808Bn, 0x800000000000008Bn, 0x8000000000008089n, 0x8000000000008003n,
    0x8000000000008002n, 0x8000000000000080n, 0x000000000000800An, 0x800000008000000An,
    0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n
  ];
  // ROT[x][y]
  const ROT = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]];
  const rotl = (v, n) => n === 0 ? v : (((v << BigInt(n)) | (v >> BigInt(64 - n))) & M64);

  function keccakF(A) {
    const C = new Array(5), B = new Array(25);
    for (let r = 0; r < 24; r++) {
      for (let x = 0; x < 5; x++) C[x] = A[x] ^ A[x + 5] ^ A[x + 10] ^ A[x + 15] ^ A[x + 20];
      for (let x = 0; x < 5; x++) {
        const D = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1);
        for (let y = 0; y < 25; y += 5) A[x + y] ^= D;
      }
      for (let x = 0; x < 5; x++)
        for (let y = 0; y < 5; y++)
          B[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(A[x + 5 * y], ROT[x][y]);
      for (let x = 0; x < 5; x++)
        for (let y = 0; y < 5; y++)
          A[x + 5 * y] = B[x + 5 * y] ^ ((~B[(x + 1) % 5 + 5 * y] & M64) & B[(x + 2) % 5 + 5 * y]);
      A[0] ^= RC[r];
    }
  }

  function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (typeof input === "string" && /^0x([0-9a-fA-F]{2})*$/.test(input)) {
      const h = input.slice(2), out = new Uint8Array(h.length / 2);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
      return out;
    }
    if (typeof input === "string") return new TextEncoder().encode(input);
    throw new Error("keccak256 : attendu une chaîne hex (0x…), un texte ou un Uint8Array");
  }

  function keccak256(input) {
    const msg = toBytes(input), rate = 136;
    const len = msg.length, padLen = rate - (len % rate);
    const data = new Uint8Array(len + padLen);
    data.set(msg); data[len] ^= 0x01; data[data.length - 1] ^= 0x80;
    const A = new Array(25).fill(0n);
    for (let off = 0; off < data.length; off += rate) {
      for (let i = 0; i < rate / 8; i++) {
        let lane = 0n;
        for (let b = 7; b >= 0; b--) lane = (lane << 8n) | BigInt(data[off + i * 8 + b]);
        A[i] ^= lane;
      }
      keccakF(A);
    }
    let hex = "0x";
    for (let i = 0; i < 4; i++) {
      let lane = A[i];
      for (let b = 0; b < 8; b++) { hex += Number(lane & 0xffn).toString(16).padStart(2, "0"); lane >>= 8n; }
    }
    return hex;
  }

  G.keccak256 = keccak256;
  G.__toBytes = toBytes;
})(typeof window !== "undefined" ? window : globalThis);
