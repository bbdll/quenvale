(function () {
  "use strict";

  var CSV = window.QuenvaleCSV;
  var M = window.QuenvaleModel;
  var SAMPLE = window.QuenvaleSample;

  var ROW_H = 32;
  var HEAD_H = 36;
  var NUM_W = 52;
  var OVERSCAN = 10;

  var ICONS = {
    undo: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7h6.5a3 3 0 1 1 0 6H8"/><path d="M4 7l2.5-2.5M4 7l2.5 2.5"/></svg>',
    redo: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12 7H5.5a3 3 0 1 0 0 6H8"/><path d="M12 7L9.5 4.5M12 7L9.5 9.5"/></svg>',
  };

  var state = {
    table: null,
    history: new M.History(),
    view: [],
    types: [],
    widths: [],
    search: "",
    filters: [],
    sortCol: -1,
    sortDir: "asc",
    active: { r: 0, c: 0 },
    selectedRow: 0,
    statsCol: 0,
    freeze: false,
    readOnly: false,
    dirty: false,
    delimMode: "auto",
    sourceText: "",
    sourceBom: false,
    editing: null,
  };

  var els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function iconButtons() {
    $("btn-undo").innerHTML = ICONS.undo;
    $("btn-redo").innerHTML = ICONS.redo;
  }

  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 500);
  }

  function pushHistory() {
    state.history.push(M.snapshot(state.table));
  }

  function markDirty() {
    state.dirty = true;
  }

  function defaultWidths(table) {
    var widths = [];
    for (var c = 0; c < table.headers.length; c++) {
      var w = Math.max(88, Math.min(240, table.headers[c].length * 9 + 36));
      var sample = Math.min(table.rows.length, 40);
      for (var r = 0; r < sample; r++) {
        var len = String(table.rows[r][c] || "").length;
        w = Math.max(w, Math.min(280, len * 7.4 + 20));
      }
      widths.push(Math.round(w));
    }
    return widths;
  }

  function rebuildView() {
    var table = state.table;
    state.types = M.columnTypes(table);
    state.view = M.applyFilters(table, state.filters);
    if (state.active.r >= state.view.length) state.active.r = Math.max(0, state.view.length - 1);
    if (state.active.c >= table.headers.length) state.active.c = Math.max(0, table.headers.length - 1);
    if (state.statsCol >= table.headers.length) state.statsCol = 0;
  }

  function loadText(text, fileName, delimMode) {
    var bom = text.charCodeAt(0) === 0xfeff;
    var raw = CSV.stripBom(text);
    var delim = delimMode && delimMode !== "auto" ? delimMode : CSV.detectDelimiter(raw);
    var parsed = CSV.parse(raw, delim);
    var table = M.createTable(parsed, {
      eol: CSV.detectEol(raw),
      bom: bom,
      fileName: fileName || "untitled.csv",
      sourceText: raw,
    });
    state.table = table;
    state.history = new M.History();
    state.sourceText = raw;
    state.sourceBom = bom;
    state.delimMode = delimMode || "auto";
    state.widths = defaultWidths(table);
    state.search = "";
    state.filters = [];
    state.sortCol = -1;
    state.sortDir = "asc";
    state.active = { r: 0, c: 0 };
    state.selectedRow = 0;
    state.statsCol = Math.min(3, table.headers.length - 1);
    state.dirty = false;
    state.readOnly = table.rows.length >= 50000;
    $("search").value = "";
    $("delim").value = state.delimMode === "auto" ? "auto" : delim;
    $("btn-view").setAttribute("aria-pressed", state.readOnly ? "true" : "false");
    $("btn-view").textContent = "View only";
    rebuildView();
    renderAll();
    els.gridWrap.scrollTop = 0;
    els.gridWrap.scrollLeft = 0;
  }

  function loadSample() {
    loadText(SAMPLE.csv, SAMPLE.name, ",");
    $("delim").value = ",";
    state.delimMode = ",";
  }

  function layoutWidths() {
    var widths = state.widths.slice();
    var wrapW = els.gridWrap ? els.gridWrap.clientWidth : 0;
    var sum = NUM_W;
    var i;
    for (i = 0; i < widths.length; i++) sum += widths[i];
    if (widths.length && wrapW > sum) widths[widths.length - 1] += wrapW - sum;
    return widths;
  }

  function totalWidth(widths) {
    var w = NUM_W;
    var cols = widths || state.widths;
    for (var i = 0; i < cols.length; i++) w += cols[i];
    return w;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function highlight(text, q) {
    var raw = String(text);
    if (!q) return escapeHtml(raw);
    var lower = raw.toLowerCase();
    var needle = q.toLowerCase();
    var out = "";
    var i = 0;
    while (i < raw.length) {
      var at = lower.indexOf(needle, i);
      if (at === -1) {
        out += escapeHtml(raw.slice(i));
        break;
      }
      out += escapeHtml(raw.slice(i, at));
      out += "<mark>" + escapeHtml(raw.slice(at, at + needle.length)) + "</mark>";
      i = at + needle.length;
    }
    return out;
  }

  function typeBadge(type) {
    if (type === "number") return "NUM";
    if (type === "mixed") return "MIX";
    if (type === "empty") return "EMP";
    return "TXT";
  }

  function renderGrid() {
    var table = state.table;
    var grid = $("grid");
    var wrap = els.gridWrap;
    var view = state.view;
    var widths = layoutWidths();
    var width = totalWidth(widths);
    var height = HEAD_H + view.length * ROW_H;
    grid.style.width = width + "px";
    grid.style.height = Math.max(height, wrap.clientHeight) + "px";
    grid.className = "grid" + (state.freeze ? " freeze" : "");

    var scrollTop = wrap.scrollTop;
    var viewH = wrap.clientHeight;
    var start = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN);
    var end = Math.min(view.length, Math.ceil((scrollTop + viewH) / ROW_H) + OVERSCAN);

    var html = "";
    html += '<div class="header-row" role="row">';
    html += '<div class="row-num" role="columnheader">#</div>';
    for (var c = 0; c < table.headers.length; c++) {
      var sortMark = "";
      if (state.sortCol === c) sortMark = '<span class="sort-ind">' + (state.sortDir === "asc" ? "ASC" : "DESC") + "</span>";
      html +=
        '<div class="head-cell col-' +
        c +
        '" role="columnheader" data-col="' +
        c +
        '" style="width:' +
        widths[c] +
        'px" aria-sort="' +
        (state.sortCol === c ? (state.sortDir === "asc" ? "ascending" : "descending") : "none") +
        '">';
      if (state.editing && state.editing.kind === "header" && state.editing.c === c) {
        html += '<input class="head-input" id="edit-input" value="' + escapeHtml(table.headers[c]) + '" />';
      } else {
        html += "<span>" + escapeHtml(table.headers[c]) + "</span>";
        html += '<span class="badge">' + typeBadge(state.types[c]) + "</span>";
        html += sortMark;
      }
      html += '<span class="resize" data-resize="' + c + '"></span></div>';
    }
    html += "</div>";

    for (var i = start; i < end; i++) {
      var src = view[i];
      var top = HEAD_H + i * ROW_H;
      var selected = src === state.selectedRow ? " selected" : "";
      html +=
        '<div class="data-row' +
        selected +
        '" role="row" data-view="' +
        i +
        '" data-src="' +
        src +
        '" style="top:' +
        top +
        "px;width:" +
        width +
        'px">';
      html += '<div class="row-num" role="rowheader">' + (src + 1) + "</div>";
      for (c = 0; c < table.headers.length; c++) {
        var val = table.rows[src][c];
        var active = state.active.r === i && state.active.c === c ? " active" : "";
        var num = state.types[c] === "number" ? " num" : "";
        html +=
          '<div class="cell col-' +
          c +
          active +
          num +
          '" role="gridcell" data-view="' +
          i +
          '" data-col="' +
          c +
          '" style="width:' +
          widths[c] +
          'px">';
        if (state.editing && state.editing.kind === "cell" && state.editing.r === src && state.editing.c === c) {
          html += '<input class="cell-input" id="edit-input" value="' + escapeHtml(val) + '" />';
        } else {
          html += highlight(val, state.search);
        }
        html += "</div>";
      }
      html += "</div>";
    }

    if (!view.length) {
      html += '<div class="empty-hint">No rows match the current filter or search.</div>';
    }

    grid.innerHTML = html;
    var input = $("edit-input");
    if (input) {
      input.focus();
      input.select();
    }
  }

  function fmt(n) {
    if (n == null || !isFinite(n)) return "n/a";
    var s = String(Math.round(n * 1000) / 1000);
    return s;
  }

  function renderStats() {
    var box = $("stats");
    var table = state.table;
    if (!table) return;
    var col = state.statsCol;
    var stats = M.columnStats(table, col, state.view);
    var html = "<h2>Column stats</h2>";
    html += '<p class="label">' + escapeHtml(table.headers[col]) + " · " + typeBadge(stats.type) + "</p>";
    html += '<dl class="stat-grid">';
    html += "<div><dt>Count</dt><dd>" + stats.count + "</dd></div>";
    html += "<div><dt>Empty</dt><dd>" + stats.empty + "</dd></div>";
    html += "<div><dt>Distinct</dt><dd>" + stats.distinct + "</dd></div>";
    html += "<div><dt>Filled</dt><dd>" + stats.filled + "</dd></div>";
    if (stats.type === "number") {
      html += "<div><dt>Min</dt><dd>" + fmt(stats.min) + "</dd></div>";
      html += "<div><dt>Max</dt><dd>" + fmt(stats.max) + "</dd></div>";
      html += "<div><dt>Mean</dt><dd>" + fmt(stats.mean) + "</dd></div>";
      html += "<div><dt>Median</dt><dd>" + fmt(stats.median) + "</dd></div>";
    }
    html += "</dl>";
    if (stats.histogram) {
      var max = 1;
      for (var i = 0; i < stats.histogram.length; i++) max = Math.max(max, stats.histogram[i].count);
      html += '<div class="label">Histogram</div><div class="hist" role="img" aria-label="Histogram of ' + escapeHtml(table.headers[col]) + '">';
      for (i = 0; i < stats.histogram.length; i++) {
        var h = Math.round((stats.histogram[i].count / max) * 72);
        html += '<span style="height:' + h + 'px" title="' + stats.histogram[i].count + '"></span>';
      }
      html += "</div>";
      html +=
        '<div class="hist-scale"><span>' +
        fmt(stats.min) +
        "</span><span>" +
        fmt(stats.max) +
        "</span></div>";
    } else if (stats.top) {
      html += '<div class="label">Top values</div><ul class="top-list">';
      for (i = 0; i < stats.top.length; i++) {
        var label = stats.top[i].value === "" ? "(empty)" : stats.top[i].value;
        html +=
          '<li><span class="v">' +
          escapeHtml(label) +
          '</span><span class="c">' +
          stats.top[i].count +
          "</span></li>";
      }
      html += "</ul>";
    }
    box.innerHTML = html;
  }

  function delimLabel(d) {
    if (d === "\t") return "tab";
    if (d === ",") return "comma";
    if (d === ";") return "semicolon";
    if (d === "|") return "pipe";
    return d;
  }

  function renderStatus() {
    var t = state.table;
    var bits = [];
    bits.push("<strong>" + state.view.length + "</strong> shown");
    bits.push(t.rows.length + " rows");
    bits.push(t.headers.length + " cols");
    bits.push(delimLabel(t.delimiter));
    bits.push(t.bom ? "UTF-8 BOM" : "UTF-8");
    bits.push(state.readOnly ? "view only" : "editing");
    bits.push(state.dirty ? "unsaved changes" : "no edits");
    bits.push("export writes a new file");
    $("status").innerHTML = bits.join("<span> · </span>");
    $("file-meta").textContent = t.fileName + (state.dirty ? " · edited" : "");
    $("btn-undo").disabled = !state.history.undo.length;
    $("btn-redo").disabled = !state.history.redo.length;
    $("btn-freeze").setAttribute("aria-pressed", state.freeze ? "true" : "false");
    $("btn-stats").setAttribute("aria-pressed", $("stats").classList.contains("open") ? "true" : "false");
    $("btn-view").setAttribute("aria-pressed", state.readOnly ? "true" : "false");
  }

  function renderFilters() {
    var box = $("filter-box");
    if (!box.classList.contains("show") && !state.filters.length) {
      box.innerHTML = "";
      return;
    }
    var html = '<span class="label">Rules</span>';
    for (var i = 0; i < state.filters.length; i++) {
      var f = state.filters[i];
      html += '<div class="filter-rule" data-i="' + i + '">';
      html += '<select data-k="col">';
      for (var c = 0; c < state.table.headers.length; c++) {
        html +=
          '<option value="' +
          c +
          '"' +
          (Number(f.col) === c ? " selected" : "") +
          ">" +
          escapeHtml(state.table.headers[c]) +
          "</option>";
      }
      html += "</select>";
      html += '<select data-k="op">';
      var ops = [
        ["contains", "contains"],
        ["eq", "equals"],
        ["neq", "not equals"],
        ["starts", "starts with"],
        ["empty", "is empty"],
        ["not_empty", "is not empty"],
        ["gt", "greater than"],
        ["lt", "less than"],
      ];
      for (var o = 0; o < ops.length; o++) {
        html += '<option value="' + ops[o][0] + '"' + (f.op === ops[o][0] ? " selected" : "") + ">" + ops[o][1] + "</option>";
      }
      html += "</select>";
      html += '<input type="text" data-k="value" value="' + escapeHtml(f.value || "") + '" />';
      html += '<button class="btn" type="button" data-remove="' + i + '">Remove</button>';
      html += "</div>";
    }
    html += '<button class="btn" type="button" id="btn-add-rule">Add rule</button>';
    box.innerHTML = html;
  }

  function renderAll() {
    renderGrid();
    renderStats();
    renderStatus();
    renderFilters();
  }

  function commitEdit() {
    if (!state.editing) return;
    var input = $("edit-input");
    if (!input) {
      state.editing = null;
      return;
    }
    var value = input.value;
    if (state.editing.kind === "header") {
      if (!state.readOnly && value !== state.table.headers[state.editing.c]) {
        pushHistory();
        M.renameHeader(state.table, state.editing.c, value);
        markDirty();
      }
    } else {
      var r = state.editing.r;
      var c = state.editing.c;
      if (!state.readOnly && value !== state.table.rows[r][c]) {
        pushHistory();
        M.setCell(state.table, r, c, value);
        markDirty();
      }
    }
    state.editing = null;
    rebuildView();
    renderAll();
  }

  function startEdit(kind, r, c) {
    if (state.readOnly) return;
    commitEdit();
    state.editing = { kind: kind, r: r, c: c };
    renderGrid();
  }

  function mutate(fn) {
    if (state.readOnly) return;
    commitEdit();
    pushHistory();
    fn();
    markDirty();
    rebuildView();
    renderAll();
  }

  function openPanel(html) {
    $("dialog").innerHTML = html;
    $("panel").hidden = false;
    $("panel").classList.add("show");
    var focusable = $("dialog").querySelector("button, input, select");
    if (focusable) focusable.focus();
  }

  function closePanel() {
    $("panel").classList.remove("show");
    $("panel").hidden = true;
    $("dialog").innerHTML = "";
  }

  function exportDialog() {
    var t = state.table;
    openPanel(
      "<h2>Export</h2>" +
        '<div class="row"><label class="label" for="ex-name">File name</label><input id="ex-name" type="text" value="' +
        escapeHtml(t.fileName.replace(/\.[^.]+$/, "") + "-export.csv") +
        '" /></div>' +
        '<div class="row"><label class="label" for="ex-delim">Delimiter</label><select id="ex-delim">' +
        '<option value=",">Comma</option><option value=";">Semicolon</option><option value="\t">Tab</option><option value="|">Pipe</option>' +
        "</select></div>" +
        '<div class="row"><label class="label" for="ex-quote">Quoting</label><select id="ex-quote">' +
        '<option value="preserve">Preserve original</option><option value="necessary">Quote when needed</option><option value="always">Quote every field</option>' +
        "</select></div>" +
        '<div class="actions"><button class="btn" type="button" id="ex-json">JSON</button><button class="btn" type="button" id="ex-cancel">Cancel</button><button class="btn btn-primary" type="button" id="ex-csv">Download CSV</button></div>'
    );
    $("ex-delim").value = t.delimiter;
    $("ex-cancel").onclick = closePanel;
    $("ex-csv").onclick = function () {
      var name = $("ex-name").value || "export.csv";
      var text = CSV.serialize(t, {
        delimiter: $("ex-delim").value,
        quoting: $("ex-quote").value,
        eol: t.eol,
        bom: t.bom,
      });
      download(name, text, "text/csv;charset=utf-8");
      closePanel();
    };
    $("ex-json").onclick = function () {
      var name = (t.fileName.replace(/\.[^.]+$/, "") || "export") + ".json";
      download(name, JSON.stringify(CSV.toObjects(t), null, 2), "application/json");
      closePanel();
    };
  }

  function cleanDialog() {
    if (state.readOnly) return;
    var cols = '<option value="-1">All columns</option>';
    for (var c = 0; c < state.table.headers.length; c++) {
      cols += '<option value="' + c + '">' + escapeHtml(state.table.headers[c]) + "</option>";
    }
    openPanel(
      "<h2>Clean data</h2>" +
        '<div class="row"><label class="label" for="cl-col">Column</label><select id="cl-col">' +
        cols +
        "</select></div>" +
        '<div class="row"><label class="label" for="cl-fill">Fill empty with</label><input id="cl-fill" type="text" value="" /></div>' +
        '<div class="row"><label class="label" for="cl-find">Find</label><input id="cl-find" type="text" /></div>' +
        '<div class="row"><label class="label" for="cl-repl">Replace</label><input id="cl-repl" type="text" /></div>' +
        '<div class="actions" style="flex-wrap:wrap">' +
        '<button class="btn" type="button" id="cl-trim">Trim whitespace</button>' +
        '<button class="btn" type="button" id="cl-dup">Remove duplicate rows</button>' +
        '<button class="btn" type="button" id="cl-fill-go">Fill empty</button>' +
        '<button class="btn" type="button" id="cl-upper">Upper case</button>' +
        '<button class="btn" type="button" id="cl-lower">Lower case</button>' +
        '<button class="btn" type="button" id="cl-title">Title case</button>' +
        '<button class="btn" type="button" id="cl-fr">Find and replace</button>' +
        '<button class="btn" type="button" id="cl-cancel">Close</button>' +
        "</div>"
    );
    function col() {
      return Number($("cl-col").value);
    }
    $("cl-cancel").onclick = closePanel;
    $("cl-trim").onclick = function () {
      mutate(function () {
        M.trimWhitespace(state.table);
      });
      closePanel();
    };
    $("cl-dup").onclick = function () {
      mutate(function () {
        M.removeDuplicateRows(state.table);
      });
      closePanel();
    };
    $("cl-fill-go").onclick = function () {
      var v = $("cl-fill").value;
      mutate(function () {
        M.fillEmpty(state.table, col(), v);
      });
      closePanel();
    };
    $("cl-upper").onclick = function () {
      mutate(function () {
        M.changeCase(state.table, col(), "upper");
      });
      closePanel();
    };
    $("cl-lower").onclick = function () {
      mutate(function () {
        M.changeCase(state.table, col(), "lower");
      });
      closePanel();
    };
    $("cl-title").onclick = function () {
      mutate(function () {
        M.changeCase(state.table, col(), "title");
      });
      closePanel();
    };
    $("cl-fr").onclick = function () {
      var find = $("cl-find").value;
      var repl = $("cl-repl").value;
      mutate(function () {
        M.findReplace(state.table, find, repl, { col: col(), caseSensitive: false });
      });
      closePanel();
    };
  }

  function readFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var buf = reader.result;
      var text = new TextDecoder("utf-8").decode(buf);
      var mode = $("delim").value;
      loadText(text, file.name, mode);
    };
    reader.readAsArrayBuffer(file);
  }

  function bind() {
    els.gridWrap = $("grid-wrap");

    $("btn-open").onclick = function () {
      $("file").click();
    };
    $("file").onchange = function () {
      if (this.files && this.files[0]) readFile(this.files[0]);
      this.value = "";
    };
    $("btn-sample").onclick = loadSample;
    $("btn-export").onclick = exportDialog;
    $("btn-undo").onclick = function () {
      commitEdit();
      if (state.history.undoOnce(state.table)) {
        state.widths = defaultWidths(state.table);
        rebuildView();
        renderAll();
      }
    };
    $("btn-redo").onclick = function () {
      commitEdit();
      if (state.history.redoOnce(state.table)) {
        state.widths = defaultWidths(state.table);
        rebuildView();
        renderAll();
      }
    };
    $("search").oninput = function () {
      state.search = this.value;
      rebuildView();
      renderAll();
    };
    $("btn-filter").onclick = function () {
      $("filter-box").classList.toggle("show");
      if (!state.filters.length) state.filters.push({ col: 0, op: "contains", value: "" });
      renderFilters();
    };
    $("filter-box").addEventListener("change", function (e) {
      var rule = e.target.closest(".filter-rule");
      if (!rule) return;
      var i = Number(rule.getAttribute("data-i"));
      var k = e.target.getAttribute("data-k");
      if (!k) return;
      state.filters[i][k] = k === "col" ? Number(e.target.value) : e.target.value;
      rebuildView();
      renderAll();
    });
    $("filter-box").addEventListener("input", function (e) {
      if (e.target.getAttribute("data-k") !== "value") return;
      var rule = e.target.closest(".filter-rule");
      var i = Number(rule.getAttribute("data-i"));
      state.filters[i].value = e.target.value;
      rebuildView();
      renderGrid();
      renderStats();
      renderStatus();
    });
    $("filter-box").addEventListener("click", function (e) {
      if (e.target.id === "btn-add-rule") {
        state.filters.push({ col: 0, op: "contains", value: "" });
        renderFilters();
      }
      var rem = e.target.getAttribute("data-remove");
      if (rem != null) {
        state.filters.splice(Number(rem), 1);
        rebuildView();
        renderAll();
      }
    });
    $("delim").onchange = function () {
      var mode = this.value;
      if (!state.sourceText) return;
      loadText(state.sourceBom ? "\ufeff" + state.sourceText : state.sourceText, state.table.fileName, mode);
    };
    $("btn-add-row").onclick = function () {
      mutate(function () {
        var at = state.view.length ? state.view[state.active.r] + 1 : state.table.rows.length;
        M.addRow(state.table, at);
      });
    };
    $("btn-del-row").onclick = function () {
      if (!state.view.length) return;
      mutate(function () {
        M.deleteRows(state.table, [state.view[state.active.r]]);
      });
    };
    $("btn-add-col").onclick = function () {
      mutate(function () {
        M.addColumn(state.table, "column_" + (state.table.headers.length + 1), state.active.c + 1);
        state.widths = defaultWidths(state.table);
      });
    };
    $("btn-del-col").onclick = function () {
      mutate(function () {
        M.deleteColumn(state.table, state.active.c);
        state.widths = defaultWidths(state.table);
      });
    };
    $("btn-clean").onclick = cleanDialog;
    $("btn-freeze").onclick = function () {
      state.freeze = !state.freeze;
      renderAll();
    };
    $("btn-view").onclick = function () {
      commitEdit();
      state.readOnly = !state.readOnly;
      $("btn-view").setAttribute("aria-pressed", state.readOnly ? "true" : "false");
      $("btn-view").textContent = "View only";
      renderStatus();
    };
    $("btn-stats").onclick = function () {
      $("stats").classList.toggle("open");
      renderStatus();
    };

    els.gridWrap.addEventListener("scroll", function () {
      if (state.editing) return;
      renderGrid();
    });

    $("grid").addEventListener("click", function (e) {
      var resize = e.target.getAttribute("data-resize");
      if (resize != null) return;
      var head = e.target.closest(".head-cell");
      if (head) {
        var col = Number(head.getAttribute("data-col"));
        state.statsCol = col;
        if (state.sortCol === col) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
        else {
          state.sortCol = col;
          state.sortDir = "asc";
        }
        mutateSort();
        return;
      }
      var cell = e.target.closest(".cell");
      if (cell) {
        state.active.r = Number(cell.getAttribute("data-view"));
        state.active.c = Number(cell.getAttribute("data-col"));
        state.selectedRow = state.view[state.active.r];
        state.statsCol = state.active.c;
        renderAll();
      }
    });

    $("grid").addEventListener("dblclick", function (e) {
      var head = e.target.closest(".head-cell");
      if (head) {
        startEdit("header", 0, Number(head.getAttribute("data-col")));
        return;
      }
      var cell = e.target.closest(".cell");
      if (cell) {
        var viewR = Number(cell.getAttribute("data-view"));
        startEdit("cell", state.view[viewR], Number(cell.getAttribute("data-col")));
      }
    });

    var resizing = null;
    $("grid").addEventListener("pointerdown", function (e) {
      var handle = e.target.closest(".resize");
      if (!handle) return;
      e.preventDefault();
      e.stopPropagation();
      var col = Number(handle.getAttribute("data-resize"));
      resizing = { col: col, x: e.clientX, w: state.widths[col] };
      handle.setPointerCapture(e.pointerId);
    });
    window.addEventListener("pointermove", function (e) {
      if (!resizing) return;
      var next = Math.max(64, Math.min(480, resizing.w + (e.clientX - resizing.x)));
      state.widths[resizing.col] = next;
      renderGrid();
    });
    window.addEventListener("pointerup", function () {
      resizing = null;
    });

    $("grid").addEventListener("keydown", function (e) {
      if (e.target.id === "edit-input") {
        if (e.key === "Enter") {
          e.preventDefault();
          commitEdit();
        } else if (e.key === "Escape") {
          e.preventDefault();
          state.editing = null;
          renderGrid();
        }
      }
    });
    $("grid").addEventListener("focusout", function (e) {
      if (e.target.id === "edit-input") commitEdit();
    });

    document.addEventListener("keydown", function (e) {
      var meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) $("btn-redo").click();
        else $("btn-undo").click();
        return;
      }
      if (meta && e.key.toLowerCase() === "y") {
        e.preventDefault();
        $("btn-redo").click();
        return;
      }
      if (meta && e.key.toLowerCase() === "f") {
        e.preventDefault();
        $("search").focus();
        return;
      }
      if (e.key === "Escape") {
        closePanel();
        return;
      }
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA")) return;
      if (!state.view.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        state.active.r = Math.min(state.view.length - 1, state.active.r + 1);
        state.selectedRow = state.view[state.active.r];
        renderAll();
        scrollActive();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        state.active.r = Math.max(0, state.active.r - 1);
        state.selectedRow = state.view[state.active.r];
        renderAll();
        scrollActive();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        state.active.c = Math.min(state.table.headers.length - 1, state.active.c + 1);
        state.statsCol = state.active.c;
        renderAll();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        state.active.c = Math.max(0, state.active.c - 1);
        state.statsCol = state.active.c;
        renderAll();
      } else if (e.key === "Enter") {
        e.preventDefault();
        startEdit("cell", state.view[state.active.r], state.active.c);
      }
    });

    var dragDepth = 0;
    window.addEventListener("dragenter", function (e) {
      e.preventDefault();
      dragDepth++;
      $("drop").classList.add("show");
    });
    window.addEventListener("dragover", function (e) {
      e.preventDefault();
    });
    window.addEventListener("dragleave", function (e) {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) $("drop").classList.remove("show");
    });
    window.addEventListener("drop", function (e) {
      e.preventDefault();
      dragDepth = 0;
      $("drop").classList.remove("show");
      var file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) readFile(file);
    });

    $("panel").addEventListener("click", function (e) {
      if (e.target.id === "panel") closePanel();
    });

    window.addEventListener("resize", function () {
      renderGrid();
    });
  }

  function mutateSort() {
    pushHistory();
    M.sortTable(state.table, state.sortCol, state.sortDir);
    markDirty();
    rebuildView();
    renderAll();
  }

  function scrollActive() {
    var top = HEAD_H + state.active.r * ROW_H;
    var wrap = els.gridWrap;
    if (top < wrap.scrollTop + HEAD_H) wrap.scrollTop = Math.max(0, top - HEAD_H);
    if (top + ROW_H > wrap.scrollTop + wrap.clientHeight) wrap.scrollTop = top + ROW_H - wrap.clientHeight;
  }

  function applyDemo() {
    state.freeze = true;
    state.statsCol = 3;
    state.active = { r: 0, c: 3 };
    $("search").value = "hinge";
    state.search = "hinge";
    $("stats").classList.add("open");
    rebuildView();
    renderAll();
  }

  window.addEventListener("error", function (ev) {
    window.__qvError = String(ev.message || ev.error || "error");
  });

  function init() {
    iconButtons();
    bind();
    loadSample();
    var params = new URLSearchParams(location.search);
    if (params.get("demo") === "1") applyDemo();
    if (params.get("selftest") === "1" && window.QuenvaleSelfTest) window.QuenvaleSelfTest.run();
  }

  window.QuenvaleApp = {
    state: state,
    loadText: loadText,
    loadSample: loadSample,
    rebuildView: rebuildView,
    renderAll: renderAll,
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
