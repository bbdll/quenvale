(function (root) {
  "use strict";

  function assert(cond, msg) {
    if (!cond) throw new Error(msg);
  }

  function run() {
    var CSV = root.QuenvaleCSV;
    var M = root.QuenvaleModel;
    var log = [];
    var failed = 0;

    function test(name, fn) {
      try {
        fn();
        log.push("PASS " + name);
      } catch (err) {
        failed++;
        log.push("FAIL " + name + " :: " + err.message);
      }
    }

    test("plain rows", function () {
      var p = CSV.parse("a,b\n1,2\n", ",");
      assert(p.rows.length === 2, "row count");
      assert(p.rows[1][1] === "2", "cell");
    });

    test("quoted comma", function () {
      var p = CSV.parse('name,note\nbolt,"packs of 10, not singles"\n', ",");
      assert(p.rows[1][1] === "packs of 10, not singles", "quoted field");
      assert(p.quoted[1][1] === true, "quote flag");
    });

    test("escaped quotes", function () {
      var p = CSV.parse('a\n"say ""hi"""\n', ",");
      assert(p.rows[1][0] === 'say "hi"', "escaped");
    });

    test("newline inside quotes", function () {
      var p = CSV.parse('a,b\n"line1\nline2",x\n', ",");
      assert(p.rows.length === 2, "still two records");
      assert(p.rows[1][0] === "line1\nline2", "embedded newline");
    });

    test("utf-8 bom", function () {
      var p = CSV.parse("\ufeffsku,name\n00041,hinge\n", ",");
      assert(p.rows[0][0] === "sku", "bom stripped");
      assert(p.rows[1][0] === "00041", "leading zeros kept");
    });

    test("detect semicolon", function () {
      var d = CSV.detectDelimiter("a;b;c\n1;2;3\n4;5;6\n");
      assert(d === ";", "got " + d);
    });

    test("detect tab", function () {
      var d = CSV.detectDelimiter("a\tb\tc\n1\t2\t3\n");
      assert(d === "\t", "got tab");
    });

    test("detect pipe", function () {
      var d = CSV.detectDelimiter("a|b|c\n1|2|3\n");
      assert(d === "|", "got pipe");
    });

    test("preserve quoting", function () {
      var p = CSV.parse('sku,note\n00041,"packs of 10, not singles"\n00042,plain\n', ",");
      var table = M.createTable(p, { fileName: "t.csv" });
      var out = CSV.serialize(table, { quoting: "preserve", delimiter: ",", trailingNewline: true });
      assert(out.indexOf('"packs of 10, not singles"') !== -1, "kept quotes");
      assert(out.indexOf("00042,plain") !== -1, "plain unquoted");
      assert(out.indexOf("00041") !== -1, "zeros kept");
    });

    test("necessary quoting", function () {
      var p = CSV.parse("a,b\n1,hello\n", ",");
      var table = M.createTable(p, {});
      table.rows[0][1] = "hello, world";
      var out = CSV.serialize(table, { quoting: "necessary", delimiter: "," });
      assert(out.indexOf('"hello, world"') !== -1, "quoted needed field");
    });

    test("numeric sort stable", function () {
      var p = CSV.parse("n,id\n10,a\n2,b\n2,c\n1,d\n", ",");
      var table = M.createTable(p, {});
      M.sortTable(table, 0, "asc");
      assert(table.rows[0][0] === "1", "min first");
      assert(table.rows[1][1] === "b" && table.rows[2][1] === "c", "stable ties");
      assert(table.rows[3][0] === "10", "numeric not lexical");
    });

    test("leading zero stays text type", function () {
      assert(M.inferType(["00041", "00042"]) === "text", "sku text");
      assert(M.inferType(["4.80", "1.15"]) === "number", "price number");
    });

    test("filter contains", function () {
      var p = CSV.parse("name\nBrass hinge\nOak dowel\n", ",");
      var table = M.createTable(p, {});
      var idx = M.applyFilters(table, [{ col: 0, op: "contains", value: "hinge" }]);
      assert(idx.length === 1 && idx[0] === 0, "one hit");
    });

    test("stats median mean", function () {
      var p = CSV.parse("n\n1\n2\n3\n4\n", ",");
      var table = M.createTable(p, {});
      var s = M.columnStats(table, 0);
      assert(s.min === 1 && s.max === 4, "minmax");
      assert(s.mean === 2.5, "mean");
      assert(s.median === 2.5, "median");
      assert(s.histogram.length === 10, "bins");
    });

    test("trim and duplicates", function () {
      var p = CSV.parse("a\n  x  \nx\n", ",");
      var table = M.createTable(p, {});
      M.trimWhitespace(table);
      assert(table.rows[0][0] === "x", "trimmed");
      var removed = M.removeDuplicateRows(table);
      assert(removed === 1 && table.rows.length === 1, "dup removed");
    });

    test("undo redo", function () {
      var p = CSV.parse("a\n1\n", ",");
      var table = M.createTable(p, {});
      var h = new M.History();
      h.push(M.snapshot(table));
      M.setCell(table, 0, 0, "9");
      assert(table.rows[0][0] === "9", "edited");
      h.undoOnce(table);
      assert(table.rows[0][0] === "1", "undone");
      h.redoOnce(table);
      assert(table.rows[0][0] === "9", "redone");
    });

    test("json keeps strings", function () {
      var p = CSV.parse("sku,price\n00041,4.80\n", ",");
      var table = M.createTable(p, {});
      var objs = CSV.toObjects(table);
      assert(objs[0].sku === "00041", "sku string");
      assert(objs[0].price === "4.80", "price string");
    });

    test("sample loads leading zeros", function () {
      var app = root.QuenvaleApp;
      assert(app && app.state.table, "app ready");
      assert(app.state.table.rows[0][0] === "00041", "sample sku");
      var skuCells = document.querySelectorAll(".cell.col-0");
      assert(skuCells.length > 0, "grid rendered");
      var found = false;
      for (var i = 0; i < skuCells.length; i++) {
        if (skuCells[i].textContent.indexOf("00041") !== -1) found = true;
      }
      assert(found, "sku visible in grid");
    });

    test("virtual window not full dom", function () {
      var rows = ["id,val"];
      for (var i = 0; i < 2000; i++) rows.push(i + ",v" + i);
      root.QuenvaleApp.loadText(rows.join("\n"), "big.csv", ",");
      var rendered = document.querySelectorAll(".data-row").length;
      assert(rendered > 0 && rendered < 200, "virtualized, rendered " + rendered);
      root.QuenvaleApp.loadSample();
    });

    var box = document.getElementById("selftest");
    box.hidden = false;
    box.textContent = log.join("\n") + "\n" + (failed ? failed + " failed" : "all passed");
    document.title = failed ? "Quenvale selftest FAIL" : "Quenvale selftest PASS";
    root.QuenvaleSelfTest.result = { failed: failed, log: log };
  }

  root.QuenvaleSelfTest = { run: run };
})(typeof window !== "undefined" ? window : globalThis);
