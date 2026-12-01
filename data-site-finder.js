/* PitchMantis Football Data Site Finder. Built from picker-engine v0.1.0 (frozen copy). No storage, no network requests, no analytics of answers. */
/* picker-engine v0.1.0 (29 Nov 2026). Shared, data-driven "answer a few questions, get matching types and examples" engine.
   Framework-neutral, no network requests, no storage, no cookies, no analytics of answers. Each site supplies its own data
   (questions, results, weights, optional listings, fixed lines, labels) and its own CSS via custom properties (--pk-*).
   API: PickerEngine.score(data, answers) -> {types:[...], listings:[...]}   (pure, testable)
        PickerEngine.mount(el, data)                                      (renders an accessible step form into el) */
(function (root) {
  'use strict';

  function score(data, answers) {
    var totals = {};
    var order = data.tieOrder || Object.keys(data.results);
    order.forEach(function (k) { totals[k] = 0; });
    (data.questions || []).forEach(function (q) {
      var a = answers[q.id];
      if (a === undefined || a === null) return;
      var opt = (q.options || []).filter(function (o) { return o.id === a; })[0];
      if (!opt || !opt.weights) return;
      Object.keys(opt.weights).forEach(function (k) {
        if (k in totals) totals[k] += opt.weights[k];
      });
    });
    var ranked = order.filter(function (k) { return !(data.results[k] && data.results[k].hidden); })
      .map(function (k, i) { return { id: k, score: totals[k], pos: i }; })
      .filter(function (r) { return r.score > 0; })
      .sort(function (a, b) { return b.score - a.score || a.pos - b.pos; });
    var top = ranked.slice(0, data.maxTypes || 3);
    // keep a type only if it scores at least half of the best one (avoids weak filler results)
    if (top.length) {
      var best = top[0].score;
      top = top.filter(function (r, i) { return i === 0 || r.score * 2 >= best; });
    }
    var types = top.map(function (r) { return r.id; });
    var listings = [];
    if (data.listings && types.length) {
      var f = data.listingFilters || {};
      listings = data.listings.filter(function (L) {
        if (!L.types.some(function (t) { return types.indexOf(t) >= 0; })) return false;
        for (var qid in f) {
          var a = answers[qid];
          var rule = f[qid] && f[qid][a];
          if (!rule) continue;                       // "either" / "anywhere" / unanswered: no filter
          var vals = L[rule.field] || [];
          if (typeof vals === 'string') vals = [vals];
          if (!rule.any.some(function (v) { return vals.indexOf(v) >= 0; })) return false;
        }
        return true;
      }).sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0; })
        .slice(0, data.maxListings || 6);
    }
    return { types: types, listings: listings };
  }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in (attrs || {})) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  function mount(host, data) {
    if (!host || host.getAttribute('data-pk-ready')) return;
    host.setAttribute('data-pk-ready', '1');
    var L = data.labels || {};
    var answers = {}, step = 0;
    var uid = 'pk' + Math.random().toString(36).slice(2, 7);
    var box = el('div', { class: 'pk' });
    var live = el('div', { class: 'pk-live', 'aria-live': 'polite' });
    host.innerHTML = '';
    host.appendChild(box);
    host.appendChild(live);

    function renderQuestion() {
      var q = data.questions[step];
      box.innerHTML = '';
      var fs = el('fieldset', { class: 'pk-q' });
      fs.appendChild(el('legend', { class: 'pk-legend', tabindex: '-1', text: q.text }));
      fs.appendChild(el('p', { class: 'pk-step', text: (L.step || 'Question {n} of {total}').replace('{n}', step + 1).replace('{total}', data.questions.length) + (q.optional ? ' ' + (L.optional || '(optional)') : '') }));
      var opts = el('div', { class: 'pk-opts' });
      q.options.forEach(function (o, i) {
        var id = uid + '-' + q.id + '-' + i;
        var input = el('input', { type: 'radio', name: uid + '-' + q.id, id: id, value: o.id });
        if (answers[q.id] === o.id) input.checked = true;
        input.addEventListener('change', function () { answers[q.id] = o.id; next.disabled = false; });
        opts.appendChild(el('label', { class: 'pk-opt', for: id }, [input, el('span', { text: o.text })]));
      });
      fs.appendChild(opts);
      var nav = el('div', { class: 'pk-nav' });
      var back = el('button', { type: 'button', class: 'pk-btn pk-back', text: L.back || 'Back' });
      back.disabled = step === 0;
      back.addEventListener('click', function () { step--; renderQuestion(); });
      var last = step === data.questions.length - 1;
      var next = el('button', { type: 'button', class: 'pk-btn pk-next', text: last ? (L.show || 'Show results') : (L.next || 'Next') });
      next.disabled = !q.optional && answers[q.id] === undefined;
      next.addEventListener('click', function () { if (last) renderResults(); else { step++; renderQuestion(); } });
      nav.appendChild(back); nav.appendChild(next);
      fs.appendChild(nav);
      box.appendChild(fs);
      var lg = fs.querySelector('.pk-legend'); if (lg && step > 0) lg.focus();
    }

    function renderResults() {
      var r = score(data, answers);
      box.innerHTML = '';
      var wrap = el('div', { class: 'pk-res' });
      var h = el('h2', { class: 'pk-h', tabindex: '-1', text: r.types.length ? (L.resultsTitle || 'Kinds of support to look at') : (L.noneTitle || 'No clear match yet') });
      wrap.appendChild(h);
      if (!r.types.length) wrap.appendChild(el('p', { class: 'pk-p', text: L.none || '' }));
      r.types.forEach(function (k) {
        var t = data.results[k];
        var card = el('div', { class: 'pk-card' }, [el('h3', { class: 'pk-ct', text: t.name }), el('p', { class: 'pk-cd', text: t.desc })]);
        var links = el('p', { class: 'pk-links' });
        (t.links || []).forEach(function (lk, i) {
          if (i) links.appendChild(document.createTextNode(' · '));
          links.appendChild(el('a', { href: lk.url, text: lk.text }));
        });
        card.appendChild(links);
        wrap.appendChild(card);
      });
      if (r.listings.length) {
        wrap.appendChild(el('h3', { class: 'pk-lh', text: L.examplesTitle || 'Examples' }));
        if (L.examplesNote) wrap.appendChild(el('p', { class: 'pk-note', text: L.examplesNote }));
        var ul = el('ul', { class: 'pk-list' });
        r.listings.forEach(function (x) {
          ul.appendChild(el('li', {}, [el('a', { href: x.url, text: x.name }), x.place ? el('span', { class: 'pk-place', text: ' (' + x.place + ')' }) : null]));
        });
        wrap.appendChild(ul);
      }
      (data.fixedLines || []).forEach(function (line) { wrap.appendChild(el('p', { class: 'pk-fixed', text: line })); });
      var again = el('button', { type: 'button', class: 'pk-btn pk-again', text: L.again || 'Start over' });
      again.addEventListener('click', function () { answers = {}; step = 0; renderQuestion(); });
      wrap.appendChild(again);
      if (L.privacy) wrap.appendChild(el('p', { class: 'pk-privacy', text: L.privacy }));
      box.appendChild(wrap);
      live.textContent = h.textContent;
      h.focus();
    }

    renderQuestion();
  }

  root.PickerEngine = { version: '0.1.0', score: score, mount: mount };
})(typeof window !== 'undefined' ? window : this);

