(function () {
  'use strict';
  var MAX_ATTEMPTS = 40;   // ~6s at 150ms
  var attempts = 0;
  var Mermaid;             // resolved once mermaid is available

  // A diagram is anything whose surrounding <code> (or root <pre>) carries
  // the mermaid marker. We key off the data-lang attribute / className so
  // prose that happens to contain "flowchart LR" is NEVER hijacked. We only
  // select the ORIGINAL source block: never already-rendered <pre class=mermaid>
  // (mermaid's own render pass inserts those, and matching them would duplicate).
  function findDiagramBlocks() {
    var byCodeLang = document.querySelectorAll('pre code[data-lang="mermaid"]');
    var byCodeClass = document.querySelectorAll('pre code.language-mermaid');
    var byPreClass = document.querySelectorAll('pre.language-mermaid');
    return Array.prototype.slice
      .call(byCodeLang)
      .concat(Array.prototype.slice.call(byCodeClass))
      .concat(Array.prototype.slice.call(byPreClass));
  }

  function isAlreadyUpgraded(node) {
    // The rendered <pre class=mermaid> is inserted immediately after the
    // original source block; if that sibling exists, it was already upgraded.
    var host = node.tagName === 'PRE' ? node : node.parentElement;
    if (!host) return false;
    var next = host.nextElementSibling;
    return !!(next && next.classList && next.classList.contains('mermaid'));
  }

  function upgrade() {
    if (!Mermaid) return;
    var blocks = findDiagramBlocks();
    var created = 0;
    blocks.forEach(function (codeOrPre) {
      // Skip blocks that already have a rendered <pre class=mermaid> sibling.
      if (isAlreadyUpgraded(codeOrPre)) return;
      // For a <pre class="language-mermaid"> that mermaid already rendered, skip.
      if (codeOrPre.tagName === 'PRE' && codeOrPre.querySelector('svg')) return;

      var code = codeOrPre.tagName === 'PRE' ? null : codeOrPre;
      var text = (code ? code.textContent : codeOrPre.textContent).trim();
      if (!text) return;

      // Place a sibling <pre class="mermaid"> right after the original
      // and hide the original. We do NOT destroy the original, so users
      // who disable JS still see the raw source.
      var target = document.createElement('pre');
      target.className = 'mermaid';
      target.textContent = text;
      var host = code ? code.parentElement : codeOrPre;
      host.parentNode.insertBefore(target, host.nextSibling);
      host.style.display = 'none';
      created++;
    });
    if (blocks.length === 0 || created === 0) return;
    // Wait for web fonts (loaded via the theme @import) so mermaid measures
    // text with the final fonts and produces stable, readable layout.
    var doRun = function () {
      Mermaid.initialize({ startOnLoad: false, theme: 'neutral', securityLevel: 'strict' });
      Mermaid.run({ querySelector: 'pre.mermaid' }).catch(function (e) {
        console.error('Mermaid render failed', e);
        // restore originals so the user at least sees the source
        document.querySelectorAll('pre.mermaid').forEach(function (p) {
          var prev = p.previousElementSibling;
          if (prev && prev.style && prev.style.display === 'none') prev.style.display = '';
          p.remove();
        });
      });
    };
    var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    var timeout = new Promise(function (res) { setTimeout(res, 5000); });
    Promise.race([fontsReady, timeout]).then(doRun).catch(doRun);
  }

  function whenReady() {
    if (window.mermaid) {
      Mermaid = window.mermaid;
      upgrade();
      return;
    }
    if (++attempts > MAX_ATTEMPTS) {
      console.warn('Mermaid init: mermaid.min.js not loaded after ' + MAX_ATTEMPTS + ' attempts, giving up.');
      return;
    }
    setTimeout(whenReady, 150);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', whenReady);
  } else {
    whenReady();
  }
})();
