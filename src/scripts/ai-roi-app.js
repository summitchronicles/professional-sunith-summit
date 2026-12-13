(function () {
  var C = ROICalc;
  var root = document.getElementById('roi-calc');
  if (!root || !C) return;

  var $ = function (id) {
    return root.querySelector('#' + id) || document.getElementById(id);
  };
  var numIds = ['upfrontBuild', 'monthlyRunCost', 'monthsToProd', 'grossMonthlyValue', 'amortYears'];
  var scenarioId = C.DEFAULT_PRESET_ID;
  var edited = false;
  var state = C.presetInput(scenarioId, 'INR');
  var step = 1;

  function money(v) {
    return C.formatMoney(v, state.currency);
  }
  function months(m) {
    return m === null ? 'Never' : C.fmtMonths(m) + ' mo';
  }

  function buildCards() {
    var wrap = $('scn');
    wrap.innerHTML = '';
    C.PRESETS.forEach(function (p) {
      var v = C.presetInput(p.id, state.currency);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'scard';
      b.dataset.scenario = p.id;
      b.setAttribute('aria-pressed', p.id === scenarioId ? 'true' : 'false');
      b.innerHTML =
        '<span class="radio" aria-hidden="true"></span><span class="pill"></span><span class="sname"></span><span class="sline"></span><span class="sload"></span>';
      b.querySelector('.pill').textContent = p.classification;
      b.querySelector('.sname').textContent = p.label;
      b.querySelector('.sline').textContent = p.summary;
      b.querySelector('.sload').textContent =
        'Loads an example: ' +
        money(v.upfrontBuild) +
        ' build, ' +
        money(v.grossMonthlyValue) +
        '/mo claimed, ' +
        v.monthsToProd +
        ' mo to launch.';
      b.addEventListener('click', function () {
        loadScenario(p.id);
      });
      wrap.appendChild(b);
    });
  }

  function loadScenario(id) {
    state = C.presetInput(id, state.currency);
    scenarioId = id;
    edited = false;
    root.querySelectorAll('.scard').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.scenario === id ? 'true' : 'false');
    });
    syncInputs();
    render();
  }

  function go(n) {
    step = n;
    [1, 2, 3].forEach(function (i) {
      $('p' + i).hidden = i !== n;
    });
    root.querySelectorAll('.stepper button').forEach(function (b) {
      var i = Number(b.dataset.go);
      b.classList.toggle('active', i === n);
      b.classList.toggle('done', i < n);
      if (i === n) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
    // Always reset to the top so the fixed site header never overlays Step 2/3.
    try {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (e) {
      window.scrollTo(0, 0);
    }
    render();
  }

  function syncInputs() {
    numIds.forEach(function (id) {
      if (document.activeElement !== $(id)) $(id).value = state[id];
    });
    $('realisationRate').value = state.realisationRate;
    root.querySelectorAll('[data-event]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.event === state.cashEvent ? 'true' : 'false');
    });
    root.querySelectorAll('[data-cur]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.cur === state.currency ? 'true' : 'false');
    });
    root.querySelectorAll('[data-acct]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.acct === state.accounting ? 'true' : 'false');
    });
    root.querySelectorAll('[data-rate]').forEach(function (b) {
      b.setAttribute(
        'aria-pressed',
        Number(b.dataset.rate) === Number(state.realisationRate) ? 'true' : 'false'
      );
    });
    $('amortRow').classList.toggle('show', state.accounting === 'capex');
    var c = C.CURRENCIES[state.currency];
    root.querySelectorAll('.u-money').forEach(function (u) {
      u.textContent = c.symbol + c.unit;
    });
    var fr = $('from');
    fr.innerHTML =
      'Starting from: <b></b>' + (edited ? ' <span class="edited">(numbers edited)</span>' : '');
    fr.querySelector('b').textContent = C.getPreset(scenarioId).label;
  }

  function markEdited() {
    if (!edited) {
      edited = true;
      syncInputs();
    }
  }

  function render() {
    var r = C.calculate(state);
    var bm = C.barModel(r);
    $('rateOut').textContent = state.realisationRate + '%';
    $('rateBlock').classList.toggle('dim', !r.hasCashEvent);

    $('naive').innerHTML =
      r.naivePaybackMonths === null
        ? 'None'
        : C.fmtMonths(r.naivePaybackMonths) + '<span class="mo">mo</span>';
    var real = $('real');
    if (r.calendarPaybackMonths === null) {
      real.textContent = 'Never pays back';
      real.classList.add('never');
      $('hero').classList.add('isnever');
      $('realCap').textContent = r.hasCashEvent
        ? 'Net monthly cash is zero or negative, so the build cost is never recovered.'
        : 'No cash event, so nothing offsets the build cost.';
    } else {
      real.innerHTML = C.fmtMonths(r.calendarPaybackMonths) + '<span class="mo">mo</span>';
      real.classList.remove('never');
      $('hero').classList.remove('isnever');
      $('realCap').textContent =
        r.gapMonths === null
          ? ''
          : 'Your CFO adds ' + C.fmtMonths(r.gapMonths) + ' months to your slide.';
    }

    $('slideVal').textContent =
      r.naivePaybackMonths === null ? 'No claim' : C.fmtMonths(r.naivePaybackMonths) + ' mo';
    $('barSlide').style.width = bm.slidePct + '%';
    $('realVal').textContent = bm.never ? 'Never' : C.fmtMonths(r.calendarPaybackMonths) + ' mo';
    $('barWait').hidden = bm.never;
    $('barPost').hidden = bm.never;
    $('barNever').hidden = !bm.never;
    $('barWait').style.width = bm.waitPct + '%';
    $('barPost').style.width = bm.postPct + '%';
    var ax = $('axis');
    ax.innerHTML = '';
    [0, bm.axisMax / 2, bm.axisMax].forEach(function (v, i) {
      var s = document.createElement('span');
      s.textContent = v + (i === 2 ? ' mo' : '');
      ax.appendChild(s);
    });
    var lg = $('legend');
    if (bm.never) {
      lg.textContent = 'No month on this axis recovers the build cost.';
    } else {
      lg.innerHTML = '';
      if (bm.waitMonths > 0) {
        var a = document.createElement('span');
        a.innerHTML = '<i class="lw"></i>';
        a.appendChild(
          document.createTextNode('Build wait (' + C.fmtMonths(bm.waitMonths) + ' mo)')
        );
        lg.appendChild(a);
      }
      var b2 = document.createElement('span');
      b2.innerHTML = '<i class="lp"></i>';
      b2.appendChild(
        document.createTextNode('Post-launch payback (' + C.fmtMonths(bm.postMonths) + ' mo)')
      );
      lg.appendChild(b2);
    }

    var g = C.explainGap(r);
    $('gap1').textContent = g[0];
    $('gap2').textContent = g[1];
    $('dot').className = 'dot ' + r.verdict;
    $('verdict').textContent = r.verdictText;

    $('realised').textContent = money(r.realisedMonthlySaving) + '/mo';
    $('net').textContent = money(r.netMonthlyCashSaving) + '/mo';
    $('post').textContent = months(r.postLaunchPaybackMonths);
    $('cash').textContent = money(r.year1CashOutflow);
    $('pl').textContent = money(r.year1PLHit);
    $('acctTag').textContent =
      r.accounting === 'capex'
        ? '(CapEx, ' + r.amortYears + '-yr amortisation)'
        : '(OpEx)';
    $('y1sav').textContent = money(r.year1RealisedSavings);
    $('net12').textContent = (r.netCash12Months > 0 ? '+' : '') + money(r.netCash12Months);
    $('assume').textContent =
      'Run cost and savings count only once live: ' +
      r.liveMonthsYear1 +
      ' of the first 12 months. CapEx spreads only the build over ' +
      r.amortYears +
      ' years.';
  }

  numIds.forEach(function (id) {
    $(id).addEventListener('input', function () {
      state[id] = this.value;
      if (id !== 'amortYears') markEdited();
      render();
    });
  });
  $('realisationRate').addEventListener('input', function () {
    state.realisationRate = Number(this.value);
    markEdited();
    syncInputs();
    render();
  });
  root.querySelectorAll('[data-event]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.cashEvent = b.dataset.event;
      markEdited();
      syncInputs();
      render();
    });
  });
  root.querySelectorAll('[data-rate]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.realisationRate = Number(b.dataset.rate);
      markEdited();
      syncInputs();
      render();
    });
  });
  root.querySelectorAll('[data-cur]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.currency = b.dataset.cur;
      syncInputs();
      buildCards();
      render();
    });
  });
  root.querySelectorAll('[data-acct]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.accounting = b.dataset.acct;
      syncInputs();
      render();
    });
  });
  root.querySelectorAll('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () {
      go(Number(b.dataset.go));
    });
  });
  $('to2').addEventListener('click', function () {
    go(2);
  });
  $('back1').addEventListener('click', function () {
    go(1);
  });
  $('to3').addEventListener('click', function () {
    go(3);
  });
  $('back2').addEventListener('click', function () {
    go(2);
  });
  $('again').addEventListener('click', function () {
    go(1);
  });
  $('drawerBtn').addEventListener('click', function () {
    var open = $('drawer').hidden;
    $('drawer').hidden = !open;
    this.setAttribute('aria-expanded', open ? 'true' : 'false');
    $('drawerTxt').textContent =
      (open ? 'Hide' : 'Show') + ' 12-month cash, P&L & OpEx/CapEx breakdown';
    $('drawerCar').textContent = open ? '▴' : '▾';
  });

  buildCards();
  syncInputs();
  go(1);
})();