(function(){var D={"maxTypes":2,"maxListings":6,"tieOrder":["stats","xg","history","lineups","live","players"],"questions":[{"id":"data","text":"What football data matters most to you?","options":[{"id":"stats","text":"Match and team stats (form, goals, corners, cards)","weights":{"stats":3,"history":1}},{"id":"xg","text":"Expected goals (xG) and shot quality","weights":{"xg":3,"stats":1}},{"id":"history","text":"Historical results and season archives","weights":{"history":3,"stats":1}},{"id":"lineups","text":"Line-ups, injuries and suspensions","weights":{"lineups":3,"players":1}},{"id":"live","text":"Live scores and match events","weights":{"live":3,"stats":1}},{"id":"players","text":"Player stats and profiles","weights":{"players":3,"xg":1}}]},{"id":"football","text":"Which football?","options":[{"id":"top","text":"Top European leagues"},{"id":"world","text":"Lower leagues and worldwide"},{"id":"women","text":"Women's football"},{"id":"us","text":"US soccer (MLS, NWSL, college)"},{"id":"any","text":"Any"}]},{"id":"use","text":"How do you want to use it?","options":[{"id":"web","text":"Browse it on the website"},{"id":"download","text":"Download files (CSV or Excel)","weights":{"history":1}},{"id":"api","text":"Through an API for my own project","weights":{"history":1,"live":1}}]},{"id":"access","text":"What access suits you?","options":[{"id":"free","text":"Free only"},{"id":"freemium","text":"Free or freemium"},{"id":"paid","text":"Paid is fine"}]}],"listingFilters":{"football":{"top":{"field":"coverage","any":["top-euro"]},"world":{"field":"coverage","any":["worldwide"]},"women":{"field":"coverage","any":["women"]},"us":{"field":"coverage","any":["us"]}},"use":{"download":{"field":"use","any":["download"]},"api":{"field":"use","any":["api"]}},"access":{"free":{"field":"access","any":["Free"]},"freemium":{"field":"access","any":["Free","Freemium"]}}},"results":{"stats":{"name":"Match and team stats sites","desc":"Tables, form, goals, corners and cards by team and league, usually with filters by season and venue.","links":[{"text":"Football statistics databases","url":"/page/football-statistics-databases"},{"text":"Football form guide","url":"/page/football-form-guide"}]},"xg":{"name":"Expected goals (xG) sources","desc":"Shot-quality and xG figures for teams and players. Models differ, so compare how each site calculates xG.","links":[{"text":"Expected goals explained","url":"/page/expected-goals-explained"}]},"history":{"name":"Historical results and data archives","desc":"Past seasons, results and match statistics, often as downloadable files or through an API.","links":[{"text":"Football statistics databases","url":"/page/football-statistics-databases"}]},"lineups":{"name":"Line-up, injury and availability trackers","desc":"Predicted and confirmed line-ups, injuries and suspensions before a match.","links":[{"text":"Research Tools category","url":"/category/research-tools"}]},"live":{"name":"Live scores and match data","desc":"Live scores, match events and timelines while games are played.","links":[{"text":"Research Tools category","url":"/category/research-tools"}]},"players":{"name":"Player stats and profiles","desc":"Player match logs, ratings and profiles across leagues and seasons.","links":[{"text":"Research Tools category","url":"/category/research-tools"}]}},"fixedLines":["18+ only. Not betting advice. Gambling involves risk; only bet what you can afford to lose. Help: BeGambleAware (UK), GamCare (UK), 1-800-GAMBLER (US).","Nothing here fits? Browse the full Research Tools category or the directory and filter it yourself."],"labels":{"step":"Question {n} of {total}","next":"Next","back":"Back","show":"Show data sites","again":"Start over","resultsTitle":"Kinds of data source to look at","noneTitle":"No clear match yet","none":"Try a different answer, or browse the Research Tools category.","examplesTitle":"Examples from the directory","examplesNote":"Sorted A to Z. These are examples from the directory, not recommendations, and we haven't tested their data.","privacy":"The finder doesn't store or send your answers. This site uses Microsoft Clarity; the finder area is masked in recordings, though clicks can still be recorded. Its code loads from jsDelivr, a public code host, which receives your IP address."},"listings":[{"name":"11v11","url":"/11v11","types":["stats","history"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Free"},{"name":"365Scores","url":"/365scores","types":["xg","stats"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Free"},{"name":"AiScore","url":"/aiscore","types":["stats","lineups","live","players"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Free"},{"name":"American Soccer Analysis","url":"/american-soccer-analysis","types":["xg","lineups"],"coverage":["women","us"],"use":["web","download"],"access":"Free"},{"name":"API-Football","url":"/api-football","types":["stats","lineups","live","players"],"coverage":["top-euro","worldwide"],"use":["web","api"],"access":"Freemium"},{"name":"BetInf Football Availability","url":"/betinf-football-availability","types":["lineups"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Free"},{"name":"ClubElo","url":"/clubelo","types":["history"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Free"},{"name":"Datafoot","url":"/datafoot","types":["stats","history"],"coverage":["unspecified"],"use":["web","download"],"access":"Paid"},{"name":"DataMB","url":"/datamb","types":["stats","players"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Freemium"},{"name":"Fantasy Football Fix Premium","url":"/fantasy-football-fix-premium","types":["stats","lineups","live","players"],"coverage":["top-euro"],"use":["web"],"access":"Paid"},{"name":"Fantasy Football Scout Injuries & Bans","url":"/fantasy-football-scout-injuries-bans","types":["lineups"],"coverage":["top-euro"],"use":["web"],"access":"Free"},{"name":"FBref","url":"/fbref","types":["xg","stats","history","players"],"coverage":["top-euro","worldwide","women","us"],"use":["web"],"access":"Freemium"},{"name":"Flashscore","url":"/flashscore","types":["stats","live","players"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Free"},{"name":"Football Web Pages","url":"/football-web-pages","types":["stats","live"],"coverage":["worldwide"],"use":["web"],"access":"Free"},{"name":"Football-Data.co.uk","url":"/football-datacouk","types":["stats","history","live"],"coverage":["unspecified"],"use":["web","download","api"],"access":"Free"},{"name":"football-data.org","url":"/football-dataorg","types":["stats","history","lineups","live"],"coverage":["unspecified"],"use":["web","download","api"],"access":"Freemium"},{"name":"Footiqo","url":"/footiqo","types":["xg","stats","history"],"coverage":["unspecified"],"use":["web","download"],"access":"Freemium"},{"name":"FootyStats","url":"/footystats","types":["stats","history"],"coverage":["top-euro","worldwide"],"use":["web","download","alerts"],"access":"Freemium"},{"name":"FotMob","url":"/fotmob","types":["stats"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Free"},{"name":"Futbolme","url":"/futbolme","types":["stats","lineups","live"],"coverage":["top-euro","women"],"use":["web"],"access":"Free"},{"name":"FútbolFantasy","url":"/futbolfantasy","types":["lineups"],"coverage":["top-euro"],"use":["web"],"access":"Free"},{"name":"Global Sports Archive","url":"/global-sports-archive","types":["stats","history","live"],"coverage":["top-euro","worldwide"],"use":["web","api"],"access":"Free"},{"name":"Injuries & Suspensions","url":"/injuries-suspensions","types":["lineups","players"],"coverage":["top-euro"],"use":["web"],"access":"Freemium"},{"name":"Jornada Perfecta","url":"/jornada-perfecta","types":["lineups","players"],"coverage":["top-euro"],"use":["web"],"access":"Free"},{"name":"LigaInsider","url":"/ligainsider","types":["lineups"],"coverage":["top-euro"],"use":["web"],"access":"Free"},{"name":"MARKSTATS","url":"/markstats","types":["stats"],"coverage":["top-euro"],"use":["web"],"access":"Paid"},{"name":"NCAA Division I Women’s Soccer Statistics","url":"/ncaa-division-i-womens-soccer-statistics","types":["stats","live"],"coverage":["women","us"],"use":["web"],"access":"Free"},{"name":"NWSL Official Availability Report","url":"/nwsl-official-availability-report","types":["lineups","players"],"coverage":["women","us"],"use":["web"],"access":"Free"},{"name":"One-Versus-One","url":"/one-versus-one","types":["xg","stats"],"coverage":["unspecified"],"use":["web"],"access":"Free"},{"name":"OpenLigaDB","url":"/openligadb","types":["history","lineups","live"],"coverage":["top-euro"],"use":["web","api"],"access":"Free"},{"name":"playmakerstats","url":"/playmakerstats","types":["stats","history","players"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Free"},{"name":"RotoWire Soccer Lineups","url":"/rotowire-soccer-lineups","types":["lineups"],"coverage":["top-euro"],"use":["web"],"access":"Free"},{"name":"Soccerdonna","url":"/soccerdonna","types":["history","lineups","players"],"coverage":["women","worldwide","us"],"use":["web"],"access":"Free"},{"name":"SoccerSTATS.com","url":"/soccerstatscom","types":["stats"],"coverage":["unspecified"],"use":["web","download"],"access":"Free"},{"name":"Soccerway","url":"/soccerway","types":["xg","stats","history","lineups","live","players"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Free"},{"name":"Sofascore","url":"/sofascore","types":["stats","live","players"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Freemium"},{"name":"StatsBomb Open Data","url":"/statsbomb-open-data","types":["history","lineups","live"],"coverage":["top-euro","women"],"use":["web","download","api"],"access":"Free"},{"name":"Statty","url":"/statty","types":["stats","players"],"coverage":["top-euro","us"],"use":["web"],"access":"Free"},{"name":"TheSports","url":"/thesports","types":["lineups","live"],"coverage":["top-euro","worldwide"],"use":["web","api"],"access":"Paid"},{"name":"TheStatsAPI","url":"/thestatsapi","types":["xg","stats","live","players"],"coverage":["unspecified"],"use":["web","api"],"access":"Paid"},{"name":"Transfermarkt","url":"/transfermarkt","types":["lineups","players"],"coverage":["top-euro","worldwide","women"],"use":["web"],"access":"Free"},{"name":"Understat","url":"/understat","types":["xg","stats","players"],"coverage":["top-euro"],"use":["web"],"access":"Free"},{"name":"WhoScored","url":"/whoscored","types":["xg","stats","players"],"coverage":["unspecified"],"use":["web"],"access":"Free"},{"name":"WorldFootball.net","url":"/worldfootballnet","types":["stats","history","live"],"coverage":["top-euro","worldwide"],"use":["web"],"access":"Free"}]};function run(){if(!window.PickerEngine)return;document.querySelectorAll('[data-tool="data-site-finder"]').forEach(function(h){PickerEngine.mount(h,D)})}run();var T;new MutationObserver(function(){clearTimeout(T);T=setTimeout(run,60)}).observe(document.body,{childList:true,subtree:true})})();
