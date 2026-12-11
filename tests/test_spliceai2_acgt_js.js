'use strict';

/**
 * Standalone Node.js unit test suite for SpliceAI2-visual A/C/G/T nucleotide track
 * in MobiDetailsApp/static/javascript/md_variant.js (zero npm dependencies).
 */
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var JS_PATH = path.resolve(__dirname, '..', 'MobiDetailsApp', 'static', 'javascript', 'md_variant.js');
var jsSource = fs.readFileSync(JS_PATH, 'utf8');

// Extract only the SpliceAI2-visual section to avoid browser/jQuery-UI top-of-file side effects,
// while also verifying strict ES5 syntax across the entire SpliceAI2 section.
var sai2Marker = '/* ==========================================================================\n   SpliceAI2-visual Sashimi SVG Renderer';
var sai2Idx = jsSource.indexOf(sai2Marker);
assert.ok(sai2Idx !== -1, 'Could not locate SpliceAI2-visual section in md_variant.js');
var sai2Code = jsSource.slice(sai2Idx);

// Guard strict ES5 inside the SpliceAI2 section (no let/const/arrow/template literals)
assert.strictEqual(/\b(let|const)\s+[A-Za-z_$]/.test(sai2Code), false, 'ES6 let/const forbidden in SpliceAI2 JS');
assert.strictEqual(/=>/.test(sai2Code), false, 'ES6 arrow functions forbidden in SpliceAI2 JS');
assert.strictEqual(/`/.test(sai2Code), false, 'ES6 template literals forbidden in SpliceAI2 JS');

function createHarness(options) {
  options = options || {};
  var elements = {};
  function makeEl(id, extra) {
    var el = {
      id: id,
      value: extra && extra.value !== undefined ? extra.value : '',
      innerHTML: '',
      textContent: '',
      style: {},
      dataset: {},
      children: [],
      firstChild: null,
      attributes: {},
      classList: {
        add: function() {},
        remove: function() {}
      },
      appendChild: function(child) {
        this.children.push(child);
        if (!this.firstChild) {
          this.firstChild = child;
        }
        return child;
      },
      removeChild: function(child) {
        var idx = this.children.indexOf(child);
        if (idx !== -1) {
          this.children.splice(idx, 1);
        }
        this.firstChild = this.children[0] || null;
      },
      insertBefore: function(child, ref) {
        var idx = ref ? this.children.indexOf(ref) : -1;
        if (idx === -1) {
          this.children.unshift(child);
        }
        else {
          this.children.splice(idx, 0, child);
        }
        this.firstChild = this.children[0] || null;
      },
      setAttribute: function(k, v) {
        this.attributes[k] = String(v);
      },
      getAttribute: function(k) {
        return this.attributes[k];
      },
      removeAttribute: function(k) {
        delete this.attributes[k];
      },
      addEventListener: function() {},
      cloneNode: function() {
        var copy = makeEl(this.id + '_clone');
        copy.innerHTML = this.innerHTML;
        return copy;
      },
      click: function() {}
    };
    return el;
  }

  elements.sai2_svg = makeEl('sai2_svg');
  elements.sai2_scale_select = makeEl('sai2_scale_select', { value: options.scale || 'compressed' });
  elements.sai2_outcome_select = makeEl('sai2_outcome_select');
  elements.sai2_window_info = makeEl('sai2_window_info');
  elements.sai2_readout_left = makeEl('sai2_readout_left');
  elements.sai2_hover_tip = makeEl('sai2_hover_tip');

  var ajaxCalls = [];
  var ajaxSetupCalled = false;
  var timers = [];
  var nextTimerId = 1;
  var rafQueue = [];

  function mockAjax(opts) {
    var doneCbs = [];
    var failCbs = [];
    var alwaysCbs = [];
    var deferred = {
      opts: opts,
      done: function(cb) { doneCbs.push(cb); return deferred; },
      fail: function(cb) { failCbs.push(cb); return deferred; },
      always: function(cb) { alwaysCbs.push(cb); return deferred; },
      resolve: function(resp) {
        for (var i = 0; i < doneCbs.length; i++) { doneCbs[i](resp); }
        for (var j = 0; j < alwaysCbs.length; j++) { alwaysCbs[j](); }
      },
      reject: function(xhr) {
        for (var i = 0; i < failCbs.length; i++) { failCbs[i](xhr); }
        for (var j = 0; j < alwaysCbs.length; j++) { alwaysCbs[j](); }
      }
    };
    ajaxCalls.push(deferred);
    return deferred;
  }

  var jQueryMock = function() { return { toggle: function() {}, is: function() { return false; } }; };
  jQueryMock.ajax = mockAjax;
  jQueryMock.ajaxSetup = function() { ajaxSetupCalled = true; };

  var lastExportedSvg = null;
  var ctx = {
    Math: Math,
    Date: Date,
    String: String,
    Number: Number,
    Boolean: Boolean,
    Array: Array,
    Object: Object,
    RegExp: RegExp,
    isNaN: isNaN,
    console: console,
    sai2_seq_url: options.seqUrl !== undefined ? options.seqUrl : '/spliceai2_seq',
    sai2_csrf_token: options.csrfToken !== undefined ? options.csrfToken : 'csrf_tok_123',
    $: jQueryMock,
    setTimeout: function(fn, ms) {
      var id = nextTimerId++;
      timers.push({ id: id, fn: fn, ms: ms, cleared: false });
      return id;
    },
    clearTimeout: function(id) {
      for (var i = 0; i < timers.length; i++) {
        if (timers[i].id === id) {
          timers[i].cleared = true;
        }
      }
    },
    window: {
      addEventListener: function() {},
      requestAnimationFrame: function(cb) {
        rafQueue.push(cb);
        return rafQueue.length;
      }
    },
    document: {
      body: makeEl('body'),
      getElementById: function(id) { return elements[id] || null; },
      querySelectorAll: function() { return []; },
      createElement: function(tag) { return makeEl(tag); },
      createElementNS: function(ns, tag) { return makeEl(tag); },
      addEventListener: function() {}
    },
    XMLSerializer: function() {
      this.serializeToString = function(node) {
        lastExportedSvg = node;
        return '<svg></svg>';
      };
    },
    Blob: function(parts) { this.parts = parts; },
    URL: {
      createObjectURL: function() { return 'blob:fake'; },
      revokeObjectURL: function() {}
    }
  };

  vm.createContext(ctx);
  vm.runInContext(sai2Code, ctx, { filename: 'md_variant.js' });

  return {
    ctx: ctx,
    elements: elements,
    ajaxCalls: ajaxCalls,
    wasAjaxSetupCalled: function() { return ajaxSetupCalled; },
    getLastExportedSvg: function() { return lastExportedSvg; },
    flushTimers: function() {
      var pending = timers.splice(0, timers.length);
      for (var i = 0; i < pending.length; i++) {
        if (!pending[i].cleared) {
          pending[i].fn();
        }
      }
    },
    flushRaf: function() {
      var q = rafQueue.splice(0, rafQueue.length);
      for (var i = 0; i < q.length; i++) {
        q[i]();
      }
    }
  };
}

function extractRenderedBases(svgStr) {
  var re = /<text class="sai2-seq-base" x="([0-9.-]+)" y="366\.5"[^>]*fill="(#[0-9a-fA-F]+)"[^>]*>([ACGTN])<\/text>/g;
  var out = [];
  var m;
  while ((m = re.exec(svgStr)) !== null) {
    out.push({ x: parseFloat(m[1]), fill: m[2], base: m[3] });
  }
  out.sort(function(a, b) { return a.x - b.x; });
  return out;
}

function makeChunkSeq(start, end, overrides) {
  var arr = [];
  for (var g = start; g <= end; g++) {
    arr.push((overrides && overrides[g]) ? overrides[g] : 'A');
  }
  return arr.join('');
}

var passed = 0;
function runTest(name, fn) {
  fn();
  passed++;
  console.log('  PASS:', name);
}

console.log('Running SpliceAI2 A/C/G/T Node.js unit tests...');

// 1. IGV colors, complement, and revcomp helpers
runTest('IGV colors, complement, and revcomp helpers', function() {
  var h = createHarness();
  var c = h.ctx;
  assert.strictEqual(c.sai2_base_color('A'), '#009600');
  assert.strictEqual(c.sai2_base_color('c'), '#0000cc');
  assert.strictEqual(c.sai2_base_color('G'), '#d17105');
  assert.strictEqual(c.sai2_base_color('t'), '#cc0000');
  assert.strictEqual(c.sai2_base_color('N'), '#777777');
  assert.strictEqual(c.sai2_base_color('?'), '#777777');

  assert.strictEqual(c.sai2_complement_base('A'), 'T');
  assert.strictEqual(c.sai2_complement_base('T'), 'A');
  assert.strictEqual(c.sai2_complement_base('C'), 'G');
  assert.strictEqual(c.sai2_complement_base('G'), 'C');
  assert.strictEqual(c.sai2_complement_base('X'), 'N');
  assert.strictEqual(c.sai2_revcomp_seq('CT'), 'AG');
  assert.strictEqual(c.sai2_revcomp_seq('TG'), 'CA');
  assert.strictEqual(c.sai2_revcomp_seq('GT'), 'AC');
});

// 2. Plus-strand Compressed View: canonical donor GT & acceptor AG, label GRCh38 (+)
runTest('Plus-strand Compressed View renders GT donor, AG acceptor, GRCh38 (+)', function() {
  var h = createHarness({ scale: 'compressed' });
  var data = {
    chrom: 'chr7', pos: 201, ref: 'G', alt: 'A', strand: '+', cName: 'c.100+1G>A',
    autoRegion: [180, 320], fullRegion: [100, 400],
    exons: [
      { num: 1, start: 100, end: 200, cds: true },
      { num: 2, start: 300, end: 400, cds: true }
    ],
    outcomes: [], altJxns: [], refJxns: [], sites1D: []
  };
  h.ctx.init_spliceai2_visual(data);
  var seq1 = makeChunkSeq(1, 500, { 201: 'G', 202: 'T', 298: 'A', 299: 'G' });
  h.ctx.sai2_state.seq_cache[0] = { start: 1, end: 500, seq: seq1 };

  // Zoom around donor (195..215, 20 bp -> > 40 px/bp)
  h.ctx.sai2_state.view_min = 195;
  h.ctx.sai2_state.view_max = 215;
  h.ctx.render_spliceai2_sashimi();
  var svgDon = h.elements.sai2_svg.innerHTML;
  assert.ok(svgDon.indexOf('>GRCh38 (+)</text>') !== -1, 'Expected GRCh38 (+) label');
  assert.ok(svgDon.indexOf('height="368"') !== -1, 'Expected clipPath height 368');
  assert.ok(svgDon.indexOf('y2="320"') !== -1, 'Expected variant dashed cursor y2=320');
  var donBases = extractRenderedBases(svgDon);
  // Find positions 201 and 202 via index (195..215 -> index 6 and 7)
  assert.strictEqual(donBases[6].base, 'G');
  assert.strictEqual(donBases[6].fill, '#d17105');
  assert.strictEqual(donBases[7].base, 'T');
  assert.strictEqual(donBases[7].fill, '#cc0000');
  assert.ok(donBases[6].x < donBases[7].x);
  assert.ok(svgDon.indexOf('>\u25b2A</text>') !== -1, 'Expected SNV ALT ▲A');

  // Zoom around acceptor (290..310)
  h.ctx.sai2_state.view_min = 290;
  h.ctx.sai2_state.view_max = 310;
  h.ctx.render_spliceai2_sashimi();
  var accBases = extractRenderedBases(h.elements.sai2_svg.innerHTML);
  assert.strictEqual(accBases[8].base, 'A');
  assert.strictEqual(accBases[8].fill, '#009600');
  assert.strictEqual(accBases[9].base, 'G');
  assert.strictEqual(accBases[9].fill, '#d17105');
});

// 3. Minus-strand Compressed View (flipped): GRCh38 (+) AC/CT -> reads GT/AG with label 5'→3' (−)
runTest('Minus-strand Compressed View (flipped) renders GT donor & AG acceptor', function() {
  var h = createHarness({ scale: 'compressed' });
  var data = {
    chrom: 'chr1', pos: 299, ref: 'C', alt: 'T', strand: '-', cName: 'c.100+1G>A',
    autoRegion: [180, 320], fullRegion: [100, 400],
    exons: [
      { num: 2, start: 100, end: 200, cds: true },
      { num: 1, start: 300, end: 400, cds: true }
    ],
    outcomes: [], altJxns: [], refJxns: [], sites1D: []
  };
  h.ctx.init_spliceai2_visual(data);
  // GRCh38 (+) has 298='A', 299='C' (minus donor) and 201='C', 202='T' (minus acceptor)
  var seq1 = makeChunkSeq(1, 500, { 201: 'C', 202: 'T', 298: 'A', 299: 'C' });
  h.ctx.sai2_state.seq_cache[0] = { start: 1, end: 500, seq: seq1 };

  // Donor window: 290..310 -> flipped screen order puts 310 on left, 290 on right
  h.ctx.sai2_state.view_min = 290;
  h.ctx.sai2_state.view_max = 310;
  h.ctx.render_spliceai2_sashimi();
  var svgDon = h.elements.sai2_svg.innerHTML;
  assert.ok(svgDon.indexOf("5&#39;\u21923&#39; (\u2212)") !== -1, "Expected 5'→3' (−) label");
  var donBases = extractRenderedBases(svgDon);
  // Index from left: 310 is index 0, so 299 is index 11 and 298 is index 12
  assert.strictEqual(donBases[11].base, 'G', 'g=299 C complemented -> G on left');
  assert.strictEqual(donBases[12].base, 'T', 'g=298 A complemented -> T on right');
  assert.ok(donBases[11].x < donBases[12].x);
  // SNV C>T on - flipped -> ALT is comp(T) = A
  assert.ok(svgDon.indexOf('>\u25b2A</text>') !== -1, 'Expected complemented SNV ALT ▲A');

  // Acceptor window: 195..215 -> flipped screen puts 202 (index 13) left of 201 (index 14)
  h.ctx.sai2_state.view_min = 195;
  h.ctx.sai2_state.view_max = 215;
  h.ctx.render_spliceai2_sashimi();
  var accBases = extractRenderedBases(h.elements.sai2_svg.innerHTML);
  assert.strictEqual(accBases[13].base, 'A', 'g=202 T complemented -> A on left');
  assert.strictEqual(accBases[14].base, 'G', 'g=201 C complemented -> G on right');
  assert.ok(accBases[13].x < accBases[14].x);
});

// 4. Minus-strand True Genomic Scale (unflipped): renders GRCh38 (+) AC & CT
runTest('Minus-strand True Genomic Scale renders uncomplemented GRCh38 (+) AC & CT', function() {
  var h = createHarness({ scale: 'genomic' });
  var data = {
    chrom: 'chr1', pos: 299, ref: 'C', alt: 'T', strand: '-', cName: 'c.100+1G>A',
    autoRegion: [180, 320], fullRegion: [100, 400],
    exons: [
      { num: 2, start: 100, end: 200, cds: true },
      { num: 1, start: 300, end: 400, cds: true }
    ],
    outcomes: [], altJxns: [], refJxns: [], sites1D: []
  };
  h.ctx.init_spliceai2_visual(data);
  var seq1 = makeChunkSeq(1, 500, { 201: 'C', 202: 'T', 298: 'A', 299: 'C' });
  h.ctx.sai2_state.seq_cache[0] = { start: 1, end: 500, seq: seq1 };

  h.ctx.sai2_state.view_min = 290;
  h.ctx.sai2_state.view_max = 310;
  h.ctx.render_spliceai2_sashimi();
  var svgDon = h.elements.sai2_svg.innerHTML;
  assert.ok(svgDon.indexOf('>GRCh38 (+)</text>') !== -1);
  var donBases = extractRenderedBases(svgDon);
  // Left-to-right: 290 is index 0 -> 298 is index 8 ('A'), 299 is index 9 ('C')
  assert.strictEqual(donBases[8].base, 'A');
  assert.strictEqual(donBases[9].base, 'C');

  h.ctx.sai2_state.view_min = 195;
  h.ctx.sai2_state.view_max = 215;
  h.ctx.render_spliceai2_sashimi();
  var accBases = extractRenderedBases(h.elements.sai2_svg.innerHTML);
  // 201 is index 6 ('C'), 202 is index 7 ('T')
  assert.strictEqual(accBases[6].base, 'C');
  assert.strictEqual(accBases[7].base, 'T');
});

// 5. Per-segment >= 7.5 px/bp gating across uncomp / intron_comp boundary & zoomed-out hint
runTest('Per-segment >= 7.5 px/bp gating renders only uncomp bases and muted compressed band', function() {
  var h = createHarness({ scale: 'compressed' });
  var data = {
    chrom: 'chr7', pos: 201, ref: 'G', alt: 'A', strand: '+', cName: 'c.100+1G>A',
    autoRegion: [100, 12200], fullRegion: [50, 12500],
    exons: [
      { num: 1, start: 100, end: 200, cds: true },
      { num: 2, start: 12000, end: 12150, cds: true }
    ],
    outcomes: [], altJxns: [], refJxns: [], sites1D: []
  };
  h.ctx.init_spliceai2_visual(data);
  // Zoomed out -> quiet hint, 0 bases, 0 AJAX requests
  h.flushTimers();
  assert.strictEqual(h.ajaxCalls.length, 0);
  assert.ok(h.elements.sai2_svg.innerHTML.indexOf('Zoom in (\u00b145 bp) to view GRCh38 nucleotide sequence') !== -1);

  // Cache chunk 0 for exon 1 edge
  h.ctx.sai2_state.seq_cache[0] = { start: 1, end: 500, seq: makeChunkSeq(1, 500, { 201: 'G' }) };
  // Window spanning exon 1 edge (uncomp ends at 256) into the 11 kb compressed intron
  // u_span ~ 100 -> px_per_u ~ 8.92 >= 7.5 on uncomp, while intron_comp slope << 0.1 -> < 1 px/bp
  var cm = h.ctx.sai2_state.coord_map;
  var u_lo = cm.g_to_u(185);
  var u_hi = u_lo + 100;
  var g_hi = cm.u_to_g(u_hi);
  var layout = h.ctx.sai2_compute_seq_segments(h.ctx.sai2_state, 185, g_hi, true);
  assert.strictEqual(layout.eligible.length, 1);
  assert.ok(layout.eligible[0].e <= 256, 'Eligible segment stops at uncomp boundary');
  assert.strictEqual(layout.compressed.length, 1, 'Compressed intron classified separately');

  // Needed chunks must NOT include deep intron chunks (> chunk 0)
  h.ctx.sai2_state.view_min = 185;
  h.ctx.sai2_state.view_max = g_hi;
  h.ctx.render_spliceai2_sashimi();
  h.flushTimers();
  assert.strictEqual(h.ajaxCalls.length, 0, 'Compressed intron chunks must not be fetched');
  var svgMixed = h.elements.sai2_svg.innerHTML;
  assert.ok(svgMixed.indexOf('fill="#f1f5f9"') !== -1, 'Expected quiet compressed-gap band');
  var rendered = extractRenderedBases(svgMixed);
  assert.strictEqual(rendered.length, layout.eligible[0].e - layout.eligible[0].s + 1);
});

// 6. ±45 bp zoom on deep-intronic variant & multi-base deletion stays 100% 1:1 uncomp
runTest('zoom_spliceai2_base keeps ±45 bp 100% uncomp for deep intronic SNV & 30 bp deletion', function() {
  var h = createHarness({ scale: 'compressed' });
  // Deep intronic SNV 4 kb away from exons
  var deepData = {
    chrom: 'chr7', pos: 5000, ref: 'G', alt: 'A', strand: '+', cName: 'c.100+4000G>A',
    autoRegion: [100, 10000], fullRegion: [100, 10000],
    exons: [
      { num: 1, start: 100, end: 250, cds: true },
      { num: 2, start: 9800, end: 9950, cds: true }
    ],
    outcomes: [], altJxns: [], refJxns: [], sites1D: []
  };
  h.ctx.init_spliceai2_visual(deepData);
  h.ctx.zoom_spliceai2_base();
  assert.strictEqual(h.ctx.sai2_state.view_min, 4955);
  assert.strictEqual(h.ctx.sai2_state.view_max, 5045);
  var lay1 = h.ctx.sai2_compute_seq_segments(h.ctx.sai2_state, 4955, 5045, true);
  assert.strictEqual(lay1.eligible.length, 1);
  assert.strictEqual(lay1.compressed.length, 0);
  assert.ok(lay1.eligible[0].pxPerBp > 9.9 && lay1.eligible[0].pxPerBp < 9.92);
  assert.ok(h.elements.sai2_window_info.textContent.indexOf('90 bp') !== -1, 'Window info shows bp under 1000 bp');

  // 30 bp deletion deep in intron
  var delRef = 'A' + 'CGTACGTACGTACGTACGTACGTACGTAC'; // len 30 -> var_end = 5029
  var delData = {
    chrom: 'chr7', pos: 5000, ref: delRef, alt: 'A', strand: '+', cName: 'c.100+4001_100+4029del',
    autoRegion: [100, 10000], fullRegion: [100, 10000],
    exons: deepData.exons, outcomes: [], altJxns: [], refJxns: [], sites1D: []
  };
  h.ctx.init_spliceai2_visual(delData);
  h.ctx.zoom_spliceai2_base();
  var lay2 = h.ctx.sai2_compute_seq_segments(
    h.ctx.sai2_state, h.ctx.sai2_state.view_min, h.ctx.sai2_state.view_max, true
  );
  assert.strictEqual(lay2.eligible.length, 1);
  assert.strictEqual(lay2.compressed.length, 0);
  assert.ok(lay2.eligible[0].pxPerBp > 9.9, '30 bp deletion ±45 bp remains 100% 1:1 uncomp');
});

// 7. REF sanity check across 500 bp chunk boundary, mismatch blocking ALL bases, and empty ref guard
runTest('REF verification across 500 bp boundary, mismatch total block, and invalid_ref guard', function() {
  var h = createHarness({ scale: 'genomic' });
  // Variant at pos=499 with ref='ACGT' spans chunk 0 (499,500) and chunk 1 (501,502)
  var data = {
    chrom: 'chr2', pos: 499, ref: 'ACGT', alt: 'A', strand: '+', cName: 'c.500_502del',
    autoRegion: [470, 530], fullRegion: [400, 600],
    exons: [{ num: 1, start: 400, end: 600, cds: true }],
    outcomes: [], altJxns: [], refJxns: [], sites1D: []
  };
  h.ctx.init_spliceai2_visual(data);
  assert.deepStrictEqual(Array.from(h.ctx.sai2_required_ref_chunks(499, 'ACGT')), [0, 1]);

  // Only chunk 0 cached -> pending, NO bases drawn
  h.ctx.sai2_state.seq_cache[0] = { start: 1, end: 500, seq: makeChunkSeq(1, 500, { 499: 'A', 500: 'C' }) };
  assert.strictEqual(h.ctx.sai2_verify_ref_against_cache(499, 'ACGT', h.ctx.sai2_state.seq_cache), 'pending');
  h.ctx.render_spliceai2_sashimi();
  assert.strictEqual(extractRenderedBases(h.elements.sai2_svg.innerHTML).length, 0);
  assert.ok(h.elements.sai2_svg.innerHTML.indexOf('Loading GRCh38 sequence') !== -1);

  // Add chunk 1 with matching G, T -> ok!
  h.ctx.sai2_state.seq_cache[1] = { start: 501, end: 1000, seq: makeChunkSeq(501, 1000, { 501: 'G', 502: 'T' }) };
  assert.strictEqual(h.ctx.sai2_verify_ref_against_cache(499, 'ACGT', h.ctx.sai2_state.seq_cache), 'ok');
  h.ctx.render_spliceai2_sashimi();
  assert.strictEqual(h.ctx.sai2_state.seq_ref_verified, true);
  assert.ok(extractRenderedBases(h.elements.sai2_svg.innerHTML).length > 40);

  // Mismatch on chunk 1 blocks ALL bases
  var hBad = createHarness({ scale: 'genomic' });
  hBad.ctx.init_spliceai2_visual(data);
  hBad.ctx.sai2_state.seq_cache[0] = { start: 1, end: 500, seq: makeChunkSeq(1, 500, { 499: 'A', 500: 'C' }) };
  hBad.ctx.sai2_state.seq_cache[1] = { start: 501, end: 1000, seq: makeChunkSeq(501, 1000, { 501: 'G', 502: 'A' }) }; // T vs A!
  hBad.ctx.render_spliceai2_sashimi();
  assert.strictEqual(hBad.ctx.sai2_state.seq_ref_verified, false);
  assert.strictEqual(extractRenderedBases(hBad.elements.sai2_svg.innerHTML).length, 0);
  assert.ok(hBad.elements.sai2_svg.innerHTML.indexOf('Reference sequence mismatch at variant position') !== -1);

  // Empty/missing ref -> invalid_ref, hard refuse
  var hNoRef = createHarness({ scale: 'genomic' });
  var noRefData = Object.assign({}, data, { ref: '' });
  hNoRef.ctx.init_spliceai2_visual(noRefData);
  hNoRef.ctx.render_spliceai2_sashimi();
  assert.strictEqual(hNoRef.ctx.sai2_state.seq_ref_verified, false);
  assert.strictEqual(extractRenderedBases(hNoRef.elements.sai2_svg.innerHTML).length, 0);
  assert.ok(hNoRef.elements.sai2_svg.innerHTML.indexOf('Reference allele unavailable') !== -1);
});

// 8. Asymmetric flipped deletion (ACT>A -> del AG), insertion (A>ATG -> +CA at pos+0.5), complex indel (ACT>GT -> ALT: AC)
runTest('Oriented ALT formatting & rendering for flipped deletion, insertion, and complex indel', function() {
  var h = createHarness({ scale: 'compressed' });

  // Pure helper checks
  var delFlip = h.ctx.sai2_format_variant_alt('ACT', 'A', true);
  assert.strictEqual(delFlip.kind, 'del');
  assert.strictEqual(delFlip.label, 'del AG');
  var delFwd = h.ctx.sai2_format_variant_alt('ACT', 'A', false);
  assert.strictEqual(delFwd.label, 'del CT');

  var insFlip = h.ctx.sai2_format_variant_alt('A', 'ATG', true);
  assert.strictEqual(insFlip.kind, 'ins');
  assert.strictEqual(insFlip.label, '+CA');
  var insFwd = h.ctx.sai2_format_variant_alt('A', 'ATG', false);
  assert.strictEqual(insFwd.label, '+TG');

  var cplxFlip = h.ctx.sai2_format_variant_alt('ACT', 'GT', true);
  assert.strictEqual(cplxFlip.kind, 'complex');
  assert.strictEqual(cplxFlip.label, 'ALT: AC');
  var cplxFwd = h.ctx.sai2_format_variant_alt('ACT', 'GT', false);
  assert.strictEqual(cplxFwd.label, 'ALT: GT');

  // Render flipped simple deletion ACT>A on - strand
  var delData = {
    chrom: 'chr1', pos: 200, ref: 'ACT', alt: 'A', strand: '-', cName: 'c.10_11del',
    autoRegion: [180, 220], fullRegion: [100, 300],
    exons: [{ num: 1, start: 100, end: 300, cds: true }],
    outcomes: [], altJxns: [], refJxns: [], sites1D: []
  };
  h.ctx.init_spliceai2_visual(delData);
  h.ctx.sai2_state.seq_cache[0] = { start: 1, end: 500, seq: makeChunkSeq(1, 500, { 200: 'A', 201: 'C', 202: 'T' }) };
  h.ctx.render_spliceai2_sashimi();
  var svgDel = h.elements.sai2_svg.innerHTML;
  assert.ok(svgDel.indexOf('>del AG</text>') !== -1, 'Flipped deletion renders del AG');
  assert.ok(svgDel.indexOf('y1="363"') !== -1 && svgDel.indexOf('y2="363"') !== -1, 'Deletion renders strikethrough at y=363');

  // Render flipped simple insertion A>ATG on - strand and verify caret at x_of(pos+0.5) < x_of(pos)
  var insData = Object.assign({}, delData, { ref: 'A', alt: 'ATG', cName: 'c.10_11insCA' });
  h.ctx.init_spliceai2_visual(insData);
  h.ctx.sai2_state.seq_cache[0] = { start: 1, end: 500, seq: makeChunkSeq(1, 500, { 200: 'A' }) };
  h.ctx.render_spliceai2_sashimi();
  var svgIns = h.elements.sai2_svg.innerHTML;
  var xOf = h.ctx.build_spliceai2_scale(h.ctx.sai2_state, 180, 220, 64, 956, true);
  var expectedInsX = xOf(200.5).toFixed(1);
  assert.ok(xOf(200.5) < xOf(200), 'On flipped - strand, pos+0.5 is left of pos');
  assert.ok(svgIns.indexOf('x1="' + expectedInsX + '" y1="354.5"') !== -1, 'Insertion caret placed at x_of(pos+0.5)');
  assert.ok(svgIns.indexOf('>+CA</text>') !== -1, 'Flipped insertion renders +CA');

  // Render flipped complex indel ACT>GT on - strand
  var cplxData = Object.assign({}, delData, { ref: 'ACT', alt: 'GT', cName: 'c.10_12delinsAC' });
  h.ctx.init_spliceai2_visual(cplxData);
  h.ctx.sai2_state.seq_cache[0] = { start: 1, end: 500, seq: makeChunkSeq(1, 500, { 200: 'A', 201: 'C', 202: 'T' }) };
  h.ctx.render_spliceai2_sashimi();
  assert.ok(h.elements.sai2_svg.innerHTML.indexOf('>ALT: AC</text>') !== -1, 'Flipped complex indel renders ALT: AC');
});

// 9. Async chunk cache dedup, out-of-order responses, X-CSRFToken header, epoch guard, transient failure, and 503 latch
runTest('Chunk cache dedup, out-of-order responses, CSRF header, transient fail, and 503 latch', function() {
  var h = createHarness({ scale: 'genomic', csrfToken: 'secret_csrf_42' });
  var data = {
    chrom: 'chrMT', pos: 499, ref: 'ACGT', alt: 'A', strand: '+', cName: 'c.499_502del',
    autoRegion: [470, 530], fullRegion: [400, 600],
    exons: [{ num: 1, start: 400, end: 600, cds: true }],
    outcomes: [], altJxns: [], refJxns: [], sites1D: []
  };
  h.ctx.init_spliceai2_visual(data);
  assert.strictEqual(h.ctx.sai2_state.seq_chrom, 'M', 'chrMT normalized to M');

  // Initial render schedules debounced fetch for chunks 0 and 1
  h.flushTimers();
  assert.strictEqual(h.ajaxCalls.length, 2);
  assert.strictEqual(h.wasAjaxSetupCalled(), false, 'Must never mutate $.ajaxSetup');
  assert.strictEqual(h.ajaxCalls[0].opts.headers['X-CSRFToken'], 'secret_csrf_42');
  assert.strictEqual(h.ajaxCalls[0].opts.data.chrom, 'M');
  assert.strictEqual(h.ajaxCalls[0].opts.data.start, 1);
  assert.strictEqual(h.ajaxCalls[0].opts.data.end, 500);
  assert.strictEqual(h.ajaxCalls[1].opts.data.start, 501);
  assert.strictEqual(h.ajaxCalls[1].opts.data.end, 1000);

  // Re-rendering while inflight must NOT duplicate POSTs
  h.ctx.render_spliceai2_sashimi();
  h.flushTimers();
  assert.strictEqual(h.ajaxCalls.length, 2, 'seq_inflight prevents duplicate concurrent requests');

  // Deliver chunk 1 BEFORE chunk 0 (out-of-order)
  h.ajaxCalls[1].resolve({
    chrom: 'M', start: 501, end: 1000,
    seq: makeChunkSeq(501, 1000, { 501: 'G', 502: 'T' })
  });
  h.flushRaf();
  assert.strictEqual(h.ctx.sai2_state.seq_ref_verified, null, 'Still waiting for chunk 0');

  // Now deliver chunk 0
  h.ajaxCalls[0].resolve({
    chrom: 'M', start: 1, end: 500,
    seq: makeChunkSeq(1, 500, { 499: 'A', 500: 'C' })
  });
  h.flushRaf();
  assert.strictEqual(h.ctx.sai2_state.seq_ref_verified, true);
  assert.ok(extractRenderedBases(h.elements.sai2_svg.innerHTML).length >= 60);

  // Cache hit -> 0 additional requests on re-render
  h.ctx.render_spliceai2_sashimi();
  h.flushTimers();
  assert.strictEqual(h.ajaxCalls.length, 2, 'Cache hit issues 0 new POSTs');

  // Transient 500 failure on REF chunk shows clean temporary unavailability notice
  var hFail = createHarness({ scale: 'genomic' });
  hFail.ctx.init_spliceai2_visual(data);
  hFail.flushTimers();
  hFail.ajaxCalls[0].reject({ status: 500 });
  hFail.ajaxCalls[1].reject({ status: 500 });
  hFail.flushRaf();
  assert.ok(
    hFail.elements.sai2_svg.innerHTML.indexOf('GRCh38 sequence temporarily unavailable') !== -1,
    'Transient failure shows temporary unavailability message'
  );

  // HTTP 503 latches seq_unavailable = true and prevents further fetches
  var h503 = createHarness({ scale: 'genomic' });
  h503.ctx.init_spliceai2_visual(data);
  h503.flushTimers();
  assert.strictEqual(h503.ajaxCalls.length, 2);
  h503.ajaxCalls[0].reject({ status: 503 });
  h503.flushRaf();
  assert.strictEqual(h503.ctx.sai2_state.seq_unavailable, true);
  assert.ok(h503.elements.sai2_svg.innerHTML.indexOf('GRCh38 reference sequence unavailable') !== -1);
  h503.ctx.render_spliceai2_sashimi();
  h503.flushTimers();
  assert.strictEqual(h503.ajaxCalls.length, 2, '503 latch stops any future requests');

  // Stale response after seq_epoch change is ignored
  var hEpoch = createHarness({ scale: 'genomic' });
  hEpoch.ctx.init_spliceai2_visual(data);
  hEpoch.flushTimers();
  var staleCall = hEpoch.ajaxCalls[0];
  hEpoch.ctx.sai2_state.seq_epoch += 1;
  staleCall.resolve({ chrom: 'M', start: 1, end: 500, seq: makeChunkSeq(1, 500) });
  assert.strictEqual(hEpoch.ctx.sai2_state.seq_cache[0], undefined, 'Stale epoch response ignored');
});

// 10. SVG Export height 400 and watermark y=393
runTest('download_spliceai2_svg exports 980x400 with watermark at y=393', function() {
  var h = createHarness({ scale: 'compressed' });
  var data = {
    chrom: 'chr7', pos: 201, ref: 'G', alt: 'A', strand: '+', cName: 'c.100+1G>A',
    autoRegion: [150, 250], fullRegion: [100, 300],
    exons: [{ num: 1, start: 100, end: 200, cds: true }],
    outcomes: [], altJxns: [], refJxns: [], sites1D: []
  };
  h.ctx.init_spliceai2_visual(data);
  h.ctx.download_spliceai2_svg();
  var exported = h.getLastExportedSvg();
  assert.ok(exported, 'Expected exported SVG clone');
  assert.strictEqual(exported.getAttribute('viewBox'), '0 0 980 400');
  assert.strictEqual(exported.getAttribute('height'), '400');
  assert.strictEqual(exported.children[0].getAttribute('height'), '400');
  var wm = exported.children[exported.children.length - 1];
  assert.strictEqual(wm.getAttribute('y'), '393');
  assert.strictEqual(wm.textContent, 'MobiDetails - SpliceAI2 Visual');
});

console.log('All ' + passed + ' SpliceAI2 A/C/G/T Node.js tests passed!');
