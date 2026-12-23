(function (root) {
  "use strict";

  var NUM_RE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$|^-?\.\d+$/;

  function cloneMatrix(m) {
    var out = new Array(m.length);
    for (var i = 0; i < m.length; i++) out[i] = m[i].slice();
    return out;
  }

  function cloneFlags(m) {
    return cloneMatrix(m);
  }

  function padRow(row, n, fill) {
    var out = row.slice();
    while (out.length < n) out.push(fill);
    if (out.length > n) out.length = n;
    return out;
  }

  function isNumericText(s) {
    if (s == null) return false;
    var t = String(s).trim();
    if (!t) return false;
    return NUM_RE.test(t);
  }

  function asNumber(s) {
    if (!isNumericText(s)) return null;
    var n = Number(String(s).trim());
    return isFinite(n) ? n : null;
  }

  function inferType(values) {
    var seen = 0;
    var numeric = 0;
    for (var i = 0; i < values.length; i++) {
      var v = values[i];
      if (v == null || String(v).trim() === "") continue;
      seen++;
      if (isNumericText(v)) numeric++;
    }
    if (seen === 0) return "empty";
    if (numeric === seen) return "number";
    if (numeric > 0) return "mixed";
    return "text";
  }

  function createTable(parsed, meta) {
    meta = meta || {};
    var raw = parsed.rows || [];
    var flags = parsed.quoted || [];
    var headers;
    var headerQuoted;
    var rows;
    var quoted;
    if (!raw.length) {
      headers = ["column_1"];
      headerQuoted = [false];
      rows = [];
      quoted = [];
    } else {
      headers = raw[0].map(function (h, i) {
        return h === "" ? "column_" + (i + 1) : String(h);
      });
      headerQuoted = padRow(flags[0] || [], headers.length, false);
      rows = [];
      quoted = [];
      var width = headers.length;
      for (var r = 1; r < raw.length; r++) {
        if (raw[r].length > width) width = raw[r].length;
      }
      if (width > headers.length) {
        for (var c = headers.length; c < width; c++) {
          headers.push("column_" + (c + 1));
          headerQuoted.push(false);
        }
      }
      for (r = 1; r < raw.length; r++) {
        rows.push(padRow(raw[r].map(String), width, ""));
        quoted.push(padRow(flags[r] || [], width, false));
      }
    }
    return {
      headers: headers,
      headerQuoted: headerQuoted,
      rows: rows,
      quoted: quoted,
      delimiter: parsed.delimiter || ",",
      eol: meta.eol || "\n",
      bom: !!meta.bom,
      fileName: meta.fileName || "untitled.csv",
      sourceText: meta.sourceText || "",
    };
  }

  function snapshot(table) {
    return {
      headers: table.headers.slice(),
      headerQuoted: table.headerQuoted.slice(),
      rows: cloneMatrix(table.rows),
      quoted: cloneFlags(table.quoted),
      delimiter: table.delimiter,
      fileName: table.fileName,
    };
  }

  function restore(table, snap) {
    table.headers = snap.headers.slice();
    table.headerQuoted = snap.headerQuoted.slice();
    table.rows = cloneMatrix(snap.rows);
    table.quoted = cloneFlags(snap.quoted);
    table.delimiter = snap.delimiter;
    table.fileName = snap.fileName;
  }

  function columnValues(table, col) {
    var out = new Array(table.rows.length);
    for (var i = 0; i < table.rows.length; i++) out[i] = table.rows[i][col];
    return out;
  }

  function columnTypes(table) {
    var types = [];
    for (var c = 0; c < table.headers.length; c++) {
      types.push(inferType(columnValues(table, c)));
    }
    return types;
  }

  function compareValues(a, b, type) {
    var ae = a == null || String(a).trim() === "";
    var be = b == null || String(b).trim() === "";
    if (ae && be) return 0;
    if (ae) return 1;
    if (be) return -1;
    if (type === "number") {
      var na = asNumber(a);
      var nb = asNumber(b);
      if (na != null && nb != null) {
        if (na < nb) return -1;
        if (na > nb) return 1;
        return 0;
      }
    }
    var sa = String(a);
    var sb = String(b);
    if (sa < sb) return -1;
    if (sa > sb) return 1;
    return 0;
  }

  function sortTable(table, col, dir) {
    var type = inferType(columnValues(table, col));
    var idx = table.rows.map(function (_, i) {
      return i;
    });
    var mul = dir === "desc" ? -1 : 1;
    idx.sort(function (i, j) {
      var cmp = compareValues(table.rows[i][col], table.rows[j][col], type);
      if (cmp !== 0) return cmp * mul;
      return i - j;
    });
    table.rows = idx.map(function (i) {
      return table.rows[i];
    });
    table.quoted = idx.map(function (i) {
      return table.quoted[i];
    });
  }

  function matchFilter(value, rule, type) {
    var v = value == null ? "" : String(value);
    var op = rule.op;
    var q = rule.value == null ? "" : String(rule.value);
    if (op === "empty") return v.trim() === "";
    if (op === "not_empty") return v.trim() !== "";
    if (op === "eq") return v === q;
    if (op === "neq") return v !== q;
    if (op === "contains") return v.toLowerCase().indexOf(q.toLowerCase()) !== -1;
    if (op === "starts") return v.toLowerCase().indexOf(q.toLowerCase()) === 0;
    if (op === "gt" || op === "lt" || op === "gte" || op === "lte") {
      var nv = asNumber(v);
      var nq = asNumber(q);
      if (nv == null || nq == null) {
        if (type === "number") return false;
        if (op === "gt") return v > q;
        if (op === "lt") return v < q;
        if (op === "gte") return v >= q;
        return v <= q;
      }
      if (op === "gt") return nv > nq;
      if (op === "lt") return nv < nq;
      if (op === "gte") return nv >= nq;
      return nv <= nq;
    }
    return true;
  }

  function applyFilters(table, rules) {
    var types = columnTypes(table);
    var idx = [];
    for (var r = 0; r < table.rows.length; r++) {
      var ok = true;
      for (var i = 0; i < rules.length; i++) {
        var rule = rules[i];
        if (rule.col == null || rule.col < 0) continue;
        if (!rule.op) continue;
        if ((rule.op === "contains" || rule.op === "eq" || rule.op === "neq" || rule.op === "starts" || rule.op === "gt" || rule.op === "lt" || rule.op === "gte" || rule.op === "lte") && String(rule.value || "") === "") {
          continue;
        }
        if (!matchFilter(table.rows[r][rule.col], rule, types[rule.col])) {
          ok = false;
          break;
        }
      }
      if (ok) idx.push(r);
    }
    return idx;
  }

  function median(nums) {
    if (!nums.length) return null;
    var a = nums.slice().sort(function (x, y) {
      return x - y;
    });
    var mid = Math.floor(a.length / 2);
    if (a.length % 2) return a[mid];
    return (a[mid - 1] + a[mid]) / 2;
  }

  function histogram(nums, bins) {
    bins = bins || 10;
    if (!nums.length) return [];
    var min = nums[0];
    var max = nums[0];
    for (var i = 1; i < nums.length; i++) {
      if (nums[i] < min) min = nums[i];
      if (nums[i] > max) max = nums[i];
    }
    if (min === max) {
      return [{ from: min, to: max, count: nums.length }];
    }
    var width = (max - min) / bins;
    var counts = new Array(bins);
    for (i = 0; i < bins; i++) counts[i] = 0;
    for (i = 0; i < nums.length; i++) {
      var b = Math.floor((nums[i] - min) / width);
      if (b >= bins) b = bins - 1;
      if (b < 0) b = 0;
      counts[b]++;
    }
    var out = [];
    for (i = 0; i < bins; i++) {
      out.push({ from: min + i * width, to: min + (i + 1) * width, count: counts[i] });
    }
    return out;
  }

  function columnStats(table, col, rowIndex) {
    var values = [];
    var source = rowIndex || table.rows.map(function (_, i) {
      return i;
    });
    for (var i = 0; i < source.length; i++) values.push(table.rows[source[i]][col]);
    var type = inferType(values);
    var empty = 0;
    var distinctMap = {};
    var distinct = 0;
    var nums = [];
    var freq = {};
    for (i = 0; i < values.length; i++) {
      var v = values[i] == null ? "" : String(values[i]);
      if (v.trim() === "") empty++;
      if (!Object.prototype.hasOwnProperty.call(distinctMap, v)) {
        distinctMap[v] = true;
        distinct++;
      }
      freq[v] = (freq[v] || 0) + 1;
      var n = asNumber(v);
      if (n != null) nums.push(n);
    }
    var stats = {
      type: type,
      count: values.length,
      empty: empty,
      filled: values.length - empty,
      distinct: distinct,
    };
    if (type === "number" && nums.length) {
      var min = nums[0];
      var max = nums[0];
      var sum = 0;
      for (i = 0; i < nums.length; i++) {
        if (nums[i] < min) min = nums[i];
        if (nums[i] > max) max = nums[i];
        sum += nums[i];
      }
      stats.min = min;
      stats.max = max;
      stats.mean = sum / nums.length;
      stats.median = median(nums);
      stats.histogram = histogram(nums, 10);
    } else {
      var pairs = Object.keys(freq).map(function (k) {
        return { value: k, count: freq[k] };
      });
      pairs.sort(function (a, b) {
        if (b.count !== a.count) return b.count - a.count;
        if (a.value < b.value) return -1;
        if (a.value > b.value) return 1;
        return 0;
      });
      stats.top = pairs.slice(0, 8);
    }
    return stats;
  }

  function setCell(table, r, c, value) {
    var prev = table.rows[r][c];
    table.rows[r][c] = value;
    if (table.quoted[r]) table.quoted[r][c] = QuenvaleCSVNeeds(value, table.delimiter) || table.quoted[r][c];
    return prev;
  }

  function QuenvaleCSVNeeds(value, delimiter) {
    var csv = root.QuenvaleCSV;
    return csv ? csv.needsQuote(value, delimiter) : false;
  }

  function addRow(table, at) {
    var row = [];
    var flags = [];
    for (var c = 0; c < table.headers.length; c++) {
      row.push("");
      flags.push(false);
    }
    if (at == null || at < 0 || at > table.rows.length) at = table.rows.length;
    table.rows.splice(at, 0, row);
    table.quoted.splice(at, 0, flags);
    return at;
  }

  function deleteRows(table, indices) {
    var set = {};
    for (var i = 0; i < indices.length; i++) set[indices[i]] = true;
    var rows = [];
    var quoted = [];
    for (i = 0; i < table.rows.length; i++) {
      if (set[i]) continue;
      rows.push(table.rows[i]);
      quoted.push(table.quoted[i]);
    }
    table.rows = rows;
    table.quoted = quoted;
  }

  function addColumn(table, name, at) {
    if (at == null || at < 0 || at > table.headers.length) at = table.headers.length;
    var label = name || "column_" + (table.headers.length + 1);
    table.headers.splice(at, 0, label);
    table.headerQuoted.splice(at, 0, false);
    for (var r = 0; r < table.rows.length; r++) {
      table.rows[r].splice(at, 0, "");
      table.quoted[r].splice(at, 0, false);
    }
    return at;
  }

  function deleteColumn(table, col) {
    if (table.headers.length <= 1) return false;
    table.headers.splice(col, 1);
    table.headerQuoted.splice(col, 1);
    for (var r = 0; r < table.rows.length; r++) {
      table.rows[r].splice(col, 1);
      table.quoted[r].splice(col, 1);
    }
    return true;
  }

  function renameHeader(table, col, name) {
    table.headers[col] = name;
  }

  function trimWhitespace(table, cols) {
    var changed = 0;
    var targets = cols && cols.length ? cols : table.headers.map(function (_, i) {
      return i;
    });
    for (var r = 0; r < table.rows.length; r++) {
      for (var i = 0; i < targets.length; i++) {
        var c = targets[i];
        var next = String(table.rows[r][c]).trim();
        if (next !== table.rows[r][c]) {
          table.rows[r][c] = next;
          changed++;
        }
      }
    }
    for (i = 0; i < table.headers.length; i++) {
      var h = String(table.headers[i]).trim();
      if (h !== table.headers[i]) {
        table.headers[i] = h;
        changed++;
      }
    }
    return changed;
  }

  function removeDuplicateRows(table) {
    var seen = {};
    var rows = [];
    var quoted = [];
    var removed = 0;
    for (var r = 0; r < table.rows.length; r++) {
      var key = table.rows[r].join("\u0001");
      if (seen[key]) {
        removed++;
        continue;
      }
      seen[key] = true;
      rows.push(table.rows[r]);
      quoted.push(table.quoted[r]);
    }
    table.rows = rows;
    table.quoted = quoted;
    return removed;
  }

  function fillEmpty(table, col, value) {
    var changed = 0;
    var cols = col == null || col < 0 ? table.headers.map(function (_, i) { return i; }) : [col];
    for (var r = 0; r < table.rows.length; r++) {
      for (var i = 0; i < cols.length; i++) {
        var c = cols[i];
        if (String(table.rows[r][c]).trim() === "") {
          table.rows[r][c] = value;
          changed++;
        }
      }
    }
    return changed;
  }

  function changeCase(table, col, mode) {
    var changed = 0;
    var cols = col == null || col < 0 ? table.headers.map(function (_, i) { return i; }) : [col];
    for (var r = 0; r < table.rows.length; r++) {
      for (var i = 0; i < cols.length; i++) {
        var c = cols[i];
        var v = String(table.rows[r][c]);
        var next = v;
        if (mode === "upper") next = v.toUpperCase();
        else if (mode === "lower") next = v.toLowerCase();
        else if (mode === "title") {
          next = v.replace(/\S+/g, function (w) {
            return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
          });
        }
        if (next !== v) {
          table.rows[r][c] = next;
          changed++;
        }
      }
    }
    return changed;
  }

  function findReplace(table, find, replace, options) {
    options = options || {};
    var changed = 0;
    if (!find) return 0;
    var cols = options.col == null || options.col < 0 ? table.headers.map(function (_, i) { return i; }) : [options.col];
    var needle = options.caseSensitive ? find : find.toLowerCase();
    for (var r = 0; r < table.rows.length; r++) {
      for (var i = 0; i < cols.length; i++) {
        var c = cols[i];
        var v = String(table.rows[r][c]);
        var hay = options.caseSensitive ? v : v.toLowerCase();
        if (hay.indexOf(needle) === -1) continue;
        var next;
        if (options.caseSensitive) next = v.split(find).join(replace);
        else {
          next = "";
          var idx = 0;
          var lower = v.toLowerCase();
          var f = find.toLowerCase();
          while (idx < v.length) {
            var at = lower.indexOf(f, idx);
            if (at === -1) {
              next += v.slice(idx);
              break;
            }
            next += v.slice(idx, at) + replace;
            idx = at + find.length;
          }
        }
        if (next !== v) {
          table.rows[r][c] = next;
          changed++;
        }
      }
    }
    return changed;
  }

  function History() {
    this.undo = [];
    this.redo = [];
    this.limit = 80;
  }

  History.prototype.push = function (snap) {
    this.undo.push(snap);
    if (this.undo.length > this.limit) this.undo.shift();
    this.redo = [];
  };

  History.prototype.undoOnce = function (table) {
    if (!this.undo.length) return false;
    this.redo.push(snapshot(table));
    restore(table, this.undo.pop());
    return true;
  };

  History.prototype.redoOnce = function (table) {
    if (!this.redo.length) return false;
    this.undo.push(snapshot(table));
    restore(table, this.redo.pop());
    return true;
  };

  root.QuenvaleModel = {
    isNumericText: isNumericText,
    asNumber: asNumber,
    inferType: inferType,
    createTable: createTable,
    snapshot: snapshot,
    restore: restore,
    columnValues: columnValues,
    columnTypes: columnTypes,
    compareValues: compareValues,
    sortTable: sortTable,
    applyFilters: applyFilters,
    columnStats: columnStats,
    setCell: setCell,
    addRow: addRow,
    deleteRows: deleteRows,
    addColumn: addColumn,
    deleteColumn: deleteColumn,
    renameHeader: renameHeader,
    trimWhitespace: trimWhitespace,
    removeDuplicateRows: removeDuplicateRows,
    fillEmpty: fillEmpty,
    changeCase: changeCase,
    findReplace: findReplace,
    History: History,
    median: median,
    histogram: histogram,
  };
})(typeof window !== "undefined" ? window : globalThis);
