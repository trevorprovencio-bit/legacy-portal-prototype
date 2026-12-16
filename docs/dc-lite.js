/* dc-lite: runs the prototype's screen files as a plain website.
   Supports {{holes}}, <sc-for>, <sc-if>, <dc-import>, <helmet>, on* events and a DCLogic state class. */
(function () {
  'use strict';
  var BOARDS = window.__BOARDS;
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var ONLY_HOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  var instances = {};
  var mountQueue = [];
  var pending = false;
  var current = null;
  var root = document.getElementById('app');
  var templates = {};

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    var u = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, u);
    schedule();
  };
  DCLogic.prototype.forceUpdate = function () { schedule(); };
  DCLogic.prototype.renderVals = function () { return {}; };
  window.DCLogic = DCLogic;

  function schedule() {
    if (pending) return;
    pending = true;
    Promise.resolve().then(function () { pending = false; renderPage(); });
  }

  function template(name) {
    if (templates[name]) return templates[name];
    var b = BOARDS[name];
    var doc = new DOMParser().parseFromString('<!doctype html><body><x-dc>' + b.html + '</x-dc></body>', 'text/html');
    var cls = null;
    if (b.logic) {
      try { cls = new Function('DCLogic', b.logic + '\n;return Component;')(DCLogic); }
      catch (e) { console.error('Script error in ' + name, e); }
    }
    templates[name] = { nodes: Array.prototype.slice.call(doc.querySelector('x-dc').childNodes), cls: cls, defaults: b.defaults || {} };
    return templates[name];
  }

  function lookup(expr, scope) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^'.*'$|^".*"$/.test(expr)) return expr.slice(1, -1);
    var parts = expr.split('.');
    var v = scope[parts[0]];
    for (var i = 1; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, e) { var v = lookup(e, scope); return v == null ? '' : String(v); });
  }

  var TEXT_INPUT = /^(text|email|password|search|tel|url|number|)$/;
  function eventName(el, attr) {
    var ev = attr.slice(2).toLowerCase();
    if (ev === 'change') {
      var tag = el.tagName;
      if (tag === 'TEXTAREA' || (tag === 'INPUT' && TEXT_INPUT.test((el.getAttribute('type') || '').toLowerCase()))) return 'input';
    }
    return ev;
  }
  function dispatcher(e) {
    var h = e.currentTarget.__h && e.currentTarget.__h[e.type];
    if (h) h(e);
  }

  var SVGNS = 'http://www.w3.org/2000/svg';
  function renderNodes(nodes, scope, out, svg) {
    for (var i = 0; i < nodes.length; i++) renderNode(nodes[i], scope, out, svg);
    return out;
  }

  function renderNode(n, scope, out, svg) {
    if (n.nodeType === 3) { out.push(document.createTextNode(interp(n.data, scope))); return; }
    if (n.nodeType !== 1) return;
    var tag = n.tagName.toLowerCase();
    if (tag === 'helmet' || tag === 'script') return;
    if (tag === 'sc-for') {
      var list = lookup((n.getAttribute('list') || '').replace(HOLE, '$1'), scope) || [];
      var as = n.getAttribute('as') || 'item';
      for (var k = 0; k < list.length; k++) {
        var s = Object.create(scope); s[as] = list[k]; s.$index = k;
        renderNodes(n.childNodes, s, out, svg);
      }
      return;
    }
    if (tag === 'sc-if') {
      var m = ONLY_HOLE.exec(n.getAttribute('value') || '');
      if (m && lookup(m[1], scope)) renderNodes(n.childNodes, scope, out, svg);
      return;
    }
    if (tag === 'dc-import') {
      var name = n.getAttribute('name');
      var props = {};
      for (var a = 0; a < n.attributes.length; a++) {
        var at = n.attributes[a];
        if (at.name === 'name' || at.name.indexOf('hint-') === 0) continue;
        props[at.name] = interp(at.value, scope);
      }
      var wrap = document.createElement('div');
      wrap.style.display = 'contents';
      wrap.setAttribute('data-dc', name);
      var kids = renderBoard(name, props);
      for (var c = 0; c < kids.length; c++) wrap.appendChild(kids[c]);
      out.push(wrap);
      return;
    }
    var inSvg = svg || tag === 'svg';
    var el = inSvg ? document.createElementNS(SVGNS, n.tagName === 'SVG' ? 'svg' : n.localName) : document.createElement(tag);
    el.__bound = {};
    for (var j = 0; j < n.attributes.length; j++) {
      var attr = n.attributes[j];
      var an = attr.name, av = attr.value;
      if (an.indexOf('hint-') === 0) continue;
      var whole = ONLY_HOLE.exec(av);
      if (/^on[a-z]/i.test(an) && an.length > 2) {
        var fn = whole ? lookup(whole[1], scope) : null;
        var evn = eventName(el, origCase(n, an.toLowerCase()));
        if (typeof fn === 'function') { el.__h = el.__h || {}; el.__h[evn] = fn; }
        continue;
      }
      if (whole) {
        var raw = lookup(whole[1], scope);
        if (an === 'value') { el.__bound.value = raw == null ? '' : String(raw); el.value = el.__bound.value; if (tag !== 'textarea') el.setAttribute('value', el.__bound.value); continue; }
        if (an === 'checked') { el.__bound.checked = !!raw; el.checked = !!raw; if (raw) el.setAttribute('checked', ''); continue; }
        if (raw === false || raw == null) continue;
        el.setAttribute(an === 'classname' ? 'class' : an, raw === true ? '' : String(raw));
      } else {
        el.setAttribute(an, interp(av, scope));
      }
    }
    var kids2 = renderNodes(n.childNodes, scope, [], inSvg);
    if (tag === 'textarea') { if (el.__bound.value == null) el.value = kids2.map(function (t) { return t.textContent; }).join(''); }
    else for (var q = 0; q < kids2.length; q++) el.appendChild(kids2[q]);
    out.push(el);
  }

  // The HTML parser lowercases attribute names, so camelCase event names (onClick, onKeyDown) are recovered here.
  function origCase(n, an) {
    var map = { onclick: 'onClick', onchange: 'onChange', onkeydown: 'onKeyDown', oninput: 'onInput', onfocus: 'onFocus', onblur: 'onBlur', onsubmit: 'onSubmit', onmouseenter: 'onMouseEnter' };
    return map[an] || an;
  }

  function renderBoard(name, props) {
    var t = template(name);
    var key = name + '|' + JSON.stringify(props || {});
    var inst = instances[key];
    if (!inst && t.cls) {
      var p = Object.assign({}, t.defaults, props);
      inst = new t.cls(p);
      inst.props = p;
      if (!inst.state) inst.state = {};
      instances[key] = inst;
      mountQueue.push(inst);
    }
    var vals = {};
    if (inst) {
      try { vals = inst.renderVals() || {}; } catch (e) { console.error('Render error in ' + name, e); }
    }
    return renderNodes(t.nodes, vals, []);
  }

  /* Update the live page in place, so focus, typing, scroll and animations survive a state change. */
  function morph(oldParent, newKids) {
    var olds = Array.prototype.slice.call(oldParent.childNodes);
    for (var i = 0; i < newKids.length; i++) {
      var o = olds[i], nw = newKids[i];
      if (!o) { oldParent.appendChild(nw); continue; }
      if (o.nodeType !== nw.nodeType || (o.nodeType === 1 && o.tagName !== nw.tagName)) { oldParent.replaceChild(nw, o); continue; }
      if (o.nodeType === 3) { if (o.data !== nw.data) o.data = nw.data; continue; }
      if (o.nodeType !== 1) continue;
      var na = nw.attributes, oa = o.attributes, k;
      for (k = oa.length - 1; k >= 0; k--) if (!nw.hasAttribute(oa[k].name)) o.removeAttribute(oa[k].name);
      for (k = 0; k < na.length; k++) if (o.getAttribute(na[k].name) !== na[k].value) o.setAttribute(na[k].name, na[k].value);
      var b = nw.__bound || {};
      if ('value' in b && o.value !== b.value) o.value = b.value;
      if ('checked' in b && o.checked !== b.checked) o.checked = b.checked;
      var types = {};
      Object.keys(o.__h || {}).forEach(function (t) { types[t] = 1; });
      Object.keys(nw.__h || {}).forEach(function (t) { types[t] = 1; });
      o.__h = nw.__h;
      Object.keys(types).forEach(function (t) { if (!o['__l_' + t]) { o.addEventListener(t, dispatcher); o['__l_' + t] = 1; } });
      if (o.tagName !== 'TEXTAREA') morph(o, Array.prototype.slice.call(nw.childNodes));
    }
    for (var r = olds.length - 1; r >= newKids.length; r--) if (olds[r]) oldParent.removeChild(olds[r]);
  }
  function wire(node) {
    if (node.nodeType !== 1) return;
    if (node.__h) Object.keys(node.__h).forEach(function (t) { if (!node['__l_' + t]) { node.addEventListener(t, dispatcher); node['__l_' + t] = 1; } });
    for (var i = 0; i < node.childNodes.length; i++) wire(node.childNodes[i]);
  }

  function renderPage() {
    if (!current) return;
    var kids = renderBoard(current, {});
    var stage = root.firstElementChild;
    if (!stage || stage.getAttribute('data-board') !== current) {
      root.innerHTML = '';
      stage = document.createElement('div');
      stage.setAttribute('data-board', current);
      stage.className = BOARDS[current].phone ? 'stage phone' : 'stage';
      root.appendChild(stage);
    }
    morph(stage, kids);
    wire(stage);
    var q = mountQueue; mountQueue = [];
    q.forEach(function (inst) { if (inst.componentDidMount) try { inst.componentDidMount(); } catch (e) { console.error(e); } });
  }

  function setHelmets(name) {
    document.querySelectorAll('[data-helmet]').forEach(function (n) { n.parentNode.removeChild(n); });
    var seen = {};
    (function add(n) {
      if (seen[n]) return; seen[n] = 1;
      var b = BOARDS[n];
      if (b.helmet) {
        var holder = document.createElement('div');
        holder.innerHTML = b.helmet;
        Array.prototype.slice.call(holder.children).forEach(function (c) { c.setAttribute('data-helmet', n); document.head.appendChild(c); });
      }
      (b.imports || []).forEach(add);
    })(name);
  }

  function go(name) {
    if (!BOARDS[name]) name = 'Main';
    Object.keys(instances).forEach(function (k) { var i = instances[k]; if (i.componentWillUnmount) try { i.componentWillUnmount(); } catch (e) {} });
    instances = {}; mountQueue = [];
    current = name;
    document.title = BOARDS[name].title + ' · Cedar Grove Co-op prototype';
    setHelmets(name);
    root.innerHTML = '';
    renderPage();
    window.scrollTo(0, 0);
    if (window.__onScreen) window.__onScreen(name);
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    var m = /^\/?([A-Za-z0-9_-]+)\.dc\.html$/.exec(href);
    if (m) { e.preventDefault(); location.hash = '#/' + m[1]; return; }
    if (href === '#' || href === '') { e.preventDefault(); return; }
    if (/^https?:/.test(href)) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
  });
  function fromHash() { var m = /^#\/([A-Za-z0-9_-]+)/.exec(location.hash); go(m ? m[1] : 'Main'); }
  window.addEventListener('hashchange', fromHash);
  window.__go = function (n) { location.hash = '#/' + n; };
  fromHash();
})();
