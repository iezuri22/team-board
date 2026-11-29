/* Pay: shared by the team board (index.html) and friends' workspaces (resume.html).
   PayUI.mount(container, { api: function(method, path, body) -> Promise, base: "/api/pay", toast: fn })
   The owner sets rates, links each person to a Wise recipient and approves every payment by hand.
   Staff see only their own payments. */
(function () {
  var CSS = ".py{display:grid;grid-template-columns:minmax(0,1fr);gap:28px;min-width:0}.py-scroll{overflow-x:auto}.py-card{min-width:0}.py-row>*{min-width:0}.py h2{font-size:27px;margin:0 0 4px}.py h3{font-size:19px;margin:0 0 10px}.py .py-sub{color:var(--muted);margin:0}" +
    ".py-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px 22px}" +
    ".py-row{display:grid;grid-template-columns:minmax(140px,1.1fr) minmax(120px,.8fr) minmax(200px,1.6fr) auto;gap:14px;align-items:center;padding:14px 0;border-top:1px solid var(--line)}.py-row:first-of-type{border-top:0}" +
    ".py-name{font-weight:600}.py-faint{color:var(--faint);font-size:14px}.py input,.py select,.py textarea{font:inherit;font-size:16px;padding:9px 11px;border:1px solid var(--line);border-radius:9px;background:var(--bg);color:var(--fg);width:100%;box-sizing:border-box}" +
    ".py-money{display:flex;align-items:center;gap:6px}.py-money span{color:var(--muted)}.py button{font:inherit;font-size:15px;cursor:pointer;border-radius:9px;padding:9px 14px;border:1px solid var(--line);background:var(--soft);color:var(--fg)}" +
    ".py button.py-go{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}.py button:disabled{opacity:.55;cursor:default}.py button.py-link{background:none;border:0;color:var(--accent);padding:4px 0}" +
    ".py-panel{grid-column:1/-1;background:var(--soft);border-radius:12px;padding:16px 18px;display:grid;gap:12px}.py-quote{font-size:17px;line-height:1.5}.py-quote b{font-size:19px}" +
    ".py-acts{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.py-warn{color:var(--amber,#a86207)}.py-err{color:var(--red)}.py-ok{color:var(--green)}" +
    ".py table{width:100%;border-collapse:collapse;font-size:16px}.py th{text-align:left;font-weight:600;color:var(--muted);font-size:14px;padding:8px 10px;border-bottom:1px solid var(--line)}.py td{padding:11px 10px;border-bottom:1px solid var(--line);vertical-align:top}" +
    ".py-pill{display:inline-block;font-size:13px;padding:3px 9px;border-radius:99px;background:var(--soft2,#eceef1);color:var(--muted);white-space:nowrap}.py-pill.ok{background:var(--green-wash);color:var(--green)}.py-pill.wait{background:var(--amber-wash,rgba(168,106,18,.10));color:var(--amber,#a86207)}.py-pill.bad{background:var(--red-wash);color:var(--red)}" +
    ".py-test{display:inline-block;font-size:13px;font-weight:600;padding:3px 9px;border-radius:99px;background:var(--blue-wash,rgba(44,100,201,.09));color:var(--blue,#2c64c9);margin-left:8px;vertical-align:middle}" +
    ".py-modes{display:grid;gap:10px}.py-modes label{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border:1px solid var(--line);border-radius:10px;cursor:pointer}.py-modes input{width:auto;margin-top:4px}.py-modes small{display:block;color:var(--muted);font-size:14px;margin-top:2px}" +
    ".py-steps{margin:8px 0 0;padding-left:20px;color:var(--muted);line-height:1.6}.py-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}" +
    "@media(max-width:760px){.py-row{grid-template-columns:1fr}.py-grid2{grid-template-columns:1fr}.py table{font-size:15px}.py .py-hide-sm{display:none}}";
  function el(t, a, k) { var e = document.createElement(t); if (a) for (var x in a) { var v = a[x]; if (v == null || v === false) continue; if (x === "class") e.className = v; else if (x === "text") e.textContent = v; else if (x.slice(0, 2) === "on") e[x] = v; else e.setAttribute(x, v === true ? "" : v); } (k || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); }); return e; }
  function usd(n) { return "$" + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function amt(n, c) { return Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + (c || ""); }
  function day(t) { return t ? new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : ""; }
  function first(n) { return String(n || "").split(" ")[0]; }
  function pillClass(s) { return s === "outgoing_payment_sent" || s === "paid_manual" ? "ok" : /waiting|creating|processing|converted/.test(s) ? "wait" : /cancel|refund|bounce|fail|charged/.test(s) ? "bad" : ""; }
  var MODE_TEXT = {
    auto: ["Automatic", "You tap Send in the app and Wise pays it from your USD balance. Needs a Wise Business account in the US, Canada, Australia, New Zealand, Singapore or Malaysia."],
    draft: ["Pay in Wise", "The app sets the payment up in Wise, then you tap Pay in the Wise app. Works anywhere Wise works, including the UK and EU."],
    manual: ["Record only", "No Wise. Pay however you like, and the app keeps the record."],
  };

  function mount(root, o) {
    if (!document.getElementById("py-css")) document.head.appendChild(el("style", { id: "py-css", text: CSS }));
    var toast = o.toast || function (m) { alert(m); };
    var S = { d: null, open: null, quote: null, busy: false, showSettings: false, recips: null, err: "" };
    function call(m, p, b) { return o.api(m, o.base + p, b); }
    function msg(e) { return (e && (e.msg || e.message)) || "Something went wrong."; }
    function load() { return call("GET", "").then(function (d) { S.d = d; draw(); if (d.owner && d.cfg.connected && !S.recips) loadRecips(); }, function (e) { root.textContent = ""; root.appendChild(el("p", { class: "py-err", text: msg(e) })); }); }
    function loadRecips() { return call("GET", "/recipients").then(function (d) { S.recips = d.recipients || []; draw(); }, function (e) { S.recips = []; S.err = msg(e); draw(); }); }

    function draw() {
      root.textContent = "";
      var d = S.d; if (!d) { root.appendChild(el("p", { class: "py-faint", text: "Loading pay..." })); return; }
      var wrap = el("div", { class: "py" }); root.appendChild(wrap);
      if (!d.owner) return drawMine(wrap, d);
      var c = d.cfg, test = c.connected && c.env !== "live";
      wrap.appendChild(el("div", {}, [
        el("h2", {}, ["Pay", test ? el("span", { class: "py-test", text: "Wise test mode" }) : null]),
        el("p", { class: "py-sub", text: (c.connected ? "Wise: " + c.profileName + " (" + (c.profileType === "business" ? "Business" : "Personal") + "). " : "Wise isn't connected. ") + "Mode: " + MODE_TEXT[c.mode][0] + ". Paid in the last 7 days: " + usd(d.spent7) + (c.cap ? " of your " + usd(c.cap) + " limit." : ".") }),
      ]));
      if (S.err) wrap.appendChild(el("p", { class: "py-err", text: S.err }));
      wrap.appendChild(drawTeam(d));
      wrap.appendChild(drawLog(d));
      wrap.appendChild(drawSettings(d));
    }

    function drawTeam(d) {
      var card = el("div", { class: "py-card" }, [el("h3", { text: "Team" })]);
      if (!d.members.length) { card.appendChild(el("p", { class: "py-faint", text: "Nobody on the team yet." })); return card; }
      var c = d.cfg;
      d.members.forEach(function (m) {
        var rate = el("input", { type: "number", min: "0", step: "1", value: m.rate || "", placeholder: "0", "aria-label": "Weekly rate for " + m.name });
        rate.onchange = function () { call("POST", "/member", { memberId: m.id, rate: rate.value }).then(function (r) { m.rate = r.rate; toast("Saved " + first(m.name) + "'s rate"); }, function (e) { toast(msg(e)); }); };
        var who;
        if (c.mode === "manual" || !c.connected) who = el("span", { class: "py-faint", text: c.connected ? "Record only: no Wise recipient needed" : "Connect Wise to pick who they are" });
        else if (!S.recips) who = el("span", { class: "py-faint", text: "Loading Wise recipients..." });
        else {
          who = el("select", { "aria-label": "Wise recipient for " + m.name }, [el("option", { value: "", text: S.recips.length ? "Pick their Wise recipient" : "No recipients in Wise yet" })].concat(S.recips.map(function (r) { return el("option", { value: r.id, selected: r.id === m.recipientId, text: r.name + ", " + r.currency + (r.summary ? " (" + r.summary + ")" : "") }); })));
          who.onchange = function () { call("POST", "/member", { memberId: m.id, recipientId: who.value }).then(function (r) { m.recipientId = r.recipientId; m.recipientLabel = r.recipientLabel; m.currency = r.currency; toast(r.recipientId ? first(m.name) + " is linked to " + r.recipientLabel : "Unlinked"); }, function (e) { toast(msg(e)); load(); }); };
        }
        var payBtn = el("button", { class: "py-go", type: "button", text: S.open === m.id ? "Close" : "Pay " + first(m.name), onclick: function () { S.open = S.open === m.id ? null : m.id; S.quote = null; draw(); } });
        card.appendChild(el("div", { class: "py-row" }, [
          el("div", {}, [el("div", { class: "py-name", text: m.name }), el("div", { class: "py-faint", text: m.currency ? "Paid in " + m.currency : "" })]),
          el("label", { class: "py-money" }, [el("span", { text: "$" }), rate, el("span", { text: "/wk" })]),
          who, payBtn,
        ]));
        if (S.open === m.id) card.appendChild(drawPanel(d, m));
      });
      return card;
    }

    function drawPanel(d, m) {
      var c = d.cfg, manual = c.mode === "manual";
      var amount = el("input", { type: "number", min: "1", step: "0.01", value: m.rate || "", "aria-label": "Amount in US dollars" });
      var note = el("input", { type: "text", maxlength: "200", placeholder: "Note for your records, like Week of Nov 24", "aria-label": "Note" });
      var out = el("div", { class: "py-quote" });
      var acts = el("div", { class: "py-acts" });
      var panel = el("div", { class: "py-panel" }, [el("div", { class: "py-grid2" }, [el("label", { class: "py-money" }, [el("span", { text: "$" }), amount, el("span", { text: "USD" })]), note]), out, acts]);
      amount.oninput = function () { S.quote = null; paint(); };
      function paint() {
        out.textContent = ""; acts.textContent = "";
        var a = Number(amount.value) || 0;
        if (!manual && !m.recipientId) { out.appendChild(el("span", { class: "py-warn", text: "Pick " + first(m.name) + "'s Wise recipient first." })); return; }
        if (manual) {
          out.appendChild(el("span", { text: "This records " + usd(a) + " as paid to " + m.name + ". No money moves through the app." }));
          acts.appendChild(el("button", { class: "py-go", type: "button", text: "Record " + usd(a) + " paid", disabled: !a || S.busy, onclick: function () { send(a, false); } }));
          return;
        }
        if (!S.quote) {
          acts.appendChild(el("button", { type: "button", text: "Check what " + first(m.name) + " gets", disabled: !a || S.busy, onclick: function () {
            S.busy = true; paint();
            call("POST", "/quote", { memberId: m.id, amount: a }).then(function (q) { S.busy = false; S.quote = q; S.quote.amount = a; paint(); }, function (e) { S.busy = false; paint(); out.appendChild(el("span", { class: "py-err", text: msg(e) })); });
          } }));
          return;
        }
        var q = S.quote;
        out.appendChild(el("div", {}, [el("b", { text: first(m.name) + " receives " + amt(q.targetAmount, q.currency) }), el("div", { class: "py-faint", text: "You send " + usd(q.amount) + ". Wise fee " + usd(q.fee) + ". Rate 1 USD = " + q.fx + " " + q.currency + "." + (c.env !== "live" ? " Test mode: no real money." : "") })]));
        acts.appendChild(el("button", { class: "py-go", type: "button", disabled: S.busy, text: c.mode === "auto" ? "Send " + usd(q.amount) + " to " + first(m.name) : "Set up " + usd(q.amount) + " in Wise", onclick: function () { send(q.amount, false); } }));
        acts.appendChild(el("button", { type: "button", text: "Cancel", onclick: function () { S.open = null; S.quote = null; draw(); } }));
      }
      function send(a, again) {
        if (!again && !confirm((manual ? "Record " : c.mode === "auto" ? "Send " : "Set up ") + usd(a) + (manual ? " as paid to " : " to ") + m.name + "?")) return;
        S.busy = true; paint();
        call("POST", "/send", { memberId: m.id, amount: a, note: note.value, confirm: true, again: again || undefined }).then(function (r) {
          S.busy = false; S.open = null; S.quote = null;
          toast(manual ? "Recorded" : c.mode === "auto" ? (r.warning || "Sent to Wise") : "Set up in Wise. Open Wise to pay it.");
          if (r.wiseLink) window.open(r.wiseLink, "_blank", "noopener");
          load();
        }, function (e) {
          S.busy = false; paint();
          if ((e.code === 409 || /tap Pay again/.test(msg(e))) && confirm(msg(e) + "\n\nSend a second payment?")) return send(a, true);
          out.appendChild(el("p", { class: "py-err", text: msg(e) }));
        });
      }
      paint();
      return panel;
    }

    function drawLog(d) {
      var card = el("div", { class: "py-card" }, [el("div", { class: "py-acts", style: "justify-content:space-between" }, [el("h3", { text: "Payments", style: "margin:0" }),
        d.cfg.connected ? el("button", { type: "button", text: "Check status", onclick: function () { call("POST", "/refresh", {}).then(function (r) { toast(r.updated ? "Updated " + r.updated : "Nothing changed"); load(); }, function (e) { toast(msg(e)); }); } }) : null])]);
      if (!d.log.length) { card.appendChild(el("p", { class: "py-faint", text: "No payments yet." })); return card; }
      var tb = el("tbody");
      d.log.forEach(function (r) {
        var acts = [];
        if (r.status === "incoming_payment_waiting" || r.status === "paid_manual") acts.push(el("button", { class: "py-link", type: "button", text: r.status === "paid_manual" ? "Undo" : "Cancel", onclick: function () {
          if (!confirm(r.status === "paid_manual" ? "Remove this record?" : "Cancel this payment in Wise?")) return;
          call("POST", "/cancel", { id: r.id }).then(function () { toast("Cancelled"); load(); }, function (e) { toast(msg(e)); });
        } }));
        tb.appendChild(el("tr", {}, [
          el("td", { text: day(r.at) }), el("td", { text: r.name }), el("td", { text: usd(r.amount) }),
          el("td", { class: "py-hide-sm", text: r.targetAmount ? amt(r.targetAmount, r.currency) : "" }),
          el("td", {}, [el("span", { class: "py-pill " + pillClass(r.status), text: r.statusLabel }), r.env === "sandbox" && r.mode !== "manual" ? el("span", { class: "py-faint", text: " test" }) : null, r.error ? el("div", { class: "py-faint", text: r.error }) : null]),
          el("td", { class: "py-hide-sm", text: r.note || "" }), el("td", {}, acts),
        ]));
      });
      card.appendChild(el("div", { class: "py-scroll" }, [el("table", {}, [el("thead", {}, [el("tr", {}, ["Date", "Person", "Sent", "They got", "Status", "Note", ""].map(function (h, i) { return el("th", { class: i === 3 || i === 5 ? "py-hide-sm" : null, text: h }); }))]), tb])]));
      return card;
    }

    function drawSettings(d) {
      var c = d.cfg, card = el("div", { class: "py-card" });
      card.appendChild(el("div", { class: "py-acts", style: "justify-content:space-between" }, [el("h3", { text: "Pay settings", style: "margin:0" }), el("button", { class: "py-link", type: "button", text: S.showSettings ? "Hide" : "Show", onclick: function () { S.showSettings = !S.showSettings; draw(); } })]));
      if (!S.showSettings) return card;
      // Wise connection
      if (c.connected) {
        card.appendChild(el("p", {}, ["Connected to Wise as ", el("b", { text: c.profileName }), " (" + (c.profileType === "business" ? "Business" : "Personal") + ", token ending " + c.last4 + ", " + (c.env === "live" ? "live" : "test mode") + "). "]));
        card.appendChild(el("button", { type: "button", text: "Disconnect Wise", onclick: function () { if (!confirm("Disconnect Wise? Payments already made stay in the history.")) return; call("POST", "/disconnect", {}).then(function () { S.recips = null; toast("Disconnected"); load(); }, function (e) { toast(msg(e)); }); } }));
      } else {
        var envSel = el("select", { "aria-label": "Wise environment" }, [el("option", { value: "live", text: "Live Wise account" }), el("option", { value: "sandbox", text: "Wise sandbox (only if Wise gave you sandbox access)" })]);
        var tok = el("input", { type: "password", autocomplete: "off", placeholder: "Paste your Wise API token", "aria-label": "Wise API token" });
        var note = el("p", { class: "py-faint" });
        card.appendChild(el("p", { text: "Connect your own Wise account. The app keeps your token locked and never shows it again." }));
        card.appendChild(el("ol", { class: "py-steps" }, [
          el("li", { text: "In Wise, open Settings, then Developer tools (or Integrations and tools), then API tokens, and add a token with full access." }),
          el("li", { text: "In Wise, turn off Payment approvals. Wise blocks app payments while it's on." }),
          el("li", { text: "Add each person you pay as a recipient in Wise." }),
          el("li", { text: "To test safely, use Check what they get: it asks Wise for a price and moves no money. Then send a small first payment, like $5." }),
        ]));
        card.appendChild(el("div", { class: "py-grid2", style: "margin-top:12px" }, [envSel, tok]));
        card.appendChild(el("div", { class: "py-acts", style: "margin-top:12px" }, [el("button", { class: "py-go", type: "button", text: "Connect Wise", onclick: function () {
          if (envSel.value === "live" && !confirm("Connect your live Wise account? Payments only go out when you approve each one.")) return;
          call("POST", "/connect", { token: tok.value, env: envSel.value }).then(function (r) { tok.value = ""; toast("Connected to " + r.profileName); if (r.note) alert(r.note); S.recips = null; load(); }, function (e) { note.textContent = msg(e); note.className = "py-err"; });
        } }), note]));
      }
      // mode
      var modes = el("div", { class: "py-modes", style: "margin-top:18px" });
      ["auto", "draft", "manual"].forEach(function (k) {
        var dis = k !== "manual" && !c.connected;
        var r = el("input", { type: "radio", name: "py-mode", value: k, checked: c.mode === k, disabled: dis });
        r.onchange = function () { call("POST", "/settings", { mode: k }).then(function () { toast("Mode: " + MODE_TEXT[k][0]); load(); }, function (e) { toast(msg(e)); load(); }); };
        modes.appendChild(el("label", { style: dis ? "opacity:.55" : null }, [r, el("div", {}, [el("b", { text: MODE_TEXT[k][0] }), el("small", { text: MODE_TEXT[k][1] })])]));
      });
      card.appendChild(el("h3", { text: "How payments go out", style: "margin-top:20px" })); card.appendChild(modes);
      // limit
      var cap = el("input", { type: "number", min: "0", step: "1", value: c.cap || "", placeholder: "No limit" });
      cap.onchange = function () { call("POST", "/settings", { cap: cap.value }).then(function () { toast(Number(cap.value) ? "Limit set" : "Limit off"); load(); }, function (e) { toast(msg(e)); }); };
      card.appendChild(el("h3", { text: "Safety limit", style: "margin-top:20px" }));
      card.appendChild(el("p", { class: "py-faint", text: "The most the app will pay out across everyone in any 7 days. The app refuses a payment that goes over it." }));
      card.appendChild(el("label", { class: "py-money", style: "max-width:260px" }, [el("span", { text: "$" }), cap, el("span", { text: "per 7 days" })]));
      return card;
    }

    function drawMine(wrap, d) {
      wrap.appendChild(el("div", {}, [el("h2", { text: "Your pay" }), el("p", { class: "py-sub", text: d.rate ? "Your weekly rate is " + usd(d.rate) + (d.currency ? ", paid in " + d.currency + "." : ".") : "Your pay history shows here." })]));
      var card = el("div", { class: "py-card" }, [el("h3", { text: "Payments" })]);
      if (!d.log.length) card.appendChild(el("p", { class: "py-faint", text: "No payments yet." }));
      else {
        var tb = el("tbody");
        d.log.forEach(function (r) { if (r.status === "cancelled" || r.status === "failed") return; tb.appendChild(el("tr", {}, [el("td", { text: day(r.at) }), el("td", { text: r.targetAmount ? amt(r.targetAmount, r.currency) : usd(r.amount) }), el("td", {}, [el("span", { class: "py-pill " + pillClass(r.status), text: r.statusLabel })]), el("td", { class: "py-hide-sm", text: r.note || "" })])); });
        card.appendChild(el("table", {}, [el("thead", {}, [el("tr", {}, ["Date", "Amount", "Status", "Note"].map(function (h, i) { return el("th", { class: i === 3 ? "py-hide-sm" : null, text: h }); }))]), tb]));
      }
      wrap.appendChild(card);
    }

    draw(); load();
    return { reload: load };
  }
  window.PayUI = { mount: mount };
})();
