const SHOW_LOG = /[?&]log=1(?:&|$)/.test(location.search);

const logger = {
  verbose: SHOW_LOG,

  init() {
    this.console = document.getElementById('console');
    if (!SHOW_LOG) {
      try {
        if (this.console) {
          this.console.setAttribute(
            'style',
            'position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;' +
              'overflow:hidden;opacity:0;pointer-events:none;',
          );
        }
      } catch (e) {}
    }
  },
  info(msg) {
    this.log('[+]', `${msg}`);
  },
  error(msg) {
    this.log('[-]', `${msg}`);
  },
  debug(msg) {
    if (this.verbose) this.log('[*]', `${msg}`);
  },
  log(prefix, msg) {
    if (!SHOW_LOG || !this.console) return;
    this.console.append(`${prefix} ${String(msg).replace(/\n/g, `\n${prefix} `)}\n`);
    this.console.scrollTop = this.console.scrollHeight;
  },
};

function setMsgs(text, color) {
  var m = document.getElementById('msgs') || document.getElementById('msg');
  if (!m) return;
  m.innerHTML = text;
  if (color) m.style.color = color;
  else m.style.color = '';
}

function hostOk() {
  setMsgs('GoldHEN v2.4b19 Loaded ...');
}
function hostFail() {
  setMsgs('Failed to Load! Restart Your Console ...', 'yellow');
}
function hostAlready() {
  setMsgs('GoldHEN is Already Loaded ...');
}

window.onerror = function (message, source, line, column, error) {
  let msg = message;
  if (error && error.stack) {
    msg += `\n${error.stack}`;
  } else {
    msg += `\n@${source}:${line}:${column}`;
  }
  logger.error(msg);
  // Do not hostFail here: OOM dialogs often fire onerror while a retry can still succeed.
  return true;
};

window.onunhandledrejection = function (event) {
  const err = event.reason;
  let msg = err && err.message ? err.message : String(err);
  if (err && err.stack) {
    msg += `\n${err.stack}`;
  }
  logger.error(msg);
};

function load_script(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => {
      reject(new Error(`Failed to load script: ${src}`));
    };
    document.head.appendChild(script);
  });
}

async function load_file(src) {
  const res = await fetch(src);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${src}`);
  }
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

function sleep(ms) {
  return new Promise(function (r) {
    setTimeout(r, ms);
  });
}

// Soft GC nudge: allocate then drop so WebKit may reclaim before a retry.
function nudgeGC() {
  try {
    var junk = [];
    for (var i = 0; i < 32; i++) junk.push(new ArrayBuffer(0x10000));
    junk = null;
  } catch (e) {}
}

async function main() {
  try {
    // Wait for full page load so CSS/SVG paint and fonts settle before UAF.
    await new Promise(function (r) {
      if (document.readyState === 'complete') r();
      else window.addEventListener('load', r, { once: true });
    });
    // Extra settle: reduces intermittent OOM on 6.xx busy host pages.
    await sleep(5000);

    setMsgs('Loading GoldHEN v2.4b19... Please Wait');

    await load_script('600/misc.js');
    version.init();
    await load_impl();

    // Userland UAF is probabilistic on 6.xx. Retry a few times instead of
    // failing hard on the first heap miss / soft OOM dialog.
    var userlandOk = false;
    var lastErr = null;
    var maxTries = 3;

    await load_script('600/ps4/userland.js');

    for (var tryN = 1; tryN <= maxTries; tryN++) {
      try {
        setMsgs(
          tryN === 1
            ? 'Loading GoldHEN v2.4b19... (userland)'
            : 'Loading GoldHEN v2.4b19... (userland retry ' + tryN + ')',
        );
        await userland_main();
        userlandOk = true;
        break;
      } catch (e) {
        lastErr = e;
        logger.error('userland try ' + tryN + ': ' + ((e && e.message) || String(e)));
        nudgeGC();
        if (tryN < maxTries) await sleep(1500);
      }
    }

    if (!userlandOk) {
      throw lastErr || new Error('userland failed');
    }

    setMsgs('Loading GoldHEN v2.4b19... (kernel)');
    await load_script('600/kernel.js');
    await kernel_main();
  } catch (e) {
    logger.error((e && e.message) || String(e));
    hostFail();
  }
}

logger.init();

// Schedule after current turn so body/#msgs exist before first setMsgs.
setTimeout(function () {
  main();
}, 0);
