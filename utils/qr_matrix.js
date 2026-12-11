// QuickMatrix — Pure Offline ISO/IEC 18004 Byte-Mode QR Matrix Generator (Versions 1..20, ECC L/M/Q/H)
window.generateQrMatrix = (function () {
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGenPoly(deg) {
    let p = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(p.length + 1).fill(0);
      for (let j = 0; j < p.length; j++) {
        next[j] ^= p[j];
        next[j + 1] ^= gfMul(p[j], EXP[i]);
      }
      p = next;
    }
    return p;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGenPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (const b of data) {
      const factor = b ^ rem[0];
      rem.copyWithin(0, 1);
      rem[ecLen - 1] = 0;
      for (let i = 0; i < ecLen; i++) rem[i] ^= gfMul(gen[i + 1], factor);
    }
    return rem;
  }

  // Total codewords for Versions 1..20
  const TOTAL_CW = [
    0,
    26, 44, 70, 100, 134, 172, 196, 242, 292, 346,
    404, 466, 532, 581, 655, 733, 815, 901, 991, 1085
  ];

  // [ecCodewordsPerBlock, totalBlocks] per version (1..20) and ECC level
  const EC_SPEC = {
    L: [
      null,
      [7, 1], [10, 1], [15, 1], [20, 1], [26, 1],
      [18, 2], [20, 2], [24, 2], [30, 2], [18, 4],
      [20, 4], [24, 4], [26, 4], [30, 4], [22, 6],
      [24, 6], [28, 6], [30, 6], [28, 7], [28, 8]
    ],
    M: [
      null,
      [10, 1], [16, 1], [26, 1], [18, 2], [24, 2],
      [16, 4], [18, 4], [22, 4], [22, 5], [26, 5],
      [30, 5], [22, 8], [22, 9], [24, 9], [24, 10],
      [28, 10], [28, 11], [26, 13], [26, 14], [26, 16]
    ],
    Q: [
      null,
      [13, 1], [22, 1], [18, 2], [26, 2], [18, 4],
      [24, 4], [18, 6], [22, 6], [20, 8], [24, 8],
      [28, 8], [26, 10], [24, 12], [20, 16], [30, 12],
      [24, 17], [28, 16], [28, 18], [26, 21], [30, 20]
    ],
    H: [
      null,
      [17, 1], [28, 1], [22, 2], [16, 4], [22, 4],
      [28, 4], [26, 5], [26, 6], [24, 8], [28, 8],
      [24, 11], [28, 11], [22, 16], [24, 16], [24, 18],
      [30, 16], [28, 19], [28, 21], [26, 25], [28, 25]
    ]
  };

  const ECC_FORMAT_BITS = { L: 0b01, M: 0b00, Q: 0b11, H: 0b10 };

  const ALIGN = [
    null, [],
    [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
    [6, 30, 54], [6, 32, 58], [6, 34, 62],
    [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74],
    [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90]
  ];

  const MASK_FNS = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ];

  function computeFormatBits(ecc, maskId) {
    const data = (ECC_FORMAT_BITS[ecc] << 3) | maskId;
    let rem = data << 10;
    const gen = 0x537;
    for (let bit = 14; bit >= 10; bit--) {
      if ((rem >> bit) & 1) rem ^= gen << (bit - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function computeVersionBits(ver) {
    let rem = ver << 12;
    const gen = 0x1f25;
    for (let bit = 17; bit >= 12; bit--) {
      if ((rem >> bit) & 1) rem ^= gen << (bit - 12);
    }
    return (ver << 12) | rem;
  }

  function maxByteCapacity(ver, ecc) {
    const totCW = TOTAL_CW[ver];
    const [ecPerBlock, numBlocks] = EC_SPEC[ecc][ver];
    const dataCW = totCW - ecPerBlock * numBlocks;
    // Byte mode header: 4 bits mode + (8 or 16) bits length -> 2 bytes (v1..9) or 3 bytes (v10+)
    return dataCW - (ver >= 10 ? 3 : 2);
  }

  function penaltyScore(mat, N) {
    let score = 0;

    // Rule 1: 5+ consecutive same-color modules in row / col
    for (let r = 0; r < N; r++) {
      let runR = 1;
      let runC = 1;
      for (let c = 1; c < N; c++) {
        if (mat[r][c] === mat[r][c - 1]) {
          runR++;
          if (runR === 5) score += 3;
          else if (runR > 5) score += 1;
        } else {
          runR = 1;
        }
        if (mat[c][r] === mat[c - 1][r]) {
          runC++;
          if (runC === 5) score += 3;
          else if (runC > 5) score += 1;
        } else {
          runC = 1;
        }
      }
    }

    // Rule 2: 2x2 blocks of same color
    for (let r = 0; r < N - 1; r++) {
      for (let c = 0; c < N - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
          score += 3;
        }
      }
    }

    // Rule 3: Finder-like 1:1:3:1:1 patterns with 4 light modules on either side
    const checkPattern = (line) => {
      let hits = 0;
      for (let i = 0; i <= line.length - 11; i++) {
        const matchA =
          line[i] === 1 && line[i + 1] === 0 && line[i + 2] === 1 && line[i + 3] === 1 &&
          line[i + 4] === 1 && line[i + 5] === 0 && line[i + 6] === 1 &&
          line[i + 7] === 0 && line[i + 8] === 0 && line[i + 9] === 0 && line[i + 10] === 0;
        const matchB =
          line[i] === 0 && line[i + 1] === 0 && line[i + 2] === 0 && line[i + 3] === 0 &&
          line[i + 4] === 1 && line[i + 5] === 0 && line[i + 6] === 1 &&
          line[i + 7] === 1 && line[i + 8] === 1 && line[i + 9] === 0 && line[i + 10] === 1;
        if (matchA || matchB) hits++;
      }
      return hits;
    };
    const colBuf = new Int8Array(N);
    for (let i = 0; i < N; i++) {
      score += 40 * checkPattern(mat[i]);
      for (let r = 0; r < N; r++) colBuf[r] = mat[r][i];
      score += 40 * checkPattern(colBuf);
    }

    // Rule 4: Dark/light ratio balance
    let dark = 0;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (mat[r][c] === 1) dark++;
      }
    }
    const pct = (dark * 100) / (N * N);
    const k = Math.floor(Math.abs(pct - 50) / 5);
    score += 10 * k;

    return score;
  }

  function writeFormatAndVersion(mat, N, ver, ecc, maskId) {
    const fmt = computeFormatBits(ecc, maskId);
    for (let i = 0; i <= 5; i++) mat[8][i] = (fmt >> (14 - i)) & 1;
    mat[8][7] = (fmt >> 8) & 1;
    mat[8][8] = (fmt >> 7) & 1;
    mat[7][8] = (fmt >> 6) & 1;
    for (let i = 9; i < 15; i++) mat[14 - i][8] = (fmt >> (14 - i)) & 1;
    for (let i = 0; i < 8; i++) mat[8][N - 1 - i] = (fmt >> i) & 1;
    for (let i = 8; i < 15; i++) mat[N - 15 + i][8] = (fmt >> i) & 1;

    if (ver >= 7) {
      const vb = computeVersionBits(ver);
      for (let i = 0; i < 18; i++) {
        const b = (vb >> i) & 1;
        mat[Math.floor(i / 3)][N - 11 + (i % 3)] = b;
        mat[N - 11 + (i % 3)][Math.floor(i / 3)] = b;
      }
    }
  }

  return function generateQrMatrix(text, eccLevel = "L") {
    const ecc = EC_SPEC[eccLevel] ? eccLevel : "L";
    const bytes = new TextEncoder().encode(text || " ");

    let ver = 1;
    while (ver <= 20 && bytes.length > maxByteCapacity(ver, ecc)) {
      ver++;
    }
    const maxCap = maxByteCapacity(20, ecc);
    if (ver > 20) {
      return {
        ok: false,
        error: `Payload is ${bytes.length} bytes; max for ECC-${ecc} (V20) is ${maxCap} bytes.`,
        bytes: bytes.length,
        maxBytes: maxCap
      };
    }

    const totCW = TOTAL_CW[ver];
    const [ecPerBlock, numBlocks] = EC_SPEC[ecc][ver];
    const dataCW = totCW - ecPerBlock * numBlocks;

    // Build bit stream: Mode 0100 (Byte) + Length + Data + Terminator + Byte-Pad
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(bytes.length, ver >= 10 ? 16 : 8);
    for (const b of bytes) pushBits(b, 8);
    for (let i = 0; i < 4 && bits.length < dataCW * 8; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const padBytes = [0xEC, 0x11];
    for (let pi = 0; bits.length < dataCW * 8; pi++) pushBits(padBytes[pi & 1], 8);

    const raw = new Uint8Array(dataCW);
    for (let i = 0; i < dataCW; i++) {
      let v = 0;
      for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
      raw[i] = v;
    }

    // Split into blocks, compute RS ECC, interleave
    const shortLen = Math.floor(dataCW / numBlocks);
    const longBlocks = dataCW % numBlocks;
    const dBlocks = [];
    const eBlocks = [];
    let off = 0;
    for (let b = 0; b < numBlocks; b++) {
      const len = shortLen + (b >= numBlocks - longBlocks ? 1 : 0);
      const sl = raw.slice(off, off + len);
      off += len;
      dBlocks.push(sl);
      eBlocks.push(rsRemainder(sl, ecPerBlock));
    }

    const finalCW = [];
    for (let i = 0; i < shortLen + 1; i++) {
      for (const bl of dBlocks) if (i < bl.length) finalCW.push(bl[i]);
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const eb of eBlocks) finalCW.push(eb[i]);
    }

    const N = ver * 4 + 17;
    const baseMat = Array.from({ length: N }, () => new Int8Array(N).fill(-1));
    const isFunc = Array.from({ length: N }, () => new Uint8Array(N));

    const setF = (r, c, v) => {
      if (r >= 0 && r < N && c >= 0 && c < N) {
        baseMat[r][c] = v ? 1 : 0;
        isFunc[r][c] = 1;
      }
    };
    const finder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setF(r0 + r, c0 + c, dark);
        }
      }
    };
    finder(0, 0);
    finder(0, N - 7);
    finder(N - 7, 0);
    for (let i = 8; i < N - 8; i++) {
      setF(6, i, i % 2 === 0);
      setF(i, 6, i % 2 === 0);
    }
    setF(N - 8, 8, 1);

    const al = ALIGN[ver];
    for (const r of al) {
      for (const c of al) {
        if (isFunc[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setF(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    // Reserve format & version info regions
    for (let i = 0; i <= 8; i++) {
      if (!isFunc[8][i]) isFunc[8][i] = 1;
      if (!isFunc[i][8]) isFunc[i][8] = 1;
    }
    for (let i = N - 8; i < N; i++) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
    if (ver >= 7) {
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 3; j++) {
          isFunc[i][N - 11 + j] = 1;
          isFunc[N - 11 + j][i] = 1;
        }
      }
    }

    // Evaluate all 8 masks (0..7) and pick lowest penalty score
    let bestMat = null;
    let bestScore = Infinity;
    const totalBits = finalCW.length * 8;

    for (let maskId = 0; maskId < 8; maskId++) {
      const mat = baseMat.map((row) => new Int8Array(row));
      const maskFn = MASK_FNS[maskId];
      let bitIdx = 0;

      for (let right = N - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        const up = ((right + 1) & 2) === 0;
        for (let step = 0; step < N; step++) {
          const r = up ? N - 1 - step : step;
          for (let lr = 0; lr < 2; lr++) {
            const c = right - lr;
            if (isFunc[r][c]) continue;
            let bit = 0;
            if (bitIdx < totalBits) {
              bit = (finalCW[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            mat[r][c] = maskFn(r, c) ? (bit ^ 1) : bit;
          }
        }
      }

      writeFormatAndVersion(mat, N, ver, ecc, maskId);
      const score = penaltyScore(mat, N);
      if (score < bestScore) {
        bestScore = score;
        bestMat = mat;
      }
    }

    return {
      ok: true,
      matrix: bestMat,
      version: ver,
      ecc,
      bytes: bytes.length,
      maxBytes: maxCap
    };
  };
})();
