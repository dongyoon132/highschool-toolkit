/* ClassMate Toolkit — Created by 10802김동윤 (2026) | https://github.com/dongyoon132/highschool-toolkit */
(function () {
  'use strict';

  /* ============================================================
   *  상수
   * ============================================================ */
  var APP_ID = 'classmate-toolkit';
  var APP_VERSION = '1.0.0';
  var STORAGE_KEY = 'cmt.v1.state';
  var THEME_KEY = 'cmt.v1.theme';

  var CUM_5 = [10, 34, 66, 90, 100];
  var CUM_9 = [4, 11, 23, 40, 60, 77, 89, 96, 100];
  var DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
  var WEEK_LABELS = ['월', '화', '수', '목', '금', '토', '일'];

  var TASK_TYPES = { perform: '수행평가', exam: '시험', task: '과제', etc: '기타' };
  var PRIORITIES = { high: '상', mid: '중', low: '하' };

  var RECORD_PRESETS = [
    { key: 'autonomy', label: '자율활동', limit: 1500, chars: 500 },
    { key: 'club', label: '동아리활동', limit: 1500, chars: 500 },
    { key: 'career', label: '진로활동', limit: 2100, chars: 700 },
    { key: 'subject', label: '과목별 세특', limit: 1500, chars: 500 },
    { key: 'behavior', label: '행동특성 및 종합의견', limit: 1500, chars: 500 },
    { key: 'custom', label: '직접 입력', limit: 1500, chars: 0 }
  ];
  var RECORD_CATEGORY_TO_PRESET = {
    '자율활동': 'autonomy',
    '동아리활동': 'club',
    '진로활동': 'career',
    '과목별 세특': 'subject',
    '행동특성 및 종합의견': 'behavior',
    '기타': 'custom'
  };

  var TIMER_PRESETS = [
    { key: '25/5', focus: 25, rest: 5 },
    { key: '50/10', focus: 50, rest: 10 },
    { key: '15/3', focus: 15, rest: 3 },
    { key: 'custom', focus: 30, rest: 10 }
  ];
  var SUBJECT_OPTIONS = ['국어', '수학', '영어', '탐구', '정보', '기타'];
  var RING_CIRC = 2 * Math.PI * 118;

  var SAMPLE_SUBJECTS = [
    { name: '공통국어1', semester: '1', credits: 4, grade: 3, rawScore: 82 },
    { name: '공통수학1', semester: '1', credits: 4, grade: 2, rawScore: 88 },
    { name: '공통영어1', semester: '1', credits: 4, grade: 2, rawScore: 87 },
    { name: '통합사회1', semester: '1', credits: 3, grade: 3, rawScore: 79 },
    { name: '통합과학1', semester: '1', credits: 3, grade: 2, rawScore: 84 },
    { name: '한국사1', semester: '1', credits: 3, grade: 1, rawScore: 95 },
    { name: '공통수학2', semester: '2', credits: 4, grade: 2, rawScore: 86 },
    { name: '공통영어2', semester: '2', credits: 4, grade: 1, rawScore: 92 }
  ];

  /* ============================================================
   *  순수 함수 (DOM 없이도 동작 · window.ClassMateToolkit 으로 노출)
   * ============================================================ */
  function makeId(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function clampNumber(value, min, max) {
    var n = Number(value);
    if (!isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function roundTo(n, digits) {
    var f = Math.pow(10, digits);
    return Math.round((n + Number.EPSILON) * f) / f;
  }

  function asString(value, maxLength) {
    var s = value == null ? '' : String(value);
    return s.slice(0, maxLength || 100000);
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  /* ---------- 내신 ---------- */
  function weightedAverage(subjects) {
    var sum = 0;
    var credits = 0;
    var count = 0;
    var list = Array.isArray(subjects) ? subjects : [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i] || {};
      var c = Number(s.credits);
      var g = Number(s.grade);
      if (!isFinite(c) || c <= 0 || !isFinite(g) || g <= 0) continue;
      sum += c * g;
      credits += c;
      count++;
    }
    return {
      average: credits > 0 ? roundTo(sum / credits, 2) : null,
      totalCredits: roundTo(credits, 2),
      count: count
    };
  }

  function gradeCutoffs(totalStudents, system) {
    var cum = Number(system) === 9 ? CUM_9 : CUM_5;
    var total = Math.floor(Number(totalStudents));
    if (!isFinite(total) || total < 1) return [];
    var result = [];
    var prev = 0;
    for (var i = 0; i < cum.length; i++) {
      var cut = i === cum.length - 1 ? total : Math.round((total * cum[i]) / 100);
      if (cut < prev) cut = prev;
      if (cut > total) cut = total;
      result.push({
        grade: i + 1,
        cumulativePercent: cum[i],
        cut: cut,
        from: prev + 1,
        to: cut,
        count: cut - prev
      });
      prev = cut;
    }
    return result;
  }

  function gradeForRank(rank, totalStudents, system) {
    var r = Math.floor(Number(rank));
    var total = Math.floor(Number(totalStudents));
    if (!isFinite(r) || !isFinite(total) || r < 1 || r > total) return null;
    var cuts = gradeCutoffs(total, system);
    for (var i = 0; i < cuts.length; i++) {
      if (r <= cuts[i].cut) return cuts[i].grade;
    }
    return null;
  }

  /* ---------- NEIS 바이트 ---------- */
  function neisBytes(text, newlineBytes) {
    var nlBytes = Number(newlineBytes) === 1 ? 1 : 2;
    var str = text == null ? '' : String(text);
    var bytes = 0;
    var chars = 0;
    var charsNoSpace = 0;
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code >= 0xD800 && code <= 0xDBFF && i + 1 < str.length) {
        var next = str.charCodeAt(i + 1);
        if (next >= 0xDC00 && next <= 0xDFFF) {
          i++;
          bytes += 3;
          chars++;
          charsNoSpace++;
          continue;
        }
      }
      if (code === 13) {
        if (i + 1 < str.length && str.charCodeAt(i + 1) === 10) i++;
        bytes += nlBytes;
        chars++;
        continue;
      }
      if (code === 10) {
        bytes += nlBytes;
        chars++;
        continue;
      }
      if (code <= 0x7F) {
        bytes += 1;
        chars++;
        if (code !== 0x20 && code !== 0x09) charsNoSpace++;
      } else {
        bytes += 3;
        chars++;
        if (code !== 0x3000 && code !== 0xA0) charsNoSpace++;
      }
    }
    return { bytes: bytes, chars: chars, charsNoSpace: charsNoSpace };
  }

  /* ---------- 날짜 / D-Day ---------- */
  function formatDateKey(date) {
    var d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseDateKey(str) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ''));
    if (!m) return null;
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var d = Number(m[3]);
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    dt.setHours(0, 0, 0, 0);
    return dt;
  }

  function todayKey(date) {
    return formatDateKey(date instanceof Date ? date : new Date());
  }

  function addDays(dateKeyStr, days) {
    var dt = parseDateKey(dateKeyStr);
    if (!dt) return '';
    dt.setDate(dt.getDate() + Number(days || 0));
    return formatDateKey(dt);
  }

  function daysUntil(dueKey, todayKeyStr) {
    var due = parseDateKey(dueKey);
    if (!due) return null;
    var base = parseDateKey(todayKeyStr || todayKey());
    if (!base) return null;
    return Math.round((due.getTime() - base.getTime()) / 86400000);
  }

  function ddayLabel(days, done) {
    if (days === null || typeof days === 'undefined' || !isFinite(days)) return '날짜 없음';
    if (done) {
      if (days === 0) return '오늘 완료';
      return days > 0 ? '완료 · D-' + days : '완료 · D+' + (-days);
    }
    if (days === 0) return 'D-Day';
    return days > 0 ? 'D-' + days : 'D+' + (-days) + ' 지남';
  }

  function ddayTone(days, done) {
    if (done) return 'done';
    if (days === null || !isFinite(days)) return 'later';
    if (days < 0) return 'overdue';
    if (days === 0) return 'today';
    if (days <= 3) return 'soon';
    if (days <= 7) return 'week';
    return 'later';
  }

  function formatKoreanDate(dateKeyStr) {
    var dt = parseDateKey(dateKeyStr);
    if (!dt) return dateKeyStr || '';
    return dt.getFullYear() + '. ' + (dt.getMonth() + 1) + '. ' + dt.getDate() + '. (' + DAY_NAMES[dt.getDay()] + ')';
  }

  function weekRange(todayKeyStr) {
    var base = parseDateKey(todayKeyStr || todayKey());
    if (!base) return null;
    var dow = base.getDay();
    var offsetFromMonday = (dow + 6) % 7;
    var monday = new Date(base.getTime());
    monday.setDate(monday.getDate() - offsetFromMonday);
    var dates = [];
    for (var i = 0; i < 7; i++) {
      var d = new Date(monday.getTime());
      d.setDate(d.getDate() + i);
      dates.push(formatDateKey(d));
    }
    return { start: dates[0], end: dates[6], dates: dates };
  }

  function weekStats(sessions, todayKeyStr) {
    var today = todayKeyStr || todayKey();
    var range = weekRange(today);
    var dayTotals = [0, 0, 0, 0, 0, 0, 0];
    var subjectTotals = {};
    var weekTotal = 0;
    var todayTotal = 0;
    var list = Array.isArray(sessions) ? sessions : [];
    list.forEach(function (sess) {
      if (!sess) return;
      var sec = Math.max(0, Number(sess.seconds) || 0);
      var key = formatDateKey(new Date(Number(sess.startedAt) || 0));
      if (key === today) todayTotal += sec;
      if (range) {
        var idx = range.dates.indexOf(key);
        if (idx !== -1) {
          dayTotals[idx] += sec;
          weekTotal += sec;
          var subj = String(sess.subject || '기타');
          subjectTotals[subj] = (subjectTotals[subj] || 0) + sec;
        }
      }
    });
    return {
      range: range,
      dayTotals: dayTotals,
      subjectTotals: subjectTotals,
      weekTotal: weekTotal,
      todayTotal: todayTotal
    };
  }

  /* ---------- 생기부 문체 점검 ---------- */
  function splitSentences(text) {
    var flat = String(text || '').replace(/\r\n?/g, '\n').replace(/\n+/g, ' ').trim();
    if (!flat) return [];
    var out = [];
    var cur = '';
    for (var i = 0; i < flat.length; i++) {
      var ch = flat.charAt(i);
      cur += ch;
      if ((ch === '.' || ch === '?' || ch === '!') && (i === flat.length - 1 || /\s/.test(flat.charAt(i + 1)))) {
        var t = cur.trim();
        if (t) out.push(t);
        cur = '';
      }
    }
    var rest = cur.trim();
    if (rest) out.push(rest);
    return out;
  }

  function analyzeStyle(text) {
    var raw = String(text || '');
    var tips = [];
    if (!raw.trim()) {
      return [{ level: 'warn', text: '내용을 입력하면 문체와 맞춤법을 간단히 점검해 드립니다.' }];
    }

    var dbl = (raw.match(/ {2,}/g) || []).length;
    if (dbl > 0) tips.push({ level: 'warn', text: '이중 공백이 ' + dbl + '곳 있습니다. 공백은 한 칸으로 정리해 주세요.' });

    var beforePunct = (raw.match(/ +[.,!?]/g) || []).length;
    if (beforePunct > 0) tips.push({ level: 'tip', text: '문장부호 앞에 공백이 ' + beforePunct + '곳 있습니다. 문장부호는 앞 글자에 붙여 쓰는 것이 맞습니다.' });

    var noSpaceAfter = (raw.match(/[.,!?][가-힣A-Za-z]/g) || []).length;
    if (noSpaceAfter > 0) tips.push({ level: 'tip', text: '마침표·쉼표 뒤에 띄어쓰기가 없는 곳이 ' + noSpaceAfter + '곳 있습니다. 문장부호 뒤에는 한 칸 띄워 주세요.' });

    var sentences = splitSentences(raw);
    var nounEnd = 0;
    var plainEnd = 0;
    var nounLast = ['함', '음', '임', '됨', '짐'];
    sentences.forEach(function (s) {
      var core = s.replace(/[\s"'”’»)\]】]+$/g, '').replace(/[.?!]+$/g, '').replace(/[\s"'“”‘’«(\[【]+$/g, '');
      if (!core) return;
      var last = core.charAt(core.length - 1);
      if (nounLast.indexOf(last) !== -1) nounEnd++;
      else if (last === '다' || last === '요' || last === '까' || last === '죠' || last === '네') plainEnd++;
    });
    if (sentences.length > 0) {
      if (plainEnd > 0 && plainEnd >= nounEnd) {
        tips.push({ level: 'warn', text: '서술형 종결(~한다, ~했다, ~요) 문장이 ' + plainEnd + '개 있습니다. 생기부는 명사형 종결(~함, ~음)로 쓰는 것이 일반적입니다.' });
      } else if (nounEnd > 0 && nounEnd > plainEnd) {
        tips.push({ level: 'ok', text: '명사형 종결(~함, ~음)을 ' + nounEnd + '문장에서 잘 사용하고 있습니다.' });
      }
    }

    var trimmed = raw.trim();
    if (!/[.?!]$/.test(trimmed)) {
      tips.push({ level: 'tip', text: '마지막 문장 끝에 마침표(.)를 찍어 문장을 마무리해 주세요.' });
    }

    var future = (raw.match(/겠음|겠다|겠습니다|할 예정|할 계획|할 것임|하려고 함|노력할/g) || []).length;
    if (future > 0) tips.push({ level: 'tip', text: '다짐·예정 표현(~하겠음, ~할 예정)이 ' + future + '곳 있습니다. 실제로 한 활동과 배운 점을 사실 중심으로 적어 보세요.' });

    var emphasis = raw.match(/매우|정말|엄청|굉장히|아주|너무/g) || [];
    if (emphasis.length > 0) tips.push({ level: 'tip', text: "강조 부사('매우', '정말' 등)가 " + emphasis.length + '번 쓰였습니다. 구체적인 사실로 표현하면 더 좋습니다.' });

    var longCount = sentences.filter(function (s) { return s.replace(/\s/g, '').length > 120; }).length;
    if (longCount > 0) tips.push({ level: 'tip', text: '120자를 넘는 긴 문장이 ' + longCount + '개 있습니다. 한 문장을 2~3개로 나누면 읽기 쉬워집니다.' });

    var repeat = raw.match(/([가-힣A-Za-z0-9]{2,})[ \t]+\1/g);
    if (repeat && repeat.length > 0) tips.push({ level: 'tip', text: "같은 단어가 연달아 반복된 곳이 있습니다: '" + repeat[0].trim() + "'" });

    var doublePunct = (raw.match(/[.,!?]{2,}/g) || []).filter(function (m) { return !/^\.\.\.$/.test(m); }).length;
    if (doublePunct > 0) tips.push({ level: 'tip', text: '문장부호가 두 번 이상 연속된 곳이 ' + doublePunct + '곳 있습니다.' });

    if (!tips.some(function (t) { return t.level === 'warn' || t.level === 'tip'; })) {
      tips.push({ level: 'ok', text: '눈에 띄는 문체·맞춤법 문제가 없습니다. 사실 중심으로 구체적인 활동 내용을 잘 적었습니다.' });
    }
    return tips;
  }

  /* ---------- 순공 시간 ---------- */
  function formatClock(totalSeconds) {
    var s = Math.max(0, Math.floor(totalSeconds));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }

  function formatDuration(totalSeconds) {
    var s = Math.max(0, Math.round(Number(totalSeconds) || 0));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    if (h > 0) return h + '시간' + (m > 0 ? ' ' + m + '분' : '');
    if (m > 0) return m + '분';
    return sec > 0 ? sec + '초' : '0분';
  }

  /* ---------- 상태 기본값 / 정리 / 백업 ---------- */
  function defaultTimerConfig() {
    return { preset: '25/5', customFocus: 30, customBreak: 10, subject: '국어', customSubject: '', sound: true };
  }

  function defaultState() {
    return {
      version: 1,
      gradeSystem: 5,
      studentCount: 280,
      rankEstimate: '',
      subjects: [],
      tasks: [],
      records: [],
      recordDraft: '',
      recordPreset: 'autonomy',
      recordCustomLimit: 1500,
      recordNewline: 2,
      sessions: [],
      timer: defaultTimerConfig()
    };
  }

  function sanitizeState(raw) {
    var base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    var src = raw;
    if (raw.app === APP_ID && raw.data && typeof raw.data === 'object') src = raw.data;
    var out = defaultState();

    out.gradeSystem = Number(src.gradeSystem) === 9 ? 9 : 5;
    var sc = Number(src.studentCount);
    out.studentCount = (src.studentCount === undefined || src.studentCount === null || src.studentCount === '' || !isFinite(sc))
      ? 280 : Math.round(clampNumber(sc, 1, 2000));
    out.rankEstimate = src.rankEstimate == null ? '' : String(src.rankEstimate).replace(/[^0-9]/g, '').slice(0, 4);

    var maxG = out.gradeSystem;
    out.subjects = (Array.isArray(src.subjects) ? src.subjects : []).reduce(function (acc, s) {
      if (!s || typeof s !== 'object') return acc;
      var name = asString(s.name, 30).trim();
      if (!name) return acc;
      var rawScore = (s.rawScore === null || s.rawScore === undefined || s.rawScore === '') ? null : Number(s.rawScore);
      acc.push({
        id: asString(s.id, 40) || makeId('s'),
        name: name,
        semester: String(s.semester) === '2' ? '2' : '1',
        credits: roundTo(clampNumber(s.credits, 0.5, 20), 2),
        grade: Math.round(clampNumber(s.grade, 1, maxG)),
        rawScore: (rawScore !== null && isFinite(rawScore)) ? roundTo(clampNumber(rawScore, 0, 100), 2) : null
      });
      return acc;
    }, []);

    out.tasks = (Array.isArray(src.tasks) ? src.tasks : []).reduce(function (acc, t) {
      if (!t || typeof t !== 'object') return acc;
      var title = asString(t.title, 60).trim();
      var due = parseDateKey(t.dueDate) ? String(t.dueDate) : '';
      if (!title || !due) return acc;
      acc.push({
        id: asString(t.id, 40) || makeId('t'),
        title: title,
        subject: asString(t.subject, 20).trim(),
        dueDate: due,
        type: TASK_TYPES[t.type] ? t.type : 'etc',
        priority: PRIORITIES[t.priority] ? t.priority : 'mid',
        memo: asString(t.memo, 120).trim(),
        done: !!t.done,
        createdAt: isFinite(Number(t.createdAt)) ? Number(t.createdAt) : Date.now()
      });
      return acc;
    }, []);

    out.records = (Array.isArray(src.records) ? src.records : []).reduce(function (acc, r) {
      if (!r || typeof r !== 'object') return acc;
      var content = asString(r.content, 20000);
      var title = asString(r.title, 50).trim();
      if (!title && !content.trim()) return acc;
      acc.push({
        id: asString(r.id, 40) || makeId('r'),
        date: parseDateKey(r.date) ? String(r.date) : todayKey(),
        category: asString(r.category, 30) || '기타',
        subject: asString(r.subject, 30).trim(),
        title: title || '제목 없는 활동',
        content: content,
        limit: Math.round(clampNumber(r.limit, 30, 10000)),
        createdAt: isFinite(Number(r.createdAt)) ? Number(r.createdAt) : Date.now()
      });
      return acc;
    }, []);

    out.recordDraft = asString(src.recordDraft, 20000);
    out.recordPreset = RECORD_PRESETS.some(function (p) { return p.key === src.recordPreset; }) ? src.recordPreset : 'autonomy';
    out.recordCustomLimit = (src.recordCustomLimit === undefined || src.recordCustomLimit === null || !isFinite(Number(src.recordCustomLimit)))
      ? 1500 : Math.round(clampNumber(src.recordCustomLimit, 30, 10000));
    out.recordNewline = Number(src.recordNewline) === 1 ? 1 : 2;

    out.sessions = (Array.isArray(src.sessions) ? src.sessions : []).reduce(function (acc, s) {
      if (!s || typeof s !== 'object') return acc;
      var sec = Number(s.seconds);
      if (!isFinite(sec) || sec <= 0) return acc;
      acc.push({
        id: asString(s.id, 40) || makeId('x'),
        subject: asString(s.subject, 20).trim() || '기타',
        seconds: Math.round(clampNumber(sec, 1, 86400)),
        startedAt: isFinite(Number(s.startedAt)) ? Number(s.startedAt) : Date.now() - Math.round(sec) * 1000,
        endedAt: isFinite(Number(s.endedAt)) ? Number(s.endedAt) : Date.now(),
        mode: asString(s.mode, 40)
      });
      return acc;
    }, []);

    var t = (src.timer && typeof src.timer === 'object') ? src.timer : {};
    var presetOk = ['25/5', '50/10', '15/3', 'custom'].indexOf(t.preset) !== -1;
    var cf = Number(t.customFocus);
    var cb = Number(t.customBreak);
    out.timer = {
      preset: presetOk ? t.preset : '25/5',
      customFocus: (t.customFocus === undefined || t.customFocus === null || t.customFocus === '' || !isFinite(cf)) ? 30 : Math.round(clampNumber(cf, 1, 180)),
      customBreak: (t.customBreak === undefined || t.customBreak === null || t.customBreak === '' || !isFinite(cb)) ? 10 : Math.round(clampNumber(cb, 1, 60)),
      subject: SUBJECT_OPTIONS.indexOf(t.subject) !== -1 ? t.subject : '국어',
      customSubject: asString(t.customSubject, 20),
      sound: t.sound !== false
    };
    return out;
  }

  function buildBackup(stateObj, now) {
    return {
      app: APP_ID,
      version: 1,
      exportedAt: new Date(now || Date.now()).toISOString(),
      data: stateObj
    };
  }

  var publicApi = {
    version: APP_VERSION,
    weightedAverage: weightedAverage,
    gradeCutoffs: gradeCutoffs,
    gradeForRank: gradeForRank,
    neisBytes: neisBytes,
    daysUntil: daysUntil,
    ddayLabel: ddayLabel,
    ddayTone: ddayTone,
    addDays: addDays,
    formatKoreanDate: formatKoreanDate,
    formatDateKey: formatDateKey,
    parseDateKey: parseDateKey,
    weekRange: weekRange,
    weekStats: weekStats,
    analyzeStyle: analyzeStyle,
    formatClock: formatClock,
    formatDuration: formatDuration,
    buildBackup: buildBackup,
    sanitizeState: sanitizeState,
    defaultState: defaultState
  };

  if (typeof window !== 'undefined') window.ClassMateToolkit = publicApi;
  if (typeof document === 'undefined') return;

  /* ============================================================
   *  DOM 이하 (브라우저 전용)
   * ============================================================ */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var BASE_TITLE = document.title;

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(n) {
    var x = Number(n);
    if (!isFinite(x)) x = 0;
    return x.toLocaleString('ko-KR');
  }

  var state = null;

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return sanitizeState(JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      showToast('브라우저 저장 공간에 저장하지 못했습니다.');
    }
  }

  /* ---------- 토스트 ---------- */
  var toastTimer = null;
  function showToast(message) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = message;
    t.hidden = false;
    void t.offsetWidth;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () { if (!t.classList.contains('show')) t.hidden = true; }, 220);
    }, 2400);
  }

  /* ---------- 확인 모달 ---------- */
  var confirmResolver = null;
  function askConfirm(message, okLabel) {
    return new Promise(function (resolve) {
      confirmResolver = resolve;
      $('#confirmMessage').textContent = message;
      $('#confirmOk').textContent = okLabel || '확인';
      $('#confirmModal').hidden = false;
      setTimeout(function () { $('#confirmOk').focus(); }, 0);
    });
  }
  function settleConfirm(result) {
    $('#confirmModal').hidden = true;
    var r = confirmResolver;
    confirmResolver = null;
    if (r) r(result);
  }

  /* ---------- 테마 ---------- */
  function applyTheme(theme, save) {
    var t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    $('#themeIcon').textContent = t === 'dark' ? '☀️' : '🌙';
    $('#themeToggle').setAttribute('aria-label', t === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0b1220' : '#f2f6fb');
    if (save) {
      try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    }
  }

  /* ---------- 탭 ---------- */
  function activateTab(name, updateHash) {
    if (['grades', 'tasks', 'record', 'timer'].indexOf(name) === -1) name = 'grades';
    $$('.tab').forEach(function (btn) {
      var on = btn.dataset.tab === name;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
    });
    $$('.panel').forEach(function (panel) {
      var on = panel.id === 'panel-' + name;
      panel.hidden = !on;
      panel.classList.toggle('active', on);
    });
    if (updateHash !== false) {
      try { history.replaceState(null, '', '#' + name); } catch (e) {}
    }
  }

  /* ============================================================
   *  1. 내신 계산기
   * ============================================================ */
  var editingSubjectId = null;

  function maxGrade() {
    return state.gradeSystem === 9 ? 9 : 5;
  }

  function systemHintText() {
    return state.gradeSystem === 9
      ? '9등급제 · 1등급 4% · 2등급 11% · 3등급 23% · 4등급 40% · 5등급 60% · 6등급 77% · 7등급 89% · 8등급 96% · 9등급 100%'
      : '5등급제 · 1등급 10% · 2등급 34% · 3등급 66% · 4등급 90% · 5등급 100% (2025년 입학 고1부터 적용)';
  }

  function renderGradeSystem() {
    $$('.seg-btn[data-system]').forEach(function (b) {
      var on = Number(b.dataset.system) === state.gradeSystem;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('#systemHint').textContent = systemHintText();
    var sel = $('#subjectGrade');
    var current = sel.value ? Number(sel.value) : 1;
    var html = '';
    for (var g = 1; g <= maxGrade(); g++) html += '<option value="' + g + '">' + g + '등급</option>';
    sel.innerHTML = html;
    sel.value = String(Math.min(maxGrade(), Math.max(1, current || 1)));
  }

  function renderGradeSummary() {
    var res = weightedAverage(state.subjects);
    $('#weightedAvg').textContent = res.average === null ? '–' : res.average.toFixed(2);
    $('#totalCredits').textContent = fmtNum(res.totalCredits) + '단위';
    $('#subjectCount').textContent = res.count + '과목';

    var max = maxGrade();
    var counts = {};
    for (var g = 1; g <= max; g++) counts[g] = 0;
    state.subjects.forEach(function (s) {
      var gg = Math.min(max, Math.max(1, Math.round(Number(s.grade))));
      if (counts[gg] !== undefined) counts[gg]++;
    });
    var peak = 1;
    for (var k = 1; k <= max; k++) peak = Math.max(peak, counts[k]);
    var html = '';
    for (var i = 1; i <= max; i++) {
      var c = counts[i];
      var h = c === 0 ? 0 : Math.max(8, Math.round((c / peak) * 100));
      html += '<div class="bar-col gp-' + i + (c === 0 ? ' is-zero' : '') + '">' +
        '<span class="bar-count">' + (c || '') + '</span>' +
        '<div class="bar-track"><div class="bar-fill" style="height:' + h + '%"></div></div>' +
        '<span class="bar-label">' + i + '등급</span></div>';
    }
    $('#gradeChart').innerHTML = html;
  }

  function renderSubjects() {
    var max = maxGrade();
    var list = state.subjects.slice().sort(function (a, b) {
      if (a.semester !== b.semester) return a.semester < b.semester ? -1 : 1;
      return 0;
    });
    $('#subjectTbody').innerHTML = list.map(function (s) {
      var g = Math.min(max, Math.max(1, Math.round(Number(s.grade))));
      return '<tr>' +
        '<td class="subject-name">' + esc(s.name) + '</td>' +
        '<td>' + (s.semester === '2' ? '2학기' : '1학기') + '</td>' +
        '<td class="num">' + esc(fmtNum(s.credits)) + '</td>' +
        '<td><span class="grade-pill gp-' + g + '">' + g + '등급</span></td>' +
        '<td class="num">' + (s.rawScore === null ? '–' : esc(fmtNum(s.rawScore))) + '</td>' +
        '<td class="actions-col"><span class="row-actions">' +
        '<button type="button" class="row-btn" data-subject-action="edit" data-id="' + esc(s.id) + '">수정</button>' +
        '<button type="button" class="row-btn danger" data-subject-action="delete" data-id="' + esc(s.id) + '">삭제</button>' +
        '</span></td></tr>';
    }).join('');
    $('#subjectTableWrap').hidden = state.subjects.length === 0;
    $('#subjectEmpty').hidden = state.subjects.length !== 0;
    renderGradeSummary();
  }

  function resetSubjectForm() {
    editingSubjectId = null;
    $('#subjectForm').reset();
    $('#subjectCredits').value = '3';
    $('#subjectSemester').value = '1';
    renderGradeSystem();
    $('#subjectFormTitle').textContent = '과목 추가';
    $('#subjectSubmit').textContent = '과목 추가';
    $('#subjectCancel').hidden = true;
  }

  function renderCutoffs() {
    var n = Math.round(clampNumber(state.studentCount, 1, 2000));
    var cuts = gradeCutoffs(n, state.gradeSystem);
    var estimate = state.rankEstimate === '' ? null : Math.round(Number(state.rankEstimate));
    var myGrade = (estimate !== null && isFinite(estimate)) ? gradeForRank(estimate, n, state.gradeSystem) : null;

    $('#cutoffGrid').innerHTML = cuts.map(function (c) {
      return '<div class="cut-card gp-' + c.grade + (myGrade === c.grade ? ' mine' : '') + '">' +
        '<span class="cut-grade">' + c.grade + '등급</span>' +
        '<span class="cut-range">' + (c.count === 0 ? '–' : c.from + ' ~ ' + c.to + '등') + '</span>' +
        '<span class="cut-count">' + (c.count === 0 ? '해당 없음' : c.count + '명') + '</span>' +
        '<span class="cut-pct">상위 ' + c.cumulativePercent + '%까지</span>' +
        '</div>';
    }).join('');

    var resultEl = $('#rankResult');
    if (state.rankEstimate === '') {
      resultEl.innerHTML = '<span>예상 등수를 입력하면 예상 등급을 알려드려요.</span>';
    } else if (myGrade === null) {
      resultEl.innerHTML = '<span>1~' + n + ' 사이의 등수를 입력해 주세요.</span>';
    } else {
      resultEl.innerHTML = '<span>' + esc(estimate) + '등 →</span> <span class="grade-pill gp-' + myGrade + '">예상 ' + myGrade + '등급</span>';
    }
  }

  function bindGrades() {
    $('#subjectForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('#subjectName').value.trim();
      var semester = $('#subjectSemester').value === '2' ? '2' : '1';
      var credits = Number($('#subjectCredits').value);
      var grade = Number($('#subjectGrade').value);
      var rawVal = $('#subjectRaw').value.trim();

      if (!name) { showToast('과목명을 입력해 주세요.'); $('#subjectName').focus(); return; }
      if (!isFinite(credits) || credits < 0.5 || credits > 20) { showToast('단위수는 0.5~20 사이로 입력해 주세요.'); $('#subjectCredits').focus(); return; }
      if (!isFinite(grade) || grade < 1 || grade > maxGrade()) { showToast('등급은 1~' + maxGrade() + ' 사이로 선택해 주세요.'); return; }
      var rawScore = null;
      if (rawVal !== '') {
        var rv = Number(rawVal);
        if (!isFinite(rv) || rv < 0 || rv > 100) { showToast('원점수는 0~100 사이로 입력해 주세요.'); $('#subjectRaw').focus(); return; }
        rawScore = roundTo(rv, 2);
      }

      if (editingSubjectId) {
        var target = state.subjects.find(function (s) { return s.id === editingSubjectId; });
        if (target) {
          target.name = name;
          target.semester = semester;
          target.credits = roundTo(credits, 2);
          target.grade = Math.round(grade);
          target.rawScore = rawScore;
        }
        showToast('과목을 수정했습니다.');
      } else {
        state.subjects.push({
          id: makeId('s'),
          name: name,
          semester: semester,
          credits: roundTo(credits, 2),
          grade: Math.round(grade),
          rawScore: rawScore
        });
        showToast('과목을 추가했습니다.');
      }
      persist();
      resetSubjectForm();
      renderSubjects();
    });

    $('#subjectCancel').addEventListener('click', function () {
      resetSubjectForm();
    });

    $$('.seg-btn[data-system]').forEach(function (b) {
      b.addEventListener('click', function () {
        var next = Number(b.dataset.system) === 9 ? 9 : 5;
        if (next === state.gradeSystem) return;
        state.gradeSystem = next;
        var clamped = 0;
        state.subjects.forEach(function (s) {
          if (s.grade > next) { s.grade = next; clamped++; }
        });
        persist();
        resetSubjectForm();
        renderSubjects();
        renderCutoffs();
        showToast(clamped > 0
          ? '등급제를 변경하고, 5등급을 초과한 과목 ' + clamped + '개의 등급을 조정했습니다.'
          : (next === 9 ? '9등급제로 전환했습니다.' : '5등급제로 전환했습니다.'));
      });
    });

    $('#subjectTbody').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-subject-action]');
      if (!btn) return;
      var id = btn.dataset.id;
      var subj = state.subjects.find(function (s) { return s.id === id; });
      if (!subj) return;
      if (btn.dataset.subjectAction === 'edit') {
        editingSubjectId = id;
        renderGradeSystem();
        $('#subjectName').value = subj.name;
        $('#subjectSemester').value = subj.semester;
        $('#subjectCredits').value = subj.credits;
        $('#subjectGrade').value = String(Math.min(maxGrade(), subj.grade));
        $('#subjectRaw').value = subj.rawScore === null ? '' : subj.rawScore;
        $('#subjectFormTitle').textContent = '과목 수정';
        $('#subjectSubmit').textContent = '수정 저장';
        $('#subjectCancel').hidden = false;
        $('#subjectForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
        $('#subjectName').focus({ preventScroll: true });
      } else if (btn.dataset.subjectAction === 'delete') {
        state.subjects = state.subjects.filter(function (s) { return s.id !== id; });
        if (editingSubjectId === id) resetSubjectForm();
        persist();
        renderSubjects();
        showToast("'" + subj.name + "' 과목을 삭제했습니다.");
      }
    });

    $('#loadSampleGrades').addEventListener('click', function () {
      var apply = function () {
        state.subjects = SAMPLE_SUBJECTS.map(function (s) {
          return {
            id: makeId('s'),
            name: s.name,
            semester: s.semester,
            credits: s.credits,
            grade: Math.min(maxGrade(), s.grade),
            rawScore: s.rawScore
          };
        });
        persist();
        resetSubjectForm();
        renderSubjects();
        showToast('예시 과목 8개를 불러왔습니다.');
      };
      if (state.subjects.length === 0) { apply(); return; }
      askConfirm('현재 과목 목록을 예시 과목으로 덮어쓸까요?', '불러오기').then(function (ok) { if (ok) apply(); });
    });

    $('#clearGrades').addEventListener('click', function () {
      if (state.subjects.length === 0) { showToast('비울 과목이 없습니다.'); return; }
      askConfirm('등록한 과목 ' + state.subjects.length + '개를 모두 삭제할까요?', '전체 비우기').then(function (ok) {
        if (!ok) return;
        state.subjects = [];
        persist();
        resetSubjectForm();
        renderSubjects();
        showToast('과목 목록을 비웠습니다.');
      });
    });

    $('#studentCount').addEventListener('input', function () {
      var v = this.value.trim();
      state.studentCount = v === '' ? 280 : Math.round(clampNumber(v, 1, 2000));
      persist();
      renderCutoffs();
    });
    $('#studentCount').addEventListener('blur', function () {
      this.value = state.studentCount;
    });

    $('#rankEstimate').addEventListener('input', function () {
      var cleaned = this.value.replace(/[^0-9]/g, '').slice(0, 4);
      if (this.value !== cleaned) this.value = cleaned;
      state.rankEstimate = cleaned;
      persist();
      renderCutoffs();
    });
  }

  /* ============================================================
   *  2. D-Day 플래너
   * ============================================================ */
  var editingTaskId = null;
  var taskStatusFilter = 'all';
  var taskTypeFilter = 'all';

  function renderTaskProgress() {
    var total = state.tasks.length;
    var done = state.tasks.filter(function (t) { return t.done; }).length;
    var pct = total === 0 ? 0 : Math.round((done / total) * 100);
    $('#taskProgressText').textContent = done + ' / ' + total + ' 완료 · ' + pct + '%';
    $('#taskProgressBar').style.width = pct + '%';
  }

  function renderTasks() {
    var today = todayKey();
    $$('.seg-btn[data-status]').forEach(function (b) {
      var on = b.dataset.status === taskStatusFilter;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('#taskTypeFilter').value = taskTypeFilter;

    var prioRank = { high: 0, mid: 1, low: 2 };
    var list = state.tasks.filter(function (t) {
      if (taskStatusFilter === 'open' && t.done) return false;
      if (taskStatusFilter === 'done' && !t.done) return false;
      if (taskTypeFilter !== 'all' && t.type !== taskTypeFilter) return false;
      return true;
    });
    list.sort(function (a, b) {
      if (a.done !== b.done) return a.done ? 1 : -1;
      var da = daysUntil(a.dueDate, today);
      var db = daysUntil(b.dueDate, today);
      if (da === null) da = 99999;
      if (db === null) db = 99999;
      if (da !== db) return da - db;
      if (prioRank[a.priority] !== prioRank[b.priority]) return prioRank[a.priority] - prioRank[b.priority];
      return (a.createdAt || 0) - (b.createdAt || 0);
    });

    $('#taskList').innerHTML = list.map(function (t) {
      var days = daysUntil(t.dueDate, today);
      var tone = ddayTone(days, t.done);
      var label = ddayLabel(days, t.done);
      return '<article class="task-item priority-' + esc(t.priority) + (t.done ? ' done' : '') + '">' +
        '<label class="task-check" aria-label="' + esc(t.title) + ' 완료 표시">' +
          '<input type="checkbox" data-task-toggle="' + esc(t.id) + '"' + (t.done ? ' checked' : '') + '>' +
        '</label>' +
        '<div class="task-main">' +
          '<div class="task-title-row">' +
            '<strong class="task-title">' + esc(t.title) + '</strong>' +
            '<span class="tag type-' + esc(t.type) + '">' + esc(TASK_TYPES[t.type] || '기타') + '</span>' +
            '<span class="tag prio-' + esc(t.priority) + '">중요도 ' + esc(PRIORITIES[t.priority] || '중') + '</span>' +
          '</div>' +
          '<div class="task-meta">' +
            (t.subject ? '<span>📚 ' + esc(t.subject) + '</span>' : '') +
            '<span>🗓 ' + esc(formatKoreanDate(t.dueDate)) + '</span>' +
            (t.memo ? '<span class="memo">' + esc(t.memo) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="task-side">' +
          '<span class="dday-badge tone-' + tone + '">' + esc(label) + '</span>' +
          '<span class="row-actions">' +
            '<button type="button" class="row-btn" data-task-action="edit" data-id="' + esc(t.id) + '">수정</button>' +
            '<button type="button" class="row-btn danger" data-task-action="delete" data-id="' + esc(t.id) + '">삭제</button>' +
          '</span>' +
        '</div>' +
      '</article>';
    }).join('');

    var emptyEl = $('#taskEmpty');
    if (list.length === 0) {
      emptyEl.hidden = false;
      emptyEl.innerHTML = state.tasks.length > 0
        ? '현재 필터에 맞는 일정이 없습니다.'
        : '등록된 일정이 없습니다. 일정을 추가하거나 <strong>예시 일정 불러오기</strong>로 먼저 체험해 보세요.';
    } else {
      emptyEl.hidden = true;
    }
    renderTaskProgress();
  }

  function resetTaskForm() {
    editingTaskId = null;
    $('#taskForm').reset();
    $('#taskFormTitle').textContent = '일정 추가';
    $('#taskSubmit').textContent = '일정 추가';
    $('#taskCancel').hidden = true;
  }

  function buildSampleTasks() {
    var today = todayKey();
    var now = Date.now();
    return [
      { title: '국어 독서 토론 준비', subject: '국어', dueDate: addDays(today, 1), type: 'perform', priority: 'mid', memo: '지문 3개 읽고 입장 정리', done: false },
      { title: '수학 수행평가 보고서 제출', subject: '수학', dueDate: addDays(today, 2), type: 'perform', priority: 'high', memo: '단원별 문제 풀이 + 오답 정리', done: false },
      { title: '영어 단어 시험', subject: '영어', dueDate: addDays(today, 4), type: 'exam', priority: 'mid', memo: '3과~4과 어휘 120개', done: false },
      { title: '통합과학 탐구 보고서', subject: '과학', dueDate: addDays(today, 9), type: 'task', priority: 'high', memo: '모둠별 실험 정리 및 발표 자료', done: false },
      { title: '한국사 기말고사', subject: '한국사', dueDate: addDays(today, 14), type: 'exam', priority: 'low', memo: '1~4단원 범위', done: false },
      { title: '정보 수행평가 코드 제출', subject: '정보', dueDate: addDays(today, -2), type: 'perform', priority: 'mid', memo: '파이썬 미니 프로젝트', done: true }
    ].map(function (t) {
      t.id = makeId('t');
      t.createdAt = now;
      return t;
    });
  }

  function bindTasks() {
    $('#taskForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var title = $('#taskTitle').value.trim();
      var subject = $('#taskSubject').value.trim();
      var due = $('#taskDue').value;
      var type = TASK_TYPES[$('#taskType').value] ? $('#taskType').value : 'etc';
      var priority = PRIORITIES[$('#taskPriority').value] ? $('#taskPriority').value : 'mid';
      var memo = $('#taskMemo').value.trim();

      if (!title) { showToast('제목을 입력해 주세요.'); $('#taskTitle').focus(); return; }
      if (!parseDateKey(due)) { showToast('마감일을 선택해 주세요.'); $('#taskDue').focus(); return; }

      if (editingTaskId) {
        var target = state.tasks.find(function (t) { return t.id === editingTaskId; });
        if (target) {
          target.title = title;
          target.subject = subject;
          target.dueDate = due;
          target.type = type;
          target.priority = priority;
          target.memo = memo;
        }
        showToast('일정을 수정했습니다.');
      } else {
        state.tasks.push({
          id: makeId('t'),
          title: title,
          subject: subject,
          dueDate: due,
          type: type,
          priority: priority,
          memo: memo,
          done: false,
          createdAt: Date.now()
        });
        showToast('일정을 추가했습니다.');
      }
      persist();
      resetTaskForm();
      renderTasks();
    });

    $('#taskCancel').addEventListener('click', function () { resetTaskForm(); });

    $('#taskList').addEventListener('change', function (e) {
      var cb = e.target.closest('input[data-task-toggle]');
      if (!cb) return;
      var t = state.tasks.find(function (x) { return x.id === cb.dataset.taskToggle; });
      if (!t) return;
      t.done = cb.checked;
      persist();
      renderTasks();
      showToast(t.done ? "'" + t.title + "' 완료!" : "'" + t.title + "' 다시 진행 중");
    });

    $('#taskList').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-task-action]');
      if (!btn) return;
      var id = btn.dataset.id;
      var task = state.tasks.find(function (t) { return t.id === id; });
      if (!task) return;
      if (btn.dataset.taskAction === 'edit') {
        editingTaskId = id;
        $('#taskTitle').value = task.title;
        $('#taskSubject').value = task.subject;
        $('#taskDue').value = task.dueDate;
        $('#taskType').value = task.type;
        $('#taskPriority').value = task.priority;
        $('#taskMemo').value = task.memo;
        $('#taskFormTitle').textContent = '일정 수정';
        $('#taskSubmit').textContent = '수정 저장';
        $('#taskCancel').hidden = false;
        $('#taskForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
        $('#taskTitle').focus({ preventScroll: true });
      } else if (btn.dataset.taskAction === 'delete') {
        state.tasks = state.tasks.filter(function (t) { return t.id !== id; });
        if (editingTaskId === id) resetTaskForm();
        persist();
        renderTasks();
        showToast("'" + task.title + "' 일정을 삭제했습니다.");
      }
    });

    $$('.seg-btn[data-status]').forEach(function (b) {
      b.addEventListener('click', function () {
        taskStatusFilter = b.dataset.status;
        renderTasks();
      });
    });

    $('#taskTypeFilter').addEventListener('change', function () {
      taskTypeFilter = this.value;
      renderTasks();
    });

    $('#loadSampleTasks').addEventListener('click', function () {
      var apply = function () {
        state.tasks = buildSampleTasks();
        persist();
        resetTaskForm();
        renderTasks();
        showToast('예시 일정 6개를 불러왔습니다.');
      };
      if (state.tasks.length === 0) { apply(); return; }
      askConfirm('현재 일정을 예시 일정으로 덮어쓸까요?', '불러오기').then(function (ok) { if (ok) apply(); });
    });

    $('#clearTasks').addEventListener('click', function () {
      if (state.tasks.length === 0) { showToast('삭제할 일정이 없습니다.'); return; }
      askConfirm('등록한 일정 ' + state.tasks.length + '개를 모두 삭제할까요?', '전체 삭제').then(function (ok) {
        if (!ok) return;
        state.tasks = [];
        persist();
        resetTaskForm();
        renderTasks();
        showToast('일정을 모두 삭제했습니다.');
      });
    });
  }

  /* ============================================================
   *  3. 생기부 NEIS 바이트 계산기 & 활동 기록장
   * ============================================================ */
  function getRecordPreset() {
    return RECORD_PRESETS.find(function (p) { return p.key === state.recordPreset; }) || RECORD_PRESETS[0];
  }

  function recordLimit() {
    var p = getRecordPreset();
    if (p.key === 'custom') return Math.round(clampNumber(state.recordCustomLimit, 30, 10000));
    return p.limit;
  }

  function renderPresetChips() {
    $('#presetChips').innerHTML = RECORD_PRESETS.map(function (p) {
      var sub = p.key === 'custom' ? '' : ' <small>' + fmtNum(p.limit) + 'B</small>';
      return '<button type="button" class="chip' + (state.recordPreset === p.key ? ' active' : '') + '" data-preset="' + p.key + '">' + esc(p.label) + sub + '</button>';
    }).join('');
    $('#customLimitRow').hidden = state.recordPreset !== 'custom';
    if (document.activeElement !== $('#customLimit')) $('#customLimit').value = state.recordCustomLimit;
    $('#newlineMode').value = String(state.recordNewline);
  }

  function updateRecordMeter() {
    var text = $('#recordEditor').value;
    var stats = neisBytes(text, state.recordNewline);
    var limit = recordLimit();
    var pct = limit > 0 ? (stats.bytes / limit) * 100 : 0;

    var fill = $('#byteMeterFill');
    fill.style.width = Math.min(100, pct) + '%';
    fill.classList.remove('ok', 'warn', 'over');
    fill.classList.add(pct > 100 ? 'over' : (pct >= 80 ? 'warn' : 'ok'));

    var countEl = $('#meterCount');
    countEl.textContent = fmtNum(stats.bytes) + ' / ' + fmtNum(limit) + ' B (' + Math.round(pct) + '%)';
    countEl.classList.remove('warn', 'over');
    if (pct > 100) countEl.classList.add('over');
    else if (pct >= 80) countEl.classList.add('warn');

    var preset = getRecordPreset();
    var label = preset.key === 'custom' ? '직접 입력' : preset.label + (preset.chars ? ' (' + preset.chars + '자 기준)' : '');
    $('#meterLabel').textContent = label + ' · ' + fmtNum(limit) + ' B 한도';

    var rem = $('#bytesRemaining');
    if (stats.bytes > limit) {
      rem.textContent = fmtNum(stats.bytes - limit) + ' B 초과';
      rem.classList.add('over');
    } else {
      rem.textContent = fmtNum(limit - stats.bytes) + ' B 남음';
      rem.classList.remove('over');
    }
    $('#charCount').textContent = fmtNum(stats.chars) + '자';
    $('#charNoSpace').textContent = fmtNum(stats.charsNoSpace) + '자';
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function renderRecords() {
    var list = state.records.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    $('#recordCount').textContent = String(state.records.length);
    $('#recordEmpty').hidden = state.records.length !== 0;
    $('#recordList').innerHTML = list.map(function (r) {
      var stats = neisBytes(r.content, 2);
      var over = stats.bytes > r.limit;
      var excerpt = r.content.replace(/\s+/g, ' ').trim();
      if (excerpt.length > 110) excerpt = excerpt.slice(0, 110) + '…';
      return '<article class="record-card">' +
        '<div class="record-head">' +
          '<span class="tag">' + esc(r.category) + '</span>' +
          '<span>' + esc(formatKoreanDate(r.date)) + '</span>' +
          '<span class="record-bytes' + (over ? ' over' : '') + '">' + fmtNum(stats.bytes) + ' / ' + fmtNum(r.limit) + ' B</span>' +
        '</div>' +
        '<h3 class="record-title">' + esc(r.title) + '</h3>' +
        (r.subject ? '<p class="record-subject">' + esc(r.subject) + '</p>' : '') +
        '<p class="record-excerpt">' + esc(excerpt) + '</p>' +
        '<div class="record-actions">' +
          '<button type="button" class="row-btn" data-record-action="load" data-id="' + esc(r.id) + '">불러오기</button>' +
          '<button type="button" class="row-btn" data-record-action="copy" data-id="' + esc(r.id) + '">복사</button>' +
          '<button type="button" class="row-btn danger" data-record-action="delete" data-id="' + esc(r.id) + '">삭제</button>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function bindRecord() {
    $('#presetChips').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-preset]');
      if (!btn) return;
      state.recordPreset = btn.dataset.preset;
      persist();
      renderPresetChips();
      updateRecordMeter();
    });

    $('#customLimit').addEventListener('input', function () {
      var v = Number(this.value);
      if (!isFinite(v)) return;
      state.recordCustomLimit = Math.round(clampNumber(v, 30, 10000));
      persist();
      updateRecordMeter();
    });
    $('#customLimit').addEventListener('change', function () {
      this.value = state.recordCustomLimit;
      renderPresetChips();
    });

    $('#recordEditor').addEventListener('input', function () {
      state.recordDraft = this.value;
      persist();
      updateRecordMeter();
    });

    $('#newlineMode').addEventListener('change', function () {
      state.recordNewline = Number(this.value) === 1 ? 1 : 2;
      persist();
      updateRecordMeter();
    });

    $('#copyRecordBtn').addEventListener('click', function () {
      var text = $('#recordEditor').value;
      if (!text.trim()) { showToast('복사할 내용이 없습니다.'); return; }
      copyToClipboard(text).then(function (ok) {
        showToast(ok === false ? '복사하지 못했습니다. 직접 선택해 복사해 주세요.' : '활동 내용을 복사했습니다.');
      }, function () {
        showToast('복사하지 못했습니다. 직접 선택해 복사해 주세요.');
      });
    });

    $('#checkStyleBtn').addEventListener('click', function () {
      var tips = analyzeStyle($('#recordEditor').value);
      var icons = { warn: '⚠️', tip: '💡', ok: '✅' };
      $('#styleTips').innerHTML = tips.map(function (t) {
        return '<li class="tip-' + t.level + '"><span class="tip-ico" aria-hidden="true">' + (icons[t.level] || '💡') + '</span><span>' + esc(t.text) + '</span></li>';
      }).join('');
    });

    $('#recordForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var date = $('#recordDate').value;
      var category = $('#recordCategory').value;
      var subject = $('#recordSubject').value.trim();
      var title = $('#recordTitle').value.trim();
      var content = $('#recordEditor').value;

      if (!parseDateKey(date)) { showToast('날짜를 선택해 주세요.'); $('#recordDate').focus(); return; }
      if (!title) { showToast('제목을 입력해 주세요.'); $('#recordTitle').focus(); return; }
      if (!content.trim()) { showToast('편집기에 활동 내용을 먼저 작성해 주세요.'); $('#recordEditor').focus(); return; }

      var stats = neisBytes(content, 2);
      state.records.push({
        id: makeId('r'),
        date: date,
        category: category,
        subject: subject,
        title: title,
        content: content,
        limit: recordLimit(),
        createdAt: Date.now()
      });
      persist();
      renderRecords();
      $('#recordTitle').value = '';
      $('#recordSubject').value = '';
      showToast('활동 카드를 저장했습니다. (' + fmtNum(stats.bytes) + ' B)');
    });

    $('#recordList').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-record-action]');
      if (!btn) return;
      var id = btn.dataset.id;
      var rec = state.records.find(function (r) { return r.id === id; });
      if (!rec) return;
      var action = btn.dataset.recordAction;

      if (action === 'load') {
        $('#recordEditor').value = rec.content;
        state.recordDraft = rec.content;
        state.recordPreset = RECORD_CATEGORY_TO_PRESET[rec.category] || 'custom';
        if (state.recordPreset === 'custom') state.recordCustomLimit = rec.limit;
        $('#recordDate').value = rec.date;
        $('#recordCategory').value = rec.category;
        $('#recordSubject').value = rec.subject;
        $('#recordTitle').value = rec.title;
        persist();
        renderPresetChips();
        updateRecordMeter();
        $('#recordEditor').scrollIntoView({ behavior: 'smooth', block: 'center' });
        $('#recordEditor').focus({ preventScroll: true });
        showToast("'" + rec.title + "' 카드를 편집기로 불러왔습니다.");
      } else if (action === 'copy') {
        copyToClipboard(rec.content).then(function (ok) {
          showToast(ok === false ? '복사하지 못했습니다.' : "'" + rec.title + "' 내용을 복사했습니다.");
        }, function () { showToast('복사하지 못했습니다.'); });
      } else if (action === 'delete') {
        askConfirm("'" + rec.title + "' 활동 카드를 삭제할까요?", '삭제').then(function (ok) {
          if (!ok) return;
          state.records = state.records.filter(function (r) { return r.id !== id; });
          persist();
          renderRecords();
          showToast('활동 카드를 삭제했습니다.');
        });
      }
    });

    $('#clearRecords').addEventListener('click', function () {
      if (state.records.length === 0) { showToast('삭제할 활동 카드가 없습니다.'); return; }
      askConfirm('저장된 활동 카드 ' + state.records.length + '개를 모두 삭제할까요?', '전체 삭제').then(function (ok) {
        if (!ok) return;
        state.records = [];
        persist();
        renderRecords();
        showToast('활동 카드를 모두 삭제했습니다.');
      });
    });
  }

  /* ============================================================
   *  4. 순공 타이머
   * ============================================================ */
  var timerState = {
    phase: 'focus',
    running: false,
    remainingMs: 0,
    totalMs: 0,
    endAt: 0,
    accumFocusMs: 0,
    runSince: 0,
    sessionStartMs: 0,
    intervalId: 0
  };
  var audioCtx = null;

  function timerConfig() {
    var t = state.timer;
    if (t.preset === 'custom') {
      return {
        preset: 'custom',
        focus: Math.round(clampNumber(t.customFocus, 1, 180)),
        rest: Math.round(clampNumber(t.customBreak, 1, 60))
      };
    }
    var p = TIMER_PRESETS.find(function (x) { return x.key === t.preset; }) || TIMER_PRESETS[0];
    return { preset: p.key, focus: p.focus, rest: p.rest };
  }

  function currentSubjectLabel() {
    var t = state.timer;
    if (t.subject === '기타') {
      var c = (t.customSubject || '').trim();
      return c || '기타';
    }
    return t.subject;
  }

  function renderTimerPresets() {
    $('#timerPresets').innerHTML = TIMER_PRESETS.map(function (p) {
      var titleAttr = p.key === 'custom' ? '직접 설정' : (p.focus + '분 집중 · ' + p.rest + '분 휴식');
      return '<button type="button" class="chip' + (state.timer.preset === p.key ? ' active' : '') + '" data-timer-preset="' + p.key + '" title="' + titleAttr + '" aria-label="' + titleAttr + '">' + (p.key === 'custom' ? '직접 설정' : p.key) + '</button>';
    }).join('');
    $('#customTimerRow').hidden = state.timer.preset !== 'custom';
    if (document.activeElement !== $('#customFocus')) $('#customFocus').value = state.timer.customFocus;
    if (document.activeElement !== $('#customBreak')) $('#customBreak').value = state.timer.customBreak;
  }

  function renderSubjectChips() {
    $('#subjectChips').innerHTML = SUBJECT_OPTIONS.map(function (s) {
      return '<button type="button" class="chip' + (state.timer.subject === s ? ' active' : '') + '" data-subject="' + s + '">' + s + '</button>';
    }).join('');
    $('#customSubject').hidden = state.timer.subject !== '기타';
    if (document.activeElement !== $('#customSubject')) $('#customSubject').value = state.timer.customSubject;
    $('#soundToggle').checked = state.timer.sound !== false;
  }

  function phaseTotalMs() {
    var cfg = timerConfig();
    return (timerState.phase === 'break' ? cfg.rest : cfg.focus) * 60000;
  }

  function renderTimer() {
    var cfg = timerConfig();
    var total = timerState.totalMs || phaseTotalMs();
    var remaining = Math.max(0, timerState.remainingMs);
    var seconds = Math.ceil(remaining / 1000);

    $('#timerDisplay').textContent = formatClock(seconds);
    $('#phaseLabel').textContent = timerState.phase === 'break' ? '휴식 시간' : '집중 시간';
    $('#timerSub').textContent = cfg.focus + '분 집중 · ' + cfg.rest + '분 휴식';

    var stage = $('#timerStage');
    stage.classList.toggle('break', timerState.phase === 'break');
    stage.classList.toggle('running', timerState.running);

    var frac = total > 0 ? Math.min(1, Math.max(0, remaining / total)) : 0;
    var ring = $('#ringFg');
    ring.style.strokeDasharray = String(RING_CIRC);
    ring.style.strokeDashoffset = String(RING_CIRC * (1 - frac));

    var btn = $('#timerToggle');
    if (timerState.running) btn.textContent = '일시정지';
    else if (timerState.phase === 'break') btn.textContent = '휴식 시작';
    else btn.textContent = timerState.accumFocusMs > 0 ? '계속하기' : '시작';

    if (timerState.running) {
      document.title = formatClock(seconds) + ' · ' + (timerState.phase === 'break' ? '휴식' : '집중') + ' — ClassMate Toolkit';
    } else {
      document.title = BASE_TITLE;
    }
  }

  function stopInterval() {
    if (timerState.intervalId) {
      clearInterval(timerState.intervalId);
      timerState.intervalId = 0;
    }
  }

  function resetTimerState(phase) {
    stopInterval();
    var cfg = timerConfig();
    timerState.phase = phase === 'break' ? 'break' : 'focus';
    timerState.running = false;
    timerState.totalMs = (timerState.phase === 'break' ? cfg.rest : cfg.focus) * 60000;
    timerState.remainingMs = timerState.totalMs;
    timerState.endAt = 0;
    timerState.accumFocusMs = 0;
    timerState.runSince = 0;
    timerState.sessionStartMs = 0;
  }

  function ensureAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended' && audioCtx.resume) {
        try { audioCtx.resume(); } catch (e) {}
      }
      return audioCtx;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    } catch (e) {
      audioCtx = null;
    }
    return audioCtx;
  }

  function playChime() {
    if (state.timer.sound === false) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var now = ctx.currentTime;
      [880, 1108.73, 1318.51].forEach(function (freq, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        var t0 = now + i * 0.16;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.55);
      });
    } catch (e) {}
  }

  function timerStart() {
    if (timerState.running) return;
    var cfg = timerConfig();
    var expected = (timerState.phase === 'break' ? cfg.rest : cfg.focus) * 60000;
    if (timerState.remainingMs <= 0 || timerState.remainingMs > expected) timerState.remainingMs = expected;
    timerState.totalMs = expected;
    timerState.running = true;
    var now = Date.now();
    timerState.endAt = now + timerState.remainingMs;
    timerState.runSince = now;
    if (timerState.phase === 'focus' && !timerState.sessionStartMs) timerState.sessionStartMs = now;
    ensureAudio();
    stopInterval();
    timerState.intervalId = setInterval(tickTimer, 250);
    renderTimer();
  }

  function timerPause() {
    if (!timerState.running) return;
    var now = Date.now();
    timerState.remainingMs = Math.max(0, timerState.endAt - now);
    if (timerState.phase === 'focus' && timerState.runSince) {
      timerState.accumFocusMs += Math.max(0, now - timerState.runSince);
    }
    timerState.running = false;
    timerState.runSince = 0;
    stopInterval();
    renderTimer();
  }

  function tickTimer() {
    if (!timerState.running) return;
    var now = Date.now();
    var remaining = timerState.endAt - now;
    if (remaining <= 0) {
      timerState.remainingMs = 0;
      handleTimerComplete();
      return;
    }
    timerState.remainingMs = remaining;
    renderTimer();
  }

  function saveSession(seconds, startedAt, endedAt) {
    var cfg = timerConfig();
    var now = Date.now();
    var session = {
      id: makeId('x'),
      subject: currentSubjectLabel(),
      seconds: Math.max(1, Math.round(seconds)),
      startedAt: Math.round(startedAt || (now - seconds * 1000)),
      endedAt: Math.round(endedAt || now),
      mode: cfg.focus + '분 집중 · ' + cfg.rest + '분 휴식'
    };
    state.sessions.push(session);
    persist();
    renderTimerStats();
    renderSessionList();
    return session;
  }

  function handleTimerComplete() {
    stopInterval();
    if (timerState.phase === 'focus') {
      timerState.accumFocusMs += Math.max(0, timerState.endAt - timerState.runSince);
      var seconds = Math.max(1, Math.round(timerState.accumFocusMs / 1000));
      var endedAt = timerState.endAt || Date.now();
      saveSession(seconds, timerState.sessionStartMs || (endedAt - seconds * 1000), endedAt);
      timerState.accumFocusMs = 0;
      timerState.sessionStartMs = 0;
      timerState.runSince = 0;
      timerState.running = false;
      var cfg = timerConfig();
      timerState.phase = 'break';
      timerState.totalMs = cfg.rest * 60000;
      timerState.remainingMs = timerState.totalMs;
      playChime();
      renderTimer();
      showToast('집중 완료! ' + formatDuration(seconds) + ' 순공을 저장했습니다. ' + cfg.rest + '분 휴식해 보세요.');
    } else {
      timerState.running = false;
      timerState.runSince = 0;
      timerState.phase = 'focus';
      timerState.totalMs = timerConfig().focus * 60000;
      timerState.remainingMs = timerState.totalMs;
      playChime();
      renderTimer();
      showToast('휴식 완료! 다시 집중해 볼까요?');
    }
  }

  function timerFinishAndSave() {
    var now = Date.now();
    var elapsed = timerState.accumFocusMs;
    if (timerState.running && timerState.phase === 'focus' && timerState.runSince) {
      elapsed += Math.max(0, now - timerState.runSince);
    }
    if (elapsed < 1000) {
      if (timerState.phase === 'break') {
        resetTimerState('focus');
        renderTimer();
        showToast('타이머를 초기화했습니다.');
        return;
      }
      showToast('저장할 집중 시간이 없습니다. 타이머를 시작해 보세요.');
      return;
    }
    var seconds = Math.max(1, Math.round(elapsed / 1000));
    var startedAt = timerState.sessionStartMs || (now - elapsed);
    stopInterval();
    saveSession(seconds, startedAt, now);
    resetTimerState('focus');
    renderTimer();
    showToast(formatDuration(seconds) + ' 순공을 저장했습니다.');
  }

  function confirmTimerChange() {
    var busy = timerState.running || timerState.accumFocusMs >= 1000 || timerState.phase === 'break';
    if (!busy) return Promise.resolve(true);
    return askConfirm('타이머 설정을 바꿀까요? 진행 중인 집중 시간은 저장되지 않습니다.', '설정 변경');
  }

  function renderTimerStats() {
    var today = todayKey();
    var stats = weekStats(state.sessions, today);
    $('#todayTotal').textContent = formatDuration(stats.todayTotal);
    $('#weekTotal').textContent = formatDuration(stats.weekTotal);
    $('#sessionCount').textContent = state.sessions.length + '회';

    var max = 0;
    stats.dayTotals.forEach(function (v) { if (v > max) max = v; });
    var html = '';
    for (var i = 0; i < 7; i++) {
      var v = stats.dayTotals[i];
      var isToday = stats.range && stats.range.dates[i] === today;
      var h = (v <= 0 || max <= 0) ? 0 : Math.max(6, Math.round((v / max) * 100));
      var label = v <= 0 ? '' : (v < 60 ? Math.round(v) + '초' : Math.round(v / 60) + '분');
      html += '<div class="bar-col' + (v <= 0 ? ' is-zero' : '') + (isToday ? ' is-today' : '') + '" title="' + WEEK_LABELS[i] + '요일 · ' + esc(formatDuration(v)) + '">' +
        '<span class="bar-count">' + esc(label) + '</span>' +
        '<div class="bar-track"><div class="bar-fill" style="height:' + h + '%"></div></div>' +
        '<span class="bar-label">' + WEEK_LABELS[i] + '</span>' +
        '</div>';
    }
    $('#weekChart').innerHTML = html;

    var entries = Object.keys(stats.subjectTotals).map(function (k) {
      return { name: k, seconds: stats.subjectTotals[k] };
    }).sort(function (a, b) { return b.seconds - a.seconds; });
    var maxSub = entries.length ? entries[0].seconds : 0;
    $('#subjectChart').innerHTML = entries.map(function (en) {
      var w = maxSub > 0 ? Math.max(4, Math.round((en.seconds / maxSub) * 100)) : 0;
      return '<div class="subj-bar-row">' +
        '<span class="subj-bar-name">' + esc(en.name) + '</span>' +
        '<div class="subj-bar-track"><div class="subj-bar-fill" style="width:' + w + '%"></div></div>' +
        '<span class="subj-bar-value">' + esc(formatDuration(en.seconds)) + '</span>' +
        '</div>';
    }).join('');
    $('#subjectChartEmpty').hidden = entries.length > 0;
  }

  function renderSessionList() {
    var list = state.sessions.slice().sort(function (a, b) { return (b.endedAt || 0) - (a.endedAt || 0); });
    $('#sessionEmpty').hidden = list.length !== 0;
    $('#sessionList').innerHTML = list.map(function (s) {
      var start = new Date(s.startedAt);
      var end = new Date(s.endedAt);
      var when = formatKoreanDate(formatDateKey(start)) + ' ' + pad2(start.getHours()) + ':' + pad2(start.getMinutes()) +
        ((end.getTime() - start.getTime()) >= 60000 ? ' – ' + pad2(end.getHours()) + ':' + pad2(end.getMinutes()) : '');
      return '<article class="session-item">' +
        '<span class="session-subject">' + esc(s.subject) + '</span>' +
        '<div class="session-main">' +
          '<span class="session-when">' + esc(when) + '</span>' +
          '<span class="session-mode">' + esc(s.mode || '') + '</span>' +
        '</div>' +
        '<span class="session-duration">' + esc(formatDuration(s.seconds)) + '</span>' +
        '<span class="row-actions"><button type="button" class="row-btn danger" data-session-delete="' + esc(s.id) + '">삭제</button></span>' +
        '</article>';
    }).join('');
  }

  function bindTimer() {
    $('#timerPresets').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-timer-preset]');
      if (!btn) return;
      var key = btn.dataset.timerPreset;
      if (key === state.timer.preset) return;
      confirmTimerChange().then(function (ok) {
        if (!ok) return;
        state.timer.preset = key;
        persist();
        renderTimerPresets();
        resetTimerState('focus');
        renderTimer();
      });
    });

    $('#applyCustomTimer').addEventListener('click', function () {
      confirmTimerChange().then(function (ok) {
        if (!ok) return;
        var f = Math.round(clampNumber($('#customFocus').value, 1, 180));
        var b = Math.round(clampNumber($('#customBreak').value, 1, 60));
        state.timer.customFocus = f;
        state.timer.customBreak = b;
        state.timer.preset = 'custom';
        $('#customFocus').value = f;
        $('#customBreak').value = b;
        persist();
        renderTimerPresets();
        resetTimerState('focus');
        renderTimer();
        showToast('타이머를 ' + f + '분 집중 · ' + b + '분 휴식으로 설정했습니다.');
      });
    });

    $('#subjectChips').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-subject]');
      if (!btn) return;
      state.timer.subject = btn.dataset.subject;
      persist();
      renderSubjectChips();
      if (state.timer.subject === '기타') $('#customSubject').focus();
    });

    $('#customSubject').addEventListener('input', function () {
      state.timer.customSubject = this.value.slice(0, 20);
      persist();
    });

    $('#soundToggle').addEventListener('change', function () {
      state.timer.sound = this.checked;
      persist();
    });

    $('#timerToggle').addEventListener('click', function () {
      if (timerState.running) timerPause();
      else timerStart();
    });

    $('#timerReset').addEventListener('click', function () {
      var now = Date.now();
      var elapsed = timerState.accumFocusMs;
      if (timerState.running && timerState.phase === 'focus' && timerState.runSince) {
        elapsed += Math.max(0, now - timerState.runSince);
      }
      if (elapsed >= 1000) {
        askConfirm('진행 중인 집중 시간(' + formatDuration(Math.round(elapsed / 1000)) + ')을 저장하지 않고 초기화할까요?', '초기화').then(function (ok) {
          if (!ok) return;
          resetTimerState('focus');
          renderTimer();
          showToast('타이머를 초기화했습니다.');
        });
      } else {
        resetTimerState('focus');
        renderTimer();
        showToast('타이머를 초기화했습니다.');
      }
    });

    $('#timerFinish').addEventListener('click', timerFinishAndSave);

    $('#sessionList').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-session-delete]');
      if (!btn) return;
      var id = btn.dataset.sessionDelete;
      state.sessions = state.sessions.filter(function (s) { return s.id !== id; });
      persist();
      renderTimerStats();
      renderSessionList();
      showToast('세션 기록을 삭제했습니다.');
    });
  }

  /* ============================================================
   *  백업 / 복원 / 초기화
   * ============================================================ */
  function openBackupModal() {
    $('#backupSummary').innerHTML =
      '<li>내신 과목: ' + state.subjects.length + '개</li>' +
      '<li>D-Day 일정: ' + state.tasks.length + '개</li>' +
      '<li>활동 카드: ' + state.records.length + '개</li>' +
      '<li>순공 세션: ' + state.sessions.length + '개</li>';
    var raw = '';
    try { raw = localStorage.getItem(STORAGE_KEY) || ''; } catch (e) {}
    var kb = Math.max(0.1, new Blob([raw]).size / 1024).toFixed(1);
    $('#storageUsage').textContent = '현재 이 브라우저에 저장된 용량: 약 ' + kb + ' KB';
    $('#backupModal').hidden = false;
    $('#closeBackupBtn').focus();
  }

  function closeBackupModal() {
    $('#backupModal').hidden = true;
  }

  function bindBackup() {
    $('#openBackupBtn').addEventListener('click', openBackupModal);
    $('#closeBackupBtn').addEventListener('click', closeBackupModal);
    $('#backupModal').addEventListener('click', function (e) { if (e.target === this) closeBackupModal(); });
    $('#confirmModal').addEventListener('click', function (e) { if (e.target === this) settleConfirm(false); });

    $('#confirmOk').addEventListener('click', function () { settleConfirm(true); });
    $('#confirmCancel').addEventListener('click', function () { settleConfirm(false); });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('#confirmModal').hidden) { settleConfirm(false); return; }
      if (!$('#backupModal').hidden) closeBackupModal();
    });

    $('#exportBtn').addEventListener('click', function () {
      var payload = buildBackup(state);
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'classmate-toolkit-backup-' + todayKey() + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      showToast('백업 파일을 내려받았습니다.');
    });

    $('#importBtn').addEventListener('click', function () { $('#importFile').click(); });

    $('#importFile').addEventListener('change', function () {
      var file = this.files && this.files[0];
      var input = this;
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          if (!parsed || typeof parsed !== 'object' || parsed.app !== APP_ID || !parsed.data || typeof parsed.data !== 'object') {
            showToast('올바른 ClassMate Toolkit 백업 파일이 아닙니다.');
            input.value = '';
            return;
          }
          askConfirm('현재 데이터를 백업 파일의 내용으로 덮어쓸까요?', '복원').then(function (ok) {
            input.value = '';
            if (!ok) return;
            state = sanitizeState(parsed);
            persist();
            syncAllFromState();
            closeBackupModal();
            showToast('백업을 복원했습니다.');
          });
        } catch (err) {
          showToast('백업 파일을 읽지 못했습니다. JSON 파일인지 확인해 주세요.');
          input.value = '';
        }
      };
      reader.readAsText(file);
    });

    $('#resetAllBtn').addEventListener('click', function () {
      askConfirm('모든 데이터(과목·일정·활동 카드·순공 기록)를 초기화할까요? 이 작업은 되돌릴 수 없습니다.', '전체 초기화').then(function (ok) {
        if (!ok) return;
        try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
        state = defaultState();
        persist();
        syncAllFromState();
        closeBackupModal();
        showToast('모든 데이터를 초기화했습니다.');
      });
    });
  }

  /* ============================================================
   *  운영 종료 안내 (2027-01-10 23:59:59 KST까지 운영)
   *  - 첫 접속 시 안내 모달, 상단 슬림 배너, 기간 종료 후 자동 종료 화면
   * ============================================================ */
  var SUNSET_AT = new Date('2027-01-11T00:00:00+09:00').getTime();
  var NOTICE_DISMISSED_KEY = 'classmateToolkit.noticeDismissed.20270110';

  function isSunsetExpired(now) {
    return (typeof now === 'number' ? now : Date.now()) >= SUNSET_AT;
  }

  function isNoticeDismissed() {
    try { return localStorage.getItem(NOTICE_DISMISSED_KEY) === '1'; } catch (e) { return false; }
  }

  function markNoticeDismissed() {
    try { localStorage.setItem(NOTICE_DISMISSED_KEY, '1'); } catch (e) {}
  }

  function openSunsetModal() {
    var modal = $('#sunsetModal');
    if (!modal) return;
    modal.hidden = false;
    var ok = $('#sunsetOkBtn');
    if (ok) setTimeout(function () { ok.focus(); }, 0);
  }

  function closeSunsetModal(markDismissed) {
    var modal = $('#sunsetModal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (markDismissed !== false) markNoticeDismissed();
  }

  function applySunsetState() {
    var endScreen = $('#sunsetEndScreen');
    if (isSunsetExpired()) {
      document.body.classList.add('is-sunset-closed');
      var bannerEl = $('#sunsetBanner');
      if (bannerEl) bannerEl.hidden = true;
      var modalEl = $('#sunsetModal');
      if (modalEl) modalEl.hidden = true;
      if (endScreen) endScreen.hidden = false;
      document.title = '운영 종료 — ClassMate Toolkit by 10802김동윤';
      return true;
    }
    if (endScreen) endScreen.hidden = true;
    if (!isNoticeDismissed()) openSunsetModal();
    return false;
  }

  function bindSunsetNotice() {
    var moreBtn = $('#sunsetMoreBtn');
    if (moreBtn) moreBtn.addEventListener('click', openSunsetModal);

    var modal = $('#sunsetModal');
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeSunsetModal(true);
      });
    }
    var okBtn = $('#sunsetOkBtn');
    if (okBtn) okBtn.addEventListener('click', function () { closeSunsetModal(true); });
    var closeBtn = $('#sunsetCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', function () { closeSunsetModal(true); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSunsetModal(true);
    });
  }

  /* ============================================================
   *  공통 초기화
   * ============================================================ */
  function syncAllFromState() {
    resetSubjectForm();
    renderSubjects();
    renderCutoffs();
    $('#studentCount').value = state.studentCount;
    $('#rankEstimate').value = state.rankEstimate;

    resetTaskForm();
    renderTasks();

    $('#recordEditor').value = state.recordDraft || '';
    $('#recordDate').value = todayKey();
    $('#recordCategory').value = '자율활동';
    $('#recordSubject').value = '';
    $('#recordTitle').value = '';
    $('#styleTips').innerHTML = '';
    renderPresetChips();
    updateRecordMeter();
    renderRecords();

    renderTimerPresets();
    renderSubjectChips();
    resetTimerState('focus');
    renderTimer();
    renderTimerStats();
    renderSessionList();
  }

  function bindShell() {
    $$('.tab').forEach(function (btn) {
      btn.addEventListener('click', function () { activateTab(btn.dataset.tab); });
      btn.addEventListener('keydown', function (e) {
        if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].indexOf(e.key) === -1) return;
        e.preventDefault();
        var tabs = $$('.tab');
        var idx = tabs.indexOf(btn);
        var next = idx;
        if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
        if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home') next = 0;
        if (e.key === 'End') next = tabs.length - 1;
        tabs[next].focus();
        activateTab(tabs[next].dataset.tab);
      });
    });

    $('#themeToggle').addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      applyTheme(cur === 'dark' ? 'light' : 'dark', true);
    });
  }

  function init() {
    state = loadState();

    var currentTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(currentTheme, false);

    bindShell();
    bindGrades();
    bindTasks();
    bindRecord();
    bindTimer();
    bindBackup();
    bindSunsetNotice();

    syncAllFromState();

    var initialTab = (location.hash || '').replace('#', '');
    if (['grades', 'tasks', 'record', 'timer'].indexOf(initialTab) === -1) initialTab = 'grades';
    activateTab(initialTab, false);

    applySunsetState();

    console.info('ClassMate Toolkit · Created by 10802김동윤');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
