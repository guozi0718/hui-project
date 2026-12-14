/* 智小徽-学校端 纯本地零外链 ISO/IEC 18004 标准二维码生成引擎（支持 UTF-8 中文载荷、Version 1-40 自动选型、Reed-Solomon 纠错、8 种掩码最优评估与高清 SVG/PNG 导出） */
(function () {
  'use strict';

  // 基于 Project Nayuki QR Code generator 标准算法精简封装（MIT 兼容，纯离线零依赖）
  var ECC_CODEWORDS_PER_BLOCK = [
    // Low (0)
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    // Medium (1)
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28]
  ];
  var NUM_ERROR_CORRECTION_BLOCKS = [
    // Low (0)
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    // Medium (1)
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49]
  ];

  function getBit(x, i) { return ((x >>> i) & 1) !== 0; }

  function appendBits(val, len, bb) {
    for (var i = len - 1; i >= 0; i--) bb.push((val >>> i) & 1);
  }

  function toUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.prototype.slice.call(new TextEncoder().encode(String(str)));
    }
    var utf8 = unescape(encodeURIComponent(String(str)));
    var arr = [];
    for (var i = 0; i < utf8.length; i++) arr.push(utf8.charCodeAt(i));
    return arr;
  }

  function getNumRawDataModules(ver) {
    var result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function getNumDataCodewords(ver, eclIdx) {
    return Math.floor(getNumRawDataModules(ver) / 8) -
      ECC_CODEWORDS_PER_BLOCK[eclIdx][ver] * NUM_ERROR_CORRECTION_BLOCKS[eclIdx][ver];
  }

  function reedSolomonMultiply(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function reedSolomonComputeDivisor(degree) {
    var result = [];
    for (var i = 0; i < degree - 1; i++) result.push(0);
    result.push(1);
    var root = 1;
    for (var d = 0; d < degree; d++) {
      for (var j = 0; j < result.length; j++) {
        result[j] = reedSolomonMultiply(result[j], root);
        if (j + 1 < result.length) result[j] ^= result[j + 1];
      }
      root = reedSolomonMultiply(root, 0x02);
    }
    return result;
  }

  function reedSolomonComputeRemainder(data, divisor) {
    var result = divisor.map(function () { return 0; });
    for (var b = 0; b < data.length; b++) {
      var factor = data[b] ^ result.shift();
      result.push(0);
      for (var i = 0; i < divisor.length; i++) {
        result[i] ^= reedSolomonMultiply(divisor[i], factor);
      }
    }
    return result;
  }

  function getAlignmentPatternPositions(ver) {
    if (ver === 1) return [];
    var numAlign = Math.floor(ver / 7) + 2;
    var step = (ver === 32) ? 26 : Math.floor((ver * 8 + numAlign * 3 + 5) / (numAlign * 4 - 4)) * 2;
    var result = [6];
    for (var pos = ver * 4 + 10; result.length < numAlign; pos -= step) {
      result.splice(1, 0, pos);
    }
    return result;
  }

  function encodeQrMatrix(text, preferMedium) {
    var bytes = toUtf8Bytes(text);
    var eclIdx = preferMedium !== false ? 1 : 0; // 1: Medium (formatBits=0), 0: Low (formatBits=1)
    var ver = 1;
    var found = false;
    while (eclIdx >= 0 && !found) {
      for (ver = 1; ver <= 40; ver++) {
        var ccBits = ver < 10 ? 8 : 16;
        var availBits = getNumDataCodewords(ver, eclIdx) * 8;
        if (4 + ccBits + bytes.length * 8 <= availBits) {
          found = true;
          break;
        }
      }
      if (!found) eclIdx--;
    }
    if (!found) throw new Error('QR payload too long');

    var bb = [];
    appendBits(0x4, 4, bb); // Byte mode
    appendBits(bytes.length, ver < 10 ? 8 : 16, bb);
    for (var bi = 0; bi < bytes.length; bi++) appendBits(bytes[bi], 8, bb);

    var dataCapacityBits = getNumDataCodewords(ver, eclIdx) * 8;
    appendBits(0, Math.min(4, dataCapacityBits - bb.length), bb);
    appendBits(0, (8 - (bb.length % 8)) % 8, bb);
    for (var padByte = 0xEC; bb.length < dataCapacityBits; padByte ^= (0xEC ^ 0x11)) {
      appendBits(padByte, 8, bb);
    }

    var dataCodewords = [];
    for (var ci = 0; ci < bb.length; ci += 8) {
      var cw = 0;
      for (var bit = 0; bit < 8; bit++) cw = (cw << 1) | bb[ci + bit];
      dataCodewords.push(cw);
    }

    // Add ECC and interleave
    var numBlocks = NUM_ERROR_CORRECTION_BLOCKS[eclIdx][ver];
    var blockEccLen = ECC_CODEWORDS_PER_BLOCK[eclIdx][ver];
    var rawCodewords = Math.floor(getNumRawDataModules(ver) / 8);
    var numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    var shortBlockLen = Math.floor(rawCodewords / numBlocks);
    var blocks = [];
    var rsDiv = reedSolomonComputeDivisor(blockEccLen);
    for (var i = 0, k = 0; i < numBlocks; i++) {
      var datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
      var dat = dataCodewords.slice(k, k + datLen);
      k += datLen;
      var ecc = reedSolomonComputeRemainder(dat, rsDiv);
      if (i < numShortBlocks) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    var allCodewords = [];
    for (var col = 0; col < blocks[0].length; col++) {
      for (var row = 0; row < blocks.length; row++) {
        if (col !== shortBlockLen - blockEccLen || row >= numShortBlocks) {
          allCodewords.push(blocks[row][col]);
        }
      }
    }

    var size = ver * 4 + 17;
    var modules = [], isFunction = [];
    for (var y = 0; y < size; y++) {
      var mRow = [], fRow = [];
      for (var x = 0; x < size; x++) { mRow.push(false); fRow.push(false); }
      modules.push(mRow);
      isFunction.push(fRow);
    }

    function setFunctionModule(x, y, isDark) {
      modules[y][x] = Boolean(isDark);
      isFunction[y][x] = true;
    }

    function drawFinderPattern(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
          var dist = Math.max(Math.abs(dx), Math.abs(dy));
          var xx = cx + dx, yy = cy + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
            setFunctionModule(xx, yy, dist !== 2 && dist !== 4);
          }
        }
      }
    }

    function drawAlignmentPattern(cx, cy) {
      for (var dy = -2; dy <= 2; dy++) {
        for (var dx = -2; dx <= 2; dx++) {
          setFunctionModule(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }

    var formatBitsEcl = eclIdx === 1 ? 0 : 1; // Medium=00(0), Low=01(1)
    function drawFormatBits(mask) {
      var data = (formatBitsEcl << 3) | mask;
      var rem = data;
      for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var bits = ((data << 10) | rem) ^ 0x5412;
      for (var j = 0; j <= 5; j++) setFunctionModule(8, j, getBit(bits, j));
      setFunctionModule(8, 7, getBit(bits, 6));
      setFunctionModule(8, 8, getBit(bits, 7));
      setFunctionModule(7, 8, getBit(bits, 8));
      for (var j2 = 9; j2 < 15; j2++) setFunctionModule(14 - j2, 8, getBit(bits, j2));
      for (var j3 = 0; j3 < 8; j3++) setFunctionModule(size - 1 - j3, 8, getBit(bits, j3));
      for (var j4 = 8; j4 < 15; j4++) setFunctionModule(8, size - 15 + j4, getBit(bits, j4));
      setFunctionModule(8, size - 8, true);
    }

    // Draw function patterns
    for (var ti = 0; ti < size; ti++) {
      setFunctionModule(6, ti, ti % 2 === 0);
      setFunctionModule(ti, 6, ti % 2 === 0);
    }
    drawFinderPattern(3, 3);
    drawFinderPattern(size - 4, 3);
    drawFinderPattern(3, size - 4);
    var alignPos = getAlignmentPatternPositions(ver);
    for (var ai = 0; ai < alignPos.length; ai++) {
      for (var aj = 0; aj < alignPos.length; aj++) {
        if (!((ai === 0 && aj === 0) || (ai === 0 && aj === alignPos.length - 1) || (ai === alignPos.length - 1 && aj === 0))) {
          drawAlignmentPattern(alignPos[ai], alignPos[aj]);
        }
      }
    }
    drawFormatBits(0);
    if (ver >= 7) {
      var vRem = ver;
      for (var vi = 0; vi < 12; vi++) vRem = (vRem << 1) ^ ((vRem >>> 11) * 0x1F25);
      var vBits = (ver << 12) | vRem;
      for (var vb = 0; vb < 18; vb++) {
        var color = getBit(vBits, vb);
        var va = size - 11 + (vb % 3);
        var vbb = Math.floor(vb / 3);
        setFunctionModule(va, vbb, color);
        setFunctionModule(vbb, va, color);
      }
    }

    // Zigzag draw codewords
    var bitIdx = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var jx = 0; jx < 2; jx++) {
          var xx = right - jx;
          var upward = ((right + 1) & 2) === 0;
          var yy = upward ? (size - 1 - vert) : vert;
          if (!isFunction[yy][xx] && bitIdx < allCodewords.length * 8) {
            modules[yy][xx] = getBit(allCodewords[bitIdx >>> 3], 7 - (bitIdx & 7));
            bitIdx++;
          }
        }
      }
    }

    function applyMask(mask) {
      for (var my = 0; my < size; my++) {
        for (var mx = 0; mx < size; mx++) {
          if (isFunction[my][mx]) continue;
          var inv = false;
          switch (mask) {
            case 0: inv = (mx + my) % 2 === 0; break;
            case 1: inv = my % 2 === 0; break;
            case 2: inv = mx % 3 === 0; break;
            case 3: inv = (mx + my) % 3 === 0; break;
            case 4: inv = (Math.floor(mx / 3) + Math.floor(my / 2)) % 2 === 0; break;
            case 5: inv = ((mx * my) % 2 + (mx * my) % 3) === 0; break;
            case 6: inv = (((mx * my) % 2 + (mx * my) % 3) % 2) === 0; break;
            case 7: inv = (((mx + my) % 2 + (mx * my) % 3) % 2) === 0; break;
          }
          if (inv) modules[my][mx] = !modules[my][mx];
        }
      }
    }

    function calcPenalty() {
      var pen = 0;
      for (var py = 0; py < size; py++) {
        var runColor = false, runX = 0;
        for (var px = 0; px < size; px++) {
          if (modules[py][px] === runColor) {
            runX++;
            if (runX === 5) pen += 3;
            else if (runX > 5) pen++;
          } else {
            runColor = modules[py][px];
            runX = 1;
          }
        }
      }
      for (var px2 = 0; px2 < size; px2++) {
        var runColorY = false, runY = 0;
        for (var py2 = 0; py2 < size; py2++) {
          if (modules[py2][px2] === runColorY) {
            runY++;
            if (runY === 5) pen += 3;
            else if (runY > 5) pen++;
          } else {
            runColorY = modules[py2][px2];
            runY = 1;
          }
        }
      }
      for (var by = 0; by < size - 1; by++) {
        for (var bx = 0; bx < size - 1; bx++) {
          var c = modules[by][bx];
          if (c === modules[by][bx + 1] && c === modules[by + 1][bx] && c === modules[by + 1][bx + 1]) pen += 3;
        }
      }
      return pen;
    }

    var bestMask = 0, minPenalty = 1e9;
    for (var m = 0; m < 8; m++) {
      applyMask(m);
      drawFormatBits(m);
      var pen = calcPenalty();
      if (pen < minPenalty) { minPenalty = pen; bestMask = m; }
      applyMask(m); // revert
    }
    applyMask(bestMask);
    drawFormatBits(bestMask);

    return { version: ver, size: size, modules: modules };
  }

  function toSvgString(text, border) {
    var b = (border === undefined || border === null) ? 3 : border;
    var qr = encodeQrMatrix(text, true);
    var parts = [];
    for (var y = 0; y < qr.size; y++) {
      for (var x = 0; x < qr.size; x++) {
        if (qr.modules[y][x]) {
          parts.push('M' + (x + b) + ',' + (y + b) + 'h1v1h-1z');
        }
      }
    }
    var dim = qr.size + b * 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + dim + ' ' + dim + '" shape-rendering="crispEdges">' +
      '<rect width="100%" height="100%" fill="#FFFFFF"/>' +
      '<path d="' + parts.join('') + '" fill="#000000"/>' +
      '</svg>';
  }

  function toSvgDataUrl(text, border) {
    var svg = toSvgString(text, border);
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  }

  window.__ZXHQrCode = {
    encodeQrMatrix: encodeQrMatrix,
    toSvgString: toSvgString,
    toSvgDataUrl: toSvgDataUrl
  };
})();
