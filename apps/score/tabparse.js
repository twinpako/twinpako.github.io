/* ==========================================================================
   탭 악보 풀기 — Guitar Pro 3/4/5(.gp3·.gp4·.gp5), GPX(.gpx), GP7/8(.gp),
   TuxGuitar(.tg), 텍스트 탭(.tab·.txt) 을 한 가지 곡 모양으로 바꿉니다.

   곡 모양
   { title, artist, album, subtitle, tempo, source,
     tracks: [ { name, instrument, drum, strings:[midi…], frets, capo,
                 measures: [ { ts:[4,4], tempo, rep:[open,close],
                               beats:[ { d:1.0, rest:false, text:'',
                                         notes:[ { s:0, f:3, e:'h' } ] } ] } ] } ] }
   d = 한 박의 길이(4분음표 = 1), s = 줄 번호(0 = 가장 높은 줄),
   f = 프렛, e = 기호(h 해머, p 풀, s 슬라이드, v 비브라토, b 벤드,
                    x 데드, ~ 타이, m 팜뮤트, a 악센트, g 고스트)
   ========================================================================== */
(function (global) {
  'use strict';

  /* ---------------------------------------------------------------- 글자 풀기 */

  var decoders = [];
  function makeDecoders() {
    var tries = ['utf-8', 'windows-1252', 'euc-kr', 'iso-8859-1'];
    var out = [];
    for (var i = 0; i < tries.length; i++) {
      try { out.push(new TextDecoder(tries[i], { fatal: tries[i] !== 'iso-8859-1' })); } catch (e) {}
    }
    return out;
  }
  decoders = makeDecoders();

  function decodeBytes(bytes) {
    for (var i = 0; i < decoders.length; i++) {
      try { return decoders[i].decode(bytes); } catch (e) {}
    }
    return '';
  }
  function decodeSub(u8, start, end) {
    var s = Math.max(0, start | 0), e = Math.min(u8.length, end | 0);
    return decodeBytes(u8.subarray(s, Math.max(s, e)));
  }

  /* ---------------------------------------------------------------- 바이트 읽기 */

  function R(data) {
    this.d = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.p = 0;
  }
  R.prototype.u8 = function () { return this.d[this.p++] || 0; };
  R.prototype.i8 = function () { var v = this.u8(); return v > 127 ? v - 256 : v; };
  R.prototype.bool = function () { return this.u8() !== 0; };
  R.prototype.i16 = function () { var v = this.dv().getInt16(this.p, true); this.p += 2; return v; };
  R.prototype.u16 = function () { var v = this.dv().getUint16(this.p, true); this.p += 2; return v; };
  R.prototype.i32 = function () { var v = this.dv().getInt32(this.p, true); this.p += 4; return v; };
  R.prototype.u32 = function () { var v = this.dv().getUint32(this.p, true); this.p += 4; return v; };
  R.prototype.f64 = function () { var v = this.dv().getFloat64(this.p, true); this.p += 8; return v; };
  R.prototype.skip = function (n) { this.p += n; };
  R.prototype.eof = function () { return this.p >= this.d.length; };
  R.prototype.dv = function () {
    if (!this._dv) this._dv = new DataView(this.d.buffer, this.d.byteOffset, this.d.byteLength);
    return this._dv;
  };
  // 1바이트 길이 + 고정폭(fixed) 바이트 — GP3/4/5 문자열
  R.prototype.bstr = function (fixed) {
    fixed = fixed || 40;
    var size = this.u8();
    var start = this.p;
    this.p += fixed;
    return decodeSub(this.d, start, start + Math.min(size, fixed));
  };
  // 4바이트 길이 + (1바이트 길이 + 내용) 고정 블록
  R.prototype.istr = function () {
    var count = this.i32();
    if (count <= 0) return '';
    if (count > this.d.length - this.p) throw new Error('bad string length');
    var size = this.u8();
    var start = this.p;
    this.p += count - 1;
    var raw = this.d.subarray(start, start + count - 1);
    return decodeBytes(raw.subarray(0, Math.min(size, raw.length)));
  };

  /* ---------------------------------------------------------------- 압축 풀기 */

  function hasDS() { return typeof DecompressionStream === 'function'; }

  async function inflate(bytes, format) {
    if (!hasDS()) throw new Error('이 브라우저는 압축 풀기를 지원하지 않습니다');
    var blob = new Blob([bytes]);
    var stream = blob.stream().pipeThrough(new DecompressionStream(format));
    var buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }
  async function tryInflate(bytes, formats) {
    for (var i = 0; i < formats.length; i++) {
      try { return await inflate(bytes, formats[i]); } catch (e) {}
    }
    return null;
  }
  function isGzip(u8) { return u8.length > 2 && u8[0] === 0x1f && u8[1] === 0x8b; }
  function isZip(u8) { return u8.length > 4 && u8[0] === 0x50 && u8[1] === 0x4b && (u8[2] === 3 || u8[2] === 5 || u8[2] === 7); }
  function startsWithText(u8, text) {
    var head = decodeSub(u8, 0, Math.min(u8.length, 64));
    return head.indexOf(text) === 0;
  }
  // u8 안에서 from 위치부터 text(ASCII)를 찾아 시작 위치를 돌려준다. 없으면 -1
  function findText(u8, text, from) {
    var needle = [];
    for (var i = 0; i < text.length; i++) needle.push(text.charCodeAt(i));
    var start = Math.max(0, from || 0);
    for (var p = start; p <= u8.length - needle.length; p++) {
      var ok = true;
      for (var k = 0; k < needle.length; k++) { if (u8[p + k] !== needle[k]) { ok = false; break; } }
      if (ok) return p;
    }
    return -1;
  }

  /* 여러 보이스/스태프를 같은 마디 시작점에서 겹친다.
     피아노 오른손·왼손처럼 따로 적힌 줄이 차례로 재생되지 않게 한다. */
  function mergeBeatLayers(layers, ts) {
    var len = (ts && ts[0] && ts[1]) ? ts[0] * 4 / ts[1] : 4;
    var starts = [0], byStart = {};
    (layers || []).forEach(function (beats) {
      var q = 0;
      (beats || []).forEach(function (b) {
        var start = Math.min(q, len);
        if (start < len - 1e-6) {
          var key = Math.round(start * 192);
          if (!byStart[key]) { byStart[key] = { start: start, notes: [], chord: '', text: '', strum: '' }; starts.push(start); }
          var slot = byStart[key];
          (b.notes || []).forEach(function (n) {
            var copy = Object.assign({}, n);
            copy.dur = n.dur || b.d || 1;
            slot.notes.push(copy);
          });
          if (b.chord && !slot.chord) slot.chord = b.chord;
          if (b.text && !slot.text) slot.text = b.text;
          if (b.strum && !slot.strum) slot.strum = b.strum;
        }
        q += b.d || 0;
      });
    });
    starts = Array.from(new Set(starts.map(function (q) { return Math.round(q * 192) / 192; })))
      .filter(function (q) { return q < len - 1e-6; }).sort(function (a, b) { return a - b; });
    if (!starts.length) starts = [0];
    return starts.map(function (start, i) {
      var next = i + 1 < starts.length ? starts[i + 1] : len;
      var slot = byStart[Math.round(start * 192)] || { notes: [] };
      return {
        d: Math.max(0.0625, next - start), rest: !slot.notes.length,
        notes: slot.notes, chord: slot.chord || '', text: slot.text || '', strum: slot.strum || ''
      };
    });
  }

  // ZIP 풀기 — 이름과 내용
  async function readZip(data) {
    var u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var tailLen = Math.min(u8.length, 65557);
    var eocd = -1;
    for (var i = u8.length - 22; i >= u8.length - tailLen; i--) {
      if (i >= 0 && u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ZIP 구조를 찾지 못했습니다');
    var total = dv.getUint16(eocd + 10, true);
    var cdOffset = dv.getUint32(eocd + 16, true);
    var pos = cdOffset;
    var out = [];
    for (var n = 0; n < total; n++) {
      if (pos + 46 > u8.length || dv.getUint32(pos, true) !== 0x02014b50) break;
      var flags = dv.getUint16(pos + 8, true);
      var method = dv.getUint16(pos + 10, true);
      var compSize = dv.getUint32(pos + 20, true);
      var nameLen = dv.getUint16(pos + 28, true);
      var extraLen = dv.getUint16(pos + 30, true);
      var commentLen = dv.getUint16(pos + 32, true);
      var lfh = dv.getUint32(pos + 42, true);
      var nameBytes = u8.subarray(pos + 46, pos + 46 + nameLen);
      var name;
      if (flags & 0x800) name = new TextDecoder('utf-8').decode(nameBytes);
      else name = decodeBytes(nameBytes);
      pos += 46 + nameLen + extraLen + commentLen;
      if (!name || /\/$/.test(name)) continue;
      if (lfh + 30 > u8.length || dv.getUint32(lfh, true) !== 0x04034b50) continue;
      var dataStart = lfh + 30 + dv.getUint16(lfh + 26, true) + dv.getUint16(lfh + 28, true);
      var comp = u8.subarray(dataStart, dataStart + compSize);
      var body = null;
      if (method === 0) body = comp;
      else if (method === 8) body = await inflate(comp, 'deflate-raw');
      if (body) out.push({ name: name, bytes: body });
    }
    return out;
  }

  /* ---------------------------------------------------------------- GP 3/4/5 */

  function gpVersion(u8) {
    var r = new R(u8);
    return r.bstr(30);
  }

  function parseGP(data) {
    var u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
    var r = new R(u8);
    var ver = r.bstr(30);
    var m = ver.match(/(\d+)\.(\d+)/);
    if (!m) throw new Error('Guitar Pro 버전을 읽지 못했습니다');
    var major = parseInt(m[1], 10), minor = parseInt(m[2], 10);
    if (major !== 3 && major !== 4 && major !== 5) throw new Error('지원하지 않는 Guitar Pro 버전입니다: ' + ver);

    var song = { title: '', artist: '', album: '', subtitle: '', tempo: 120, tracks: [], source: 'gp' + major };

    song.title = r.istr().trim();
    song.subtitle = r.istr().trim();
    song.artist = r.istr().trim();
    song.album = r.istr().trim();
    var words = r.istr().trim();
    var music = major >= 5 ? r.istr().trim() : words;
    r.istr();                       // copyright
    var tabby = r.istr().trim();
    r.istr();                       // instructions
    var noteCount = r.i32();
    for (var nc = 0; nc < Math.min(Math.max(0, noteCount), 500); nc++) r.istr();
    if (!song.artist) song.artist = words || music;
    if (tabby && !song.artist) song.artist = tabby;

    function readLyrics() {
      r.i32();
      for (var i = 0; i < 5; i++) { r.i32(); r.istr(); }
    }

    if (major === 3) {
      r.bool();
      song.tempo = r.i32() || 120;
      r.i32();
    } else if (major === 4) {
      r.bool();
      readLyrics();
      song.tempo = r.i32() || 120;
      r.i32();
      r.i8();
    } else {
      readLyrics();
      if (major === 5 && minor > 0) {
        r.i32(); r.i32(); r.skip(11);
      }
      r.skip(8); r.skip(16); r.i32(); r.i16();
      for (var hf = 0; hf < 10; hf++) r.istr();
      r.istr();
      song.tempo = r.i32() || 120;
      if (major === 5 && minor > 0) r.bool();
      r.i8();
      r.i32();
    }

    for (var ch = 0; ch < 64; ch++) { r.i32(); r.skip(6); r.skip(2); }
    if (major === 5) { r.skip(38); r.i32(); }

    var measureCount = r.i32();
    var trackCount = r.i32();
    if (measureCount < 0 || trackCount < 0 || trackCount > 64) throw new Error('Guitar Pro 파일 구조를 읽을 수 없습니다');

    // ---- 마디 헤더
    var headers = [];
    var prev = null;
    for (var number = 1; number <= measureCount; number++) {
      var h = { ts: [null, null], rep: [false, 0], double: false, marker: '', key: null, beams: null };
      if (major === 5 && prev) r.skip(1);
      var flags = r.u8();
      if (flags & 0x01) h.ts[0] = r.i8();
      else h.ts[0] = prev ? prev.ts[0] : 4;
      if (flags & 0x02) h.ts[1] = r.i8();
      else h.ts[1] = prev ? prev.ts[1] : 4;
      h.rep[0] = !!(flags & 0x04);
      if (flags & 0x08) h.rep[1] = r.i8();
      if (major === 5) {
        if (flags & 0x20) { h.marker = r.istr(); r.skip(4); }
        if (flags & 0x40) { r.i8(); r.i8(); }
        if (flags & 0x10) r.u8();
      } else {
        if (flags & 0x10) r.u8();
        if (flags & 0x20) { h.marker = r.istr(); r.skip(4); }
        if (flags & 0x40) { r.i8(); r.i8(); }
      }
      h.double = !!(flags & 0x80);
      if (major === 5) {
        if (flags & 0x03) { h.beams = [r.u8(), r.u8(), r.u8(), r.u8()]; }
        else if (prev) h.beams = prev.beams;
        if (!(flags & 0x10)) r.skip(1);
        r.u8();
      }
      headers.push(h);
      prev = h;
    }

    // ---- 트랙
    var tracks = [];
    for (var ti = 0; ti < trackCount; ti++) {
      var t = { name: '', instrument: '', drum: false, strings: [], frets: 24, capo: 0 };
      var flags1, stringCount, tunings;
      if (major === 5) {
        if (ti === 0 || (major === 5 && minor === 0)) r.skip(1);
        flags1 = r.u8();
        t.drum = !!(flags1 & 0x01);
        t.name = r.bstr(40).trim();
        stringCount = r.i32();
        tunings = [];
        for (var tn = 0; tn < 7; tn++) tunings.push(r.i32());
        r.i32(); r.i32(); r.i32();
        t.frets = r.i32() || 24;
        t.capo = r.i32();
        r.skip(4);
        r.u16(); r.u8(); r.u8(); r.u8();
        r.i32(); r.i32(); r.i32();
        r.skip(12);
        r.i32(); r.i32(); r.i32();
        if (minor === 0) { r.i16(); r.skip(1); }
        else { r.i32(); }
        if (minor > 0) { r.skip(4); r.istr(); r.istr(); }
      } else {
        flags1 = r.u8();
        t.drum = !!(flags1 & 0x01);
        t.name = r.bstr(40).trim();
        stringCount = r.i32();
        tunings = [];
        for (var tn2 = 0; tn2 < 7; tn2++) tunings.push(r.i32());
        r.i32(); r.i32(); r.i32();
        t.frets = r.i32() || 24;
        t.capo = r.i32();
        r.skip(4);
      }
      stringCount = Math.max(0, Math.min(stringCount, 7));
      for (var sc = 0; sc < stringCount; sc++) t.strings.push(tunings[sc]);
      if (!t.name) t.name = '트랙 ' + (ti + 1);
      tracks.push(t);
    }
    if (major === 5) r.skip(minor === 0 ? 2 : 1);

    var voices = major >= 4 ? 2 : 1;

    function skipChord() {
      var isNew = r.bool();
      if (!isNew) {
        var oldName = r.istr();
        if (r.i32()) r.skip(24);
        return oldName;
      }
      if (major >= 4) {
        r.u8(); r.skip(3);
        r.u8(); r.u8(); r.u8();
        r.i32(); r.i32();
        r.bool();
        var chordName = r.bstr(22);
        r.u8(); r.u8(); r.u8();
        r.i32();
        r.skip(28);
        r.u8();
        r.skip(15); r.skip(7); r.skip(1); r.skip(7);
        r.bool();
      } else {
        r.u8(); r.skip(3);
        r.i32(); r.i32(); r.i32(); r.i32(); r.i32();
        r.bool();
        var chordName = r.bstr(22);
        r.i32(); r.i32(); r.i32();
        r.i32();
        r.skip(24);
        r.i32();
        r.skip(24);
        r.skip(7); r.skip(1);
      }
      return chordName;
    }

    function skipBend() {
      r.i8();
      r.i32();
      var n = r.i32();
      if (n < 0 || n > 200) throw new Error('bend points');
      for (var i = 0; i < n; i++) { r.i32(); r.i32(); r.u8(); }
    }

    function skipGrace() {
      if (major >= 5) { r.u8(); r.u8(); r.u8(); r.u8(); r.u8(); }
      else { r.i8(); r.u8(); r.u8(); r.i8(); }
    }

    function skipBeatEffects() {
      if (major >= 4) {
        var f1 = r.u8(), f2 = r.u8();
        if (f1 & 0x20) r.i8();
        if (f2 & 0x04) skipBend();
        if (f1 & 0x40) { r.i8(); r.i8(); }
        if (f2 & 0x02) r.i8();
      } else {
        var g1 = r.u8();
        if (g1 & 0x20) { r.u8(); r.i32(); }
        if (g1 & 0x40) { r.i8(); r.i8(); }
      }
    }

    function skipMixTable() {
      if (major === 5) {
        r.i8();
        r.i32(); r.i32(); r.i32();
        if (minor === 0) { r.i16(); r.skip(1); r.skip(1); }
        else { r.i32(); }
        var vals = [r.i8(), r.i8(), r.i8(), r.i8(), r.i8(), r.i8()];
        r.istr();
        var tempo = r.i32();
        for (var i = 0; i < vals.length; i++) if (vals[i] >= 0) r.i8();
        if (tempo >= 0) { r.i8(); if (minor > 0) r.u8(); }
        r.u8();
        r.i8();
        r.istr(); r.istr();
      } else if (major === 4) {
        r.i8();
        var vals4 = [r.i8(), r.i8(), r.i8(), r.i8(), r.i8(), r.i8()];
        r.i32();
        for (var j = 0; j < vals4.length; j++) if (vals4[j] >= 0) r.i8();
        r.i8();
      } else {
        r.i8();
        var vals3 = [r.i8(), r.i8(), r.i8(), r.i8(), r.i8(), r.i8()];
        r.i32();
        for (var k = 0; k < vals3.length; k++) if (vals3[k] >= 0) r.i8();
      }
    }

    function readNoteEffects() {
      var out = [];
      if (major >= 4) {
        var f1 = r.u8(), f2 = r.u8();
        if (f1 & 0x01) skipBend();
        if (f1 & 0x10) skipGrace();
        if (f2 & 0x04) r.i8();
        if (f2 & 0x08) r.i8();
        if (f2 & 0x10) r.i8();
        if (f2 & 0x20) { r.i8(); r.i8(); }
        if (f1 & 0x02) out.push('h');
        if (f1 & 0x08) out.push('r');
        if (f2 & 0x40) out.push('v');
        if (f2 & 0x02) out.push('m');
        return out;
      }
      var g1 = r.u8();
      if (g1 & 0x01) skipBend();
      if (g1 & 0x10) skipGrace();
      if (g1 & 0x02) out.push('h');
      if (g1 & 0x08) out.push('r');
      return out;
    }

    function readNote(stringIndex) {
      var flags = r.u8();
      var note = { s: stringIndex, f: 0, e: '' };
      var ntype = 1;
      if (flags & 0x20) ntype = r.u8();
      if (major === 5) {
        if (flags & 0x10) r.i8();
        if (flags & 0x20) note.f = r.i8();
        if (flags & 0x80) { r.i8(); r.i8(); }
        if (flags & 0x01) r.f64();
        r.u8();
      } else {
        if (flags & 0x01) { r.i8(); r.i8(); }
        if (flags & 0x10) r.i8();
        if (flags & 0x20) note.f = r.i8();
        if (flags & 0x80) { r.i8(); r.i8(); }
      }
      var effects = [];
      if (flags & 0x08) effects = readNoteEffects();
      if (flags & 0x02) effects.push('a');
      if ((flags >> 2) & 0x01) effects.push('g');
      if (ntype === 2) effects.push('~');
      else if (ntype === 3) effects.push('x');
      if (note.f < 0 || note.f > 99) note.f = 0;
      note.e = Array.from(new Set(effects)).sort().join('');
      return note;
    }

    function readBeat(track) {
      var beat = { d: 1.0, rest: false, notes: [], text: '' };
      var flags = r.u8();
      var status = 0;
      if (flags & 0x40) status = r.u8();
      var durCode = r.i8();
      var dur = (durCode >= -2 && durCode <= 4) ? 4.0 / Math.pow(2, durCode + 2) : 1.0;
      var dotted = !!(flags & 0x01);
      if (flags & 0x20) {
        var n = r.i32();
        var ratio = ({ 3: 2 / 3, 5: 4 / 5, 6: 4 / 6, 7: 4 / 7, 9: 8 / 9, 10: 8 / 10, 11: 8 / 11, 12: 8 / 12, 13: 8 / 13 })[n];
        if (ratio) dur *= ratio;
      }
      if (dotted) dur *= 1.5;
      beat.d = dur;
      if (status === 2) beat.rest = true;
      if (flags & 0x02) beat.chord = skipChord() || '';
      if (flags & 0x04) beat.text = r.istr();
      if (flags & 0x08) skipBeatEffects();
      if (flags & 0x10) skipMixTable();
      var stringFlags = r.u8();
      for (var si = 0; si < track.strings.length; si++) {
        if (stringFlags & (1 << (7 - (si + 1)))) {
          var note = readNote(si);
          if (note) beat.notes.push(note);
        }
      }
      if (major === 5) {
        var flags2 = r.u16();
        if (flags2 & 0x0800) r.u8();
      }
      return beat;
    }

    function readVoice(track, voiceNo) {
      var nbeats = r.i32();
      if (nbeats < 0 || nbeats > 10000) throw new Error('beat count');
      var beats = [];
      for (var b = 0; b < nbeats; b++) {
        var beat = readBeat(track);
        beat.notes.forEach(function (n) {
          n.voice = voiceNo;
          if (/피아노|piano|keyboard|건반/i.test(track.name || '')) n.staff = voiceNo;
        });
        beats.push(beat);
      }
      return beats;
    }

    for (var mi = 0; mi < headers.length; mi++) {
      var hd = headers[mi];
      for (var tk = 0; tk < tracks.length; tk++) {
        var track = tracks[tk];
        var measure = { ts: hd.ts.slice(), tempo: 0, rep: hd.rep.slice(), double: hd.double, marker: hd.marker, beats: [] };
        if (!(hd.rep[0] || hd.rep[1] || hd.double || hd.marker)) {
          delete measure.double; delete measure.marker;
        }
        if (major === 5) {
          var layers = [];
          for (var v = 0; v < 2; v++) layers.push(readVoice(track, v + 1));
          measure.beats = mergeBeatLayers(layers, measure.ts);
          if (r.p < r.d.length) r.u8();
        } else {
          measure.beats = readVoice(track, 1);
        }
        if (/피아노|piano|keyboard|건반/i.test(track.name || '')) {
          track.instrument = 'piano'; track.clef = 'grand'; track.staves = 2; if (!track.strings || !track.strings.length) track.strings = [64, 59, 55, 50, 45, 40];
        }
        if (!track.measures) track.measures = [];
        track.measures.push(measure);
      }
    }

    tracks.forEach(function (t2) {
      if (!t2.measures) t2.measures = [];
      if (!t2.strings.length) t2.strings = [64, 59, 55, 50, 45, 40];
    });
    song.tracks = tracks;
    return song;
  }

  /* ---------------------------------------------------------------- XML 도구 */

  function parseXML(bytes) {
    var text = decodeBytes(bytes);
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    var err = doc.getElementsByTagName('parsererror');
    if (err && err.length) throw new Error('악보 데이터(XML)를 읽지 못했습니다');
    return doc;
  }
  function tagOf(el) { return el.localName || el.nodeName.split(':').pop(); }
  function childEls(el) {
    var out = [];
    for (var i = 0; i < el.childNodes.length; i++) {
      if (el.childNodes[i].nodeType === 1) out.push(el.childNodes[i]);
    }
    return out;
  }
  function allEls(el) {
    var out = [el];
    var list = el.getElementsByTagName('*');
    for (var i = 0; i < list.length; i++) out.push(list[i]);
    return out;
  }
  function textOf(el, name, dflt) {
    var kids = childEls(el);
    for (var i = 0; i < kids.length; i++) {
      if (tagOf(kids[i]) === name) {
        var v = (kids[i].textContent || '').trim();
        return v || (dflt === undefined ? '' : dflt);
      }
    }
    return dflt === undefined ? '' : dflt;
  }
  function findAll(el, name) {
    return allEls(el).filter(function (x) { return tagOf(x) === name; });
  }
  function propsOf(el) {
    var out = {};
    findAll(el, 'Property').forEach(function (p) {
      var name = p.getAttribute('name') || '';
      var val = null;
      var nums = findAll(p, 'Number');
      if (nums.length) val = (nums[0].textContent || '').trim();
      else {
        var kids = allEls(p);
        for (var i = 0; i < kids.length; i++) {
          var tg = tagOf(kids[i]);
          if (tg === 'Pitches' || tg === 'Text' || tg === 'String' || tg === 'Boolean' ||
              tg === 'Value' || tg === 'Enable' || tg === 'Float') {
            val = (kids[i].textContent || '').trim();
            break;
          }
        }
        if (val === null) val = (p.textContent || '').trim();
      }
      out[name] = val;
    });
    return out;
  }
  function intOf(v, dflt) {
    var n = parseInt(String(v == null ? '' : v).trim(), 10);
    return isNaN(n) ? (dflt || 0) : n;
  }

  /* ---------------------------------------------------------------- GPX / GPIF */

  var RHYTHM_NAMES = {
    whole: 1, half: 2, quarter: 4, eighth: 8, sixteenth: 16, thirtysecond: 32,
    thirty_second: 32, sixtyfourth: 64, sixty_fourth: 64, '64th': 64, '32nd': 32,
    '16th': 16, '8th': 8, '4th': 4, '2nd': 2, '1st': 1
  };

  function rhythmValue(el) {
    var raw = textOf(el, 'NoteValue', '');
    var nv = intOf(raw, 0);
    if (!nv) nv = RHYTHM_NAMES[String(raw).replace(/\s+/g, '').toLowerCase()] || 4;
    var dur = 4.0 / Math.max(1, nv);
    var dots = intOf(textOf(el, 'Dots', '0'), 0);
    if (dots) dur *= ({ 1: 1.5, 2: 1.75, 3: 1.875 })[dots] || 1.0;
    var tup = textOf(el, 'Tuplet', '');
    if (tup) {
      var t = intOf(tup, 0);
      if (t === 3 || t === 5 || t === 6 || t === 7 || t === 9 || t === 10 || t === 11 || t === 12 || t === 13) {
        dur *= ({ 3: 2 / 3, 5: 4 / 5, 6: 4 / 6, 7: 4 / 7 })[t] || (8 / t);
      }
    }
    return dur;
  }

  function tsOf(el) {
    var num = null, den = null;
    allEls(el).forEach(function (ch) {
      var t = tagOf(ch);
      if ((t === 'Num' || t === 'Numerator') && num === null) num = intOf(ch.textContent, 4);
      else if ((t === 'Den' || t === 'Denominator') && den === null) den = intOf(ch.textContent, 4);
    });
    return (num && den) ? [num, den] : null;
  }

  function gpifFromXml(bytes, source) {
    var doc = parseXML(bytes);
    var root = doc.documentElement;
    var score = root;
    var all = allEls(root);
    for (var i = 0; i < all.length; i++) if (tagOf(all[i]) === 'Score') { score = all[i]; break; }

    var song = {
      title: textOf(score, 'Title').trim(),
      subtitle: textOf(score, 'SubTitle').trim(),
      artist: textOf(score, 'Artist').trim(),
      album: textOf(score, 'Album').trim(),
      tempo: 120, tracks: [], source: source
    };

    var rhythms = {};
    allEls(score).forEach(function (el) {
      if (tagOf(el) === 'Rhythm' && el.getAttribute('id') != null) {
        rhythms[el.getAttribute('id')] = rhythmValue(el);
      }
    });

    var tsByBar = {}, tempoByBar = {};
    var masterBars = findAll(score, 'MasterBar');
    if (masterBars.length) {
      masterBars.forEach(function (mb, bi) {
        var ts = tsOf(mb);
        if (ts) tsByBar[bi] = ts;
        childEls(mb).forEach(function (ch) {
          if (tagOf(ch) === 'Tempo') tempoByBar[bi] = intOf(ch.textContent, 0);
        });
      });
    } else {
      allEls(score).forEach(function (el) {
        var t = tagOf(el);
        if (t === 'Tempo') {
          var bar = intOf(textOf(el, 'Bar', ''), -1);
          var val = intOf(textOf(el, 'Value', ''), 0);
          if (bar >= 0 && val) tempoByBar[bar] = val;
        } else if (t === 'TimeSignature') {
          var ts2 = tsOf(el);
          var bar2 = intOf(textOf(el, 'Bar', ''), -1);
          if (ts2 && bar2 >= 0) tsByBar[bar2] = ts2;
        }
      });
    }

    var tracksEl = null;
    allEls(score).forEach(function (el) {
      if (tagOf(el) !== 'Tracks') return;
      var kids = childEls(el).filter(function (c) { return tagOf(c) === 'Track'; });
      var hasStaves = kids.some(function (k) {
        return allEls(k).some(function (x) { return tagOf(x) === 'Staves'; });
      });
      if (kids.length && hasStaves) { if (!tracksEl) tracksEl = el; }
      else if (!tracksEl) tracksEl = el;
    });
    if (!tracksEl) throw new Error('GPIF 안에서 트랙 정보를 찾지 못했습니다');

    var chordNames = {};
    allEls(score).forEach(function (el) {
      if (tagOf(el) !== 'Chord') return;
      var cid = el.getAttribute('id') || el.getAttribute('ref') || textOf(el, 'Id').trim();
      var cname = textOf(el, 'Name').trim();
      if (cid && cname) chordNames[cid] = cname;
    });

    var lastTs = [4, 4], lastTempo = 0;
    childEls(tracksEl).filter(function (c) { return tagOf(c) === 'Track'; }).forEach(function (tr) {
      var name = textOf(tr, 'Name').trim() || '트랙';
      var tuning = [], staffBarsList = [];
      var staves = findAll(tr, 'Staff');
      staves.forEach(function (st) {
        var pitches = findAll(st, 'Pitches');
        if (!tuning.length && pitches.length) {
          var vals = String(pitches[0].textContent || '').match(/-?\d+/g);
          if (vals) tuning = vals.map(function (v) { return intOf(v, 0); });
        }
        var bars = findAll(st, 'Bar');
        if (bars.length) staffBarsList.push(bars);
      });
      var isPiano = /피아노|piano|keyboard|건반/i.test(name) || staffBarsList.length >= 2;
      var strings = tuning.length ? tuning.slice().reverse() : [64, 59, 55, 50, 45, 40];
      var track = {
        name: name, instrument: isPiano ? 'piano' : '', drum: false,
        strings: strings, frets: 24, capo: 0, measures: [],
        clef: isPiano ? 'grand' : null, staves: isPiano ? 2 : 1
      };
      var barCount = staffBarsList.reduce(function (a, bars) { return Math.max(a, bars.length); }, 0);

      for (var bi = 0; bi < barCount; bi++) {
        var ts = tsByBar[bi];
        if (ts) lastTs = ts;
        var tempo = tempoByBar[bi] || 0;
        if (tempo) lastTempo = tempo;
        var measure = { ts: lastTs.slice(), tempo: tempo, rep: [false, 0], beats: [] };
        var layers = [];

        staffBarsList.forEach(function (bars, staffIdx) {
          var bar = bars[bi];
          if (!bar) return;
          allEls(bar).forEach(function (el) {
            var t = tagOf(el);
            if (t === 'Repeat') {
              var start = String(el.getAttribute('start') || '').toLowerCase() === 'true';
              var end = String(el.getAttribute('end') || '').toLowerCase() === 'true';
              var count = intOf(el.getAttribute('count') || '0', 0);
              measure.rep = [start, end ? count : 0];
            } else if (t === 'RepeatStart' && String(el.textContent || '').trim().toLowerCase() === 'true') {
              measure.rep[0] = true;
            } else if (t === 'RepeatCount') {
              measure.rep[1] = intOf(el.textContent, 0);
            }
          });
          var voices = childEls(bar).filter(function (v) { return tagOf(v) === 'Voice'; });
          if (!voices.length) voices = allEls(bar).filter(function (v) { return tagOf(v) === 'Voice'; });
          voices.forEach(function (voice, voiceIdx) {
            var layer = [];
            childEls(voice).filter(function (b) { return tagOf(b) === 'Beat'; }).forEach(function (beat) {
              var dur = 1.0;
              var rEl = null;
              var beatKids = childEls(beat);
              for (var ci = 0; ci < beatKids.length; ci++) {
                if (tagOf(beatKids[ci]) === 'Rhythm') { rEl = beatKids[ci]; break; }
              }
              if (rEl) {
                var ref = rEl.getAttribute('ref');
                if (ref != null && rhythms[ref] != null) dur = rhythms[ref];
                else dur = rhythmValue(rEl);
              }
              var chordEl = beatKids.find(function (c) { return tagOf(c) === 'Chord'; });
              var chordRef = chordEl ? (chordEl.getAttribute('ref') || chordEl.getAttribute('id') ||
                (chordEl.textContent || '').trim()) : '';
              var b = {
                d: dur, rest: false, notes: [], text: textOf(beat, 'Text').trim(),
                chord: chordNames[chordRef] || ''
              };
              var notes = [];
              allEls(beat).filter(function (n) { return tagOf(n) === 'Note'; }).forEach(function (note) {
                var pr = propsOf(note);
                var e = '';
                var element = String(pr['Element'] || '').toLowerCase();
                if (element === 'dead' || element === '1' || element === 'true') e += 'x';
                if (String(pr['TieOrigin'] || '').toLowerCase() === 'true') e += '~';
                var slide = String(pr['Slide'] || '').toLowerCase();
                if (slide !== '' && slide !== 'false' && slide !== 'none' && slide !== '0') e += 's';
                if (String(pr['HopoOrigin'] || '').toLowerCase() === 'true') e += 'h';
                if (String(pr['Vibrato'] || '').toLowerCase() === 'true') e += 'v';
                if (String(pr['Bended'] || '').toLowerCase() === 'true') e += 'b';
                e = Array.from(new Set(e.split(''))).sort().join('');
                var pitchRaw = pr['Pitch'] != null ? pr['Pitch'] : pr['Midi'];
                if (pitchRaw != null && pitchRaw !== '') {
                  notes.push({
                    midi: intOf(pitchRaw, 60), dur: dur, e: e,
                    staff: isPiano ? staffIdx + 1 : null, voice: voiceIdx + 1
                  });
                  return;
                }
                var sRaw = pr['String'];
                if (sRaw == null) return;
                var sNum = intOf(sRaw, -1);
                if (sNum < 0 || !strings.length) return;
                var idx = strings.length - 1 - sNum;
                if (idx < 0 || idx >= strings.length) idx = Math.max(0, Math.min(strings.length - 1, idx));
                notes.push({
                  s: idx, f: intOf(pr['Fret'], 0), e: e,
                  staff: isPiano ? staffIdx + 1 : null, voice: voiceIdx + 1
                });
              });
              if (!notes.length) b.rest = true;
              b.notes = notes;
              layer.push(b);
            });
            if (layer.length) layers.push(layer);
          });
        });

        measure.beats = mergeBeatLayers(layers, measure.ts);
        if (!measure.beats.length) measure.beats.push({ d: 4.0, rest: true, notes: [] });
        track.measures.push(measure);
      }
      if (track.measures.length) song.tracks.push(track);
    });

    if (Object.keys(tempoByBar).length) {
      var bars = Object.keys(tempoByBar).map(Number).sort(function (a, b) { return a - b; });
      song.tempo = tempoByBar[bars[0]] || 120;
    }
    var all2 = allEls(score);
    for (var k = 0; k < all2.length; k++) {
      if (tagOf(all2[k]) === 'Tempo' && /^\d+$/.test(String(all2[k].textContent || '').trim())) {
        song.tempo = intOf(all2[k].textContent, 120) || 120;
        break;
      }
    }
    return song;
  }

  /* ---------------------------------------------------------------- GPX 껍데기 풀기 */

  async function gpxExtract(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var idx = findText(u8, 'BCFZ');
    while (idx >= 0 && idx + 12 <= u8.length) {
      try {
        var comp = dv.getUint32(idx + 4, true);
        var blob = u8.subarray(idx + 12, Math.min(u8.length, idx + 12 + comp));
        var out = await tryInflate(blob, ['deflate-raw', 'deflate', 'gzip']);
        if (out && (findText(out, '<GPIF') >= 0 || findText(out, '<?xml') >= 0)) return out;
      } catch (e) {}
      idx = findText(u8, 'BCFZ', idx + 1);
    }
    // 압축이 아닌 채로 XML 이 들어 있는 경우
    var p = findText(u8, '<GPIF');
    if (p < 0) p = findText(u8, '<?xml');
    if (p >= 0) {
      var end = findText(u8, '</GPIF>', p);
      return end >= 0 ? u8.subarray(p, end + 7) : u8.subarray(p);
    }
    // 마지막 수단: 아무 지점에서나 풀어 본다
    for (var q = 0; q < u8.length - 16; q += 5) {
      var tryOut = await tryInflate(u8.subarray(q, Math.min(u8.length, q + 300000)), ['deflate-raw']);
      if (tryOut && findText(tryOut, '<GPIF') >= 0) return tryOut;
    }
    throw new Error('Guitar Pro 6(.gpx) 파일을 풀지 못했습니다');
  }

  /* ---------------------------------------------------------------- TuxGuitar */

  function parseTG(bytes) {
    var doc = parseXML(bytes);
    var root = doc.documentElement;
    var songEl = root;
    var all = allEls(root);
    for (var i = 0; i < all.length; i++) if (tagOf(all[i]) === 'Song') { songEl = all[i]; break; }

    var song = {
      title: textOf(songEl, 'Title'), subtitle: textOf(songEl, 'Subtitle'),
      artist: textOf(songEl, 'Artist'), album: textOf(songEl, 'Album'),
      tempo: intOf(textOf(songEl, 'Tempo', '120'), 120) || 120,
      source: 'tg', tracks: []
    };

    var headerTs = [];
    allEls(songEl).forEach(function (hdr) {
      if (tagOf(hdr) !== 'MeasureHeader') return;
      var ts = [4, 4];
      var sig = null;
      var kids = allEls(hdr);
      for (var j = 0; j < kids.length; j++) if (tagOf(kids[j]) === 'TimeSignature') { sig = kids[j]; break; }
      if (sig) ts = [intOf(textOf(sig, 'Beats', '4'), 4), intOf(textOf(sig, 'BeatType', '4'), 4)];
      headerTs.push(ts);
    });

    var tracksEl = null;
    allEls(songEl).forEach(function (el) { if (!tracksEl && tagOf(el) === 'Tracks') tracksEl = el; });
    var trackEls = tracksEl ? childEls(tracksEl).filter(function (c) { return tagOf(c) === 'Track'; }) : [];

    function durOf(code, dotted) {
      var c = intOf(code, 0);
      var d = c >= -2 ? Math.pow(2, c + 2) : 1.0;
      if (dotted) d *= 1.5;
      return d;
    }

    trackEls.forEach(function (tr, ti) {
      var name = textOf(tr, 'Name') || ('트랙 ' + (ti + 1));
      var strings = [];
      allEls(tr).forEach(function (st) {
        if (tagOf(st) !== 'String') return;
        var val = textOf(st, 'Value', '');
        if (val) strings.push(intOf(val, 0));
      });
      var drum = textOf(tr, 'Channel', '') === '9';
      if (!strings.length) strings = [64, 59, 55, 50, 45, 40];
      var track = { name: name, instrument: '', drum: drum, strings: strings, frets: 24, capo: 0, measures: [] };
      var measures = allEls(tr).filter(function (c) { return tagOf(c) === 'Measure'; });
      measures.forEach(function (m, mi) {
        var ts = mi < headerTs.length ? headerTs[mi] : [4, 4];
        var measure = { ts: ts, tempo: 0, rep: [false, 0], beats: [] };
        var voices = childEls(m).filter(function (c) { return tagOf(c) === 'Voice'; });
        var layers = [];
        for (var vi = 0; vi < voices.length; vi++) {
          var voice = voices[vi];
          var layer = [];
          childEls(voice).filter(function (c) { return tagOf(c) === 'Beat'; }).forEach(function (beat) {
            var d = durOf(textOf(beat, 'Duration', '0'), textOf(beat, 'Dotted', 'false') === 'true');
            var b = { d: d, rest: true, notes: [], text: textOf(beat, 'Text') };
            childEls(beat).filter(function (c) { return tagOf(c) === 'Note'; }).forEach(function (note) {
              var s = intOf(textOf(note, 'String', '0'), 0);
              var f = intOf(textOf(note, 'Value', '0'), 0);
              var e = '';
              if (textOf(note, 'TiedNote', 'false') === 'true') e += '~';
              if (textOf(note, 'DeadNote', 'false') === 'true') e += 'x';
              b.notes.push({ s: s, f: f, e: e });
            });
            b.notes.forEach(function (n) {
              n.voice = vi + 1;
              if (/피아노|piano|keyboard|건반/i.test(name)) n.staff = vi + 1;
            });
            if (b.notes.length) b.rest = false;
            layer.push(b);
          });
          layers.push(layer);
        }
        measure.beats = mergeBeatLayers(layers, ts);
        if (/피아노|piano|keyboard|건반/i.test(name)) {
          track.instrument = 'piano'; track.clef = 'grand'; track.staves = 2; if (!track.strings || !track.strings.length) track.strings = [64, 59, 55, 50, 45, 40];
        }
        if (!measure.beats.length) measure.beats.push({ d: 4.0, rest: true, notes: [] });
        track.measures.push(measure);
      });
      song.tracks.push(track);
    });
    return song;
  }

  /* ---------------------------------------------------------------- 텍스트 탭 */

  function isTabLine(line) {
    var st = String(line || '').trim();
    if (st.indexOf('|') < 0 || st.length < 6) return false;
    var body = /^[A-Za-z0-9]\s*[|:]/.test(st) ? st.slice(2) : st;
    var allowed = 0;
    for (var i = 0; i < body.length; i++) {
      var ch = body[i];
      if (/[0-9]/.test(ch) || '-|+xXhpsbrt/\\~()<>.*:'.indexOf(ch) >= 0) allowed++;
    }
    return allowed >= Math.max(3, Math.floor(body.length * 0.8));
  }

  function parseTextTab(text) {
    var lines = String(text || '').replace(/\t/g, '    ').split(/\r?\n/);
    var systems = [], cur = [], pendingChordLine = '';
    var chordLineRe = /^\s*(?:[A-G](?:#|b)?(?:maj7|m7b5|m7|maj|m|dim7|dim|aug|sus[24]|add9|7|6|5)?(?:\/[A-G](?:#|b)?)?\s*)+$/;
    lines.forEach(function (line) {
      if (isTabLine(line)) {
        if (!cur.length) cur.chordLine = pendingChordLine;
        cur.push(line);
        pendingChordLine = '';
      } else if (cur.length && line.trim() === '') {
        if (cur.length >= 3) systems.push(cur);
        cur = [];
      } else if (cur.length && line.trim() && !isTabLine(line)) {
        if (cur.length >= 3) systems.push(cur);
        cur = [];
        pendingChordLine = chordLineRe.test(line) ? line : '';
      } else if (!cur.length) {
        pendingChordLine = chordLineRe.test(line) ? line : '';
      }
    });
    if (cur.length >= 3) systems.push(cur);

    var title = '', artist = '';
    lines.slice(0, 6).forEach(function (line) {
      var s = line.trim();
      if (!s || isTabLine(line) || chordLineRe.test(line)) return;
      var m = s.match(/(?:title|제목)\s*[:：]\s*(.+)/i);
      if (m) { title = m[1].trim(); return; }
      m = s.match(/(?:artist|by|작곡|아티스트)\s*[:：]\s*(.+)/i);
      if (m) { artist = m[1].trim(); return; }
      if (!title && s.length > 0 && s.length < 60 && s.indexOf('|') < 0) title = s;
    });
    if (!title) title = '텍스트 탭';

    var measures = [];
    systems.forEach(function (system) {
      var nstring = system.length;
      var base = system[0];
      var bars = [];
      for (var i = 0; i < base.length; i++) if (base[i] === '|') bars.push(i);
      if (bars.length < 2) return;
      var width = Math.max.apply(null, system.map(function (l) { return l.length; }));
      var sepCols = [];
      for (var col = 0; col < width; col++) {
        var ok = true;
        for (var li = 0; li < system.length; li++) {
          var ch = col < system[li].length ? system[li][col] : ' ';
          if ('|+:'.indexOf(ch) < 0) { ok = false; break; }
        }
        if (ok) sepCols.push(col);
      }
      if (sepCols.length < 2) sepCols = bars;
      var strIdx = [];
      for (var si = 0; si < Math.min(nstring, 7); si++) strIdx.push(si);

      for (var k = 0; k < sepCols.length - 1; k++) {
        var a = sepCols[k], b = sepCols[k + 1];
        var cols = {};
        system.forEach(function (ln, sIdx) {
          for (var c = a + 1; c < Math.min(b, ln.length); c++) {
            var chr = ln[c];
            if (/[0-9]/.test(chr)) {
              var num = chr;
              var nxt = c + 1 < ln.length ? ln[c + 1] : '';
              var after = c + 2 < ln.length ? ln[c + 2] : '';
              if (/[0-9]/.test(nxt) && !/[0-9]/.test(after)) num = chr + nxt;
              if (!cols[c]) cols[c] = [];
              cols[c].push({ s: strIdx[sIdx], f: parseInt(num, 10), e: '' });
            } else if (chr === 'x' || chr === 'X') {
              if (!cols[c]) cols[c] = [];
              cols[c].push({ s: strIdx[sIdx], f: 0, e: 'x' });
            }
          }
        });
        var positions = Object.keys(cols).map(Number).sort(function (x, y) { return x - y; });
        var chordTokens = [];
        if (system.chordLine) {
          var re = /[A-G](?:#|b)?(?:maj7|m7b5|m7|maj|m|dim7|dim|aug|sus[24]|add9|7|6|5)?(?:\/[A-G](?:#|b)?)?/g, mm;
          while ((mm = re.exec(system.chordLine))) {
            if (mm.index >= a - 2 && mm.index < b) chordTokens.push({ col: mm.index, chord: mm[0] });
          }
        }
        if (!positions.length) {
          measures.push({ ts: [4, 4], tempo: 0, rep: [false, 0],
            beats: [{ d: 4.0, rest: true, notes: [], chord: chordTokens.length ? chordTokens[0].chord : '' }] });
          continue;
        }
        var n = positions.length;
        var step = 4.0 / n;
        var beats = positions.map(function (pos) {
          var d = Math.round(step * 4) / 4 || 0.25;
          return { d: d, rest: false, notes: cols[pos], chord: '' };
        });
        chordTokens.forEach(function (ct) {
          var idx = positions.findIndex(function (pos) { return pos >= ct.col - 1; });
          if (idx < 0) idx = beats.length - 1;
          if (!beats[idx].chord) beats[idx].chord = ct.chord;
        });
        measures.push({ ts: [4, 4], tempo: 0, rep: [false, 0], beats: beats });
      }
    });

    if (!measures.length) throw new Error("텍스트 탭에서 마디를 찾지 못했습니다. 'e|--0--|' 형태의 탭인지 확인해 주세요.");
    return {
      title: title, subtitle: '', artist: artist, album: '', tempo: 120, source: 'text',
      tracks: [{ name: '기타', instrument: '', drum: false, strings: [64, 59, 55, 50, 45, 40], frets: 24, capo: 0, measures: measures }]
    };
  }

  /* ---------------------------------------------------------------- 알아서 맞는 풀이 */

  async function parseTab(input, filename) {
    var u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
    var name = String(filename || '').toLowerCase();
    var tag = decodeSub(u8, 0, 40);

    if (tag.indexOf('FICHIER GUITAR PRO') >= 0) return parseGP(u8);

    if (isGzip(u8)) {
      var inner = null;
      try { inner = await inflate(u8, 'gzip'); } catch (e) {}
      if (inner) {
        var head = decodeSub(inner, 0, 4096);
        if (head.indexOf('TuxGuitar') >= 0 || head.indexOf('<Song') >= 0) return parseTG(inner);
        return gpifFromXml(inner, 'gpx');
      }
      return gpifFromXml(u8, 'gpx');
    }

    if (startsWithText(u8, 'BCFS')) {
      return gpifFromXml(await gpxExtract(u8), 'gpx');
    }

    if (isZip(u8)) {
      var entries = await readZip(u8);
      var names = entries.map(function (e) { return e.name.toLowerCase(); });
      if (names.some(function (n) { return n.indexOf('content.xml') >= 0; })) {
        var pick = entries.find(function (e) { return /content\.xml$/i.test(e.name); }) ||
                   entries.find(function (e) { return /\.xml$/i.test(e.name); });
        if (!pick) throw new Error('TuxGuitar 파일 안에서 악보를 찾지 못했습니다');
        return parseTG(pick.bytes);
      }
      var gpif = entries.find(function (e) { return /score\.gpif$/i.test(e.name); }) ||
                 entries.find(function (e) { return /\.gpif$/i.test(e.name); }) ||
                 entries.find(function (e) { return /\.xml$/i.test(e.name); });
      if (!gpif) throw new Error('GP 파일 안에서 악보 데이터를 찾지 못했습니다');
      return gpifFromXml(gpif.bytes, 'gp');
    }

    var head400 = decodeSub(u8, 0, 400);
    if (head400.indexOf('<?xml') === 0 || head400.indexOf('<GPIF') >= 0 || head400.indexOf('<TuxGuitar') >= 0) {
      if (decodeSub(u8, 0, 2000).indexOf('TuxGuitar') >= 0) return parseTG(u8);
      return gpifFromXml(u8, 'gpx');
    }

    var txt = decodeBytes(u8);
    var rows = txt.split(/\r?\n/);
    if (rows.length && isTabLine(rows[0])) return parseTextTab(txt);
    for (var i = 0; i < Math.min(rows.length, 40); i++) {
      if (isTabLine(rows[i])) return parseTextTab(txt);
    }
    throw new Error('탭 형식을 알아보지 못했습니다 (GP3/4/5, GPX, GP, TG, 텍스트 탭 지원)');
  }

  global.TabParse = { parseTab: parseTab, parseTextTab: parseTextTab, readZip: readZip, mergeBeatLayers: mergeBeatLayers };
})(window);
