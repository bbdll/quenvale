(function (root) {
  "use strict";

  var DELIMS = [",", ";", "\t", "|"];

  function stripBom(text) {
    if (text && text.charCodeAt(0) === 0xfeff) return text.slice(1);
    return text;
  }

  function detectEol(text) {
    var n = 0;
    var r = 0;
    var rn = 0;
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c === 13) {
        if (text.charCodeAt(i + 1) === 10) {
          rn++;
          i++;
        } else {
          r++;
        }
      } else if (c === 10) {
        n++;
      }
    }
    if (rn >= n && rn >= r && rn > 0) return "\r\n";
    if (r > n) return "\r";
    return "\n";
  }

  function parse(text, delimiter) {
    text = stripBom(String(text == null ? "" : text));
    var delim = delimiter || ",";
    var rows = [];
    var quoted = [];
    var row = [];
    var flags = [];
    var field = "";
    var inQuotes = false;
    var wasQuoted = false;
    var i = 0;
    var len = text.length;
    var sawAny = false;

    function endField() {
      row.push(field);
      flags.push(wasQuoted);
      field = "";
      wasQuoted = false;
    }

    function endRow() {
      endField();
      rows.push(row);
      quoted.push(flags);
      row = [];
      flags = [];
    }

    while (i < len) {
      var ch = text.charAt(i);
      sawAny = true;
      if (inQuotes) {
        if (ch === '"') {
          if (text.charAt(i + 1) === '"') {
            field += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
          i++;
          continue;
        }
        field += ch;
        i++;
        continue;
      }
      if (ch === '"') {
        inQuotes = true;
        wasQuoted = true;
        i++;
        continue;
      }
      if (ch === delim) {
        endField();
        i++;
        continue;
      }
      if (ch === "\r") {
        endRow();
        i += text.charAt(i + 1) === "\n" ? 2 : 1;
        continue;
      }
      if (ch === "\n") {
        endRow();
        i++;
        continue;
      }
      field += ch;
      i++;
    }

    if (inQuotes || field.length || row.length || wasQuoted || !sawAny) {
      if (sawAny || rows.length === 0) endRow();
    } else if (text.length && (text.charAt(len - 1) === "\n" || text.charAt(len - 1) === "\r")) {
      /* trailing newline: last record already closed */
    }

    if (rows.length === 1 && rows[0].length === 1 && rows[0][0] === "" && !quoted[0][0] && text === "") {
      return { rows: [], quoted: [], delimiter: delim };
    }

    return { rows: rows, quoted: quoted, delimiter: delim };
  }

  function scoreParse(result) {
    var rows = result.rows;
    if (!rows.length) return { score: 0, cols: 0, consistency: 0 };
    var counts = {};
    var i;
    var maxCols = 0;
    for (i = 0; i < rows.length; i++) {
      var n = rows[i].length;
      counts[n] = (counts[n] || 0) + 1;
      if (n > maxCols) maxCols = n;
    }
    var mode = 0;
    var modeCount = 0;
    for (var k in counts) {
      if (counts[k] > modeCount) {
        modeCount = counts[k];
        mode = Number(k);
      }
    }
    var consistency = modeCount / rows.length;
    var cols = mode;
    var score = consistency * 100 + Math.min(cols, 40) * 2;
    if (cols < 2) score -= 40;
    if (rows.length >= 2 && consistency < 0.6) score -= 30;
    return { score: score, cols: cols, consistency: consistency, maxCols: maxCols };
  }

  function detectDelimiter(text) {
    text = stripBom(String(text == null ? "" : text));
    var sample = text.length > 65536 ? text.slice(0, 65536) : text;
    var best = ",";
    var bestScore = -Infinity;
    for (var i = 0; i < DELIMS.length; i++) {
      var d = DELIMS[i];
      var parsed = parse(sample, d);
      var s = scoreParse(parsed);
      if (d === "\t" && sample.indexOf("\t") !== -1) s.score += 8;
      if (s.score > bestScore) {
        bestScore = s.score;
        best = d;
      }
    }
    return best;
  }

  function needsQuote(value, delimiter) {
    if (value == null) return false;
    var s = String(value);
    if (s.indexOf('"') !== -1) return true;
    if (s.indexOf("\n") !== -1 || s.indexOf("\r") !== -1) return true;
    if (s.indexOf(delimiter) !== -1) return true;
    if (s.length && (s.charAt(0) === " " || s.charAt(s.length - 1) === " ")) return true;
    return false;
  }

  function quoteField(value) {
    return '"' + String(value).replace(/"/g, '""') + '"';
  }

  function serialize(table, options) {
    options = options || {};
    var delimiter = options.delimiter || table.delimiter || ",";
    var mode = options.quoting || "preserve";
    var eol = options.eol || table.eol || "\n";
    var headers = table.headers || [];
    var rows = table.rows || [];
    var headerQuoted = table.headerQuoted || [];
    var quoted = table.quoted || [];
    var lines = [];

    function writeRow(values, flags) {
      var out = [];
      for (var c = 0; c < values.length; c++) {
        var v = values[c] == null ? "" : String(values[c]);
        var q = false;
        if (mode === "always") q = true;
        else if (mode === "necessary") q = needsQuote(v, delimiter);
        else {
          q = !!(flags && flags[c]) || needsQuote(v, delimiter);
        }
        out.push(q ? quoteField(v) : v);
      }
      return out.join(delimiter);
    }

    lines.push(writeRow(headers, headerQuoted));
    for (var r = 0; r < rows.length; r++) {
      lines.push(writeRow(rows[r], quoted[r]));
    }
    var body = lines.join(eol);
    if (options.trailingNewline !== false) body += eol;
    if (options.bom) body = "\ufeff" + body;
    return body;
  }

  function toObjects(table) {
    var headers = table.headers;
    var rows = table.rows;
    var out = [];
    for (var r = 0; r < rows.length; r++) {
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        var key = headers[c] === "" ? "column_" + (c + 1) : headers[c];
        if (Object.prototype.hasOwnProperty.call(obj, key)) key = key + "_" + (c + 1);
        obj[key] = rows[r][c] == null ? "" : String(rows[r][c]);
      }
      out.push(obj);
    }
    return out;
  }

  root.QuenvaleCSV = {
    DELIMS: DELIMS,
    stripBom: stripBom,
    detectEol: detectEol,
    parse: parse,
    detectDelimiter: detectDelimiter,
    needsQuote: needsQuote,
    serialize: serialize,
    toObjects: toObjects,
  };
})(typeof window !== "undefined" ? window : globalThis);
