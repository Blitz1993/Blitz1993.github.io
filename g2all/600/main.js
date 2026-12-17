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

function hostOk() {
  var m = document.getElementById('msgs') || document.getElementById('msg');
  if (m) m.innerHTML = 'GoldHEN v2.4b19 Loaded ...';
}
function hostFail() {
  var m = document.getElementById('msgs') || document.getElementById('msg');
  if (m) {
    m.innerHTML = 'Failed to Load! Restart Your Console ...';
    m.style.color = 'yellow';
  }
}
function hostAlready() {
  var m = document.getElementById('msgs') || document.getElementById('msg');
  if (m) m.innerHTML = 'GoldHEN is Already Loaded ...';
}

window.onerror = function (message, source, line, column, error) {
  let msg = message;
  if (error && error.stack) {
    msg += `\n${error.stack}`;
  } else {
    msg += `\n@${source}:${line}:${column}`;
  }
  logger.error(msg);
  hostFail();
  return true;
};

window.onunhandledrejection = function (event) {
  const err = event.reason;
  let msg = err && err.message ? err.message : String(err);
  if (err && err.stack) {
    msg += `\n${err.stack}`;
  }
  logger.error(msg);
  hostFail();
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

async function main() {
  try {
    // Original host waits for button / 5s countdown so WebKit finishes layout
    // and font init before the CSSFontFace UAF. Starting too early on page load
    // destabilizes the heap and often ends as "insufficient memory" on 6.xx.
    await new Promise(function (r) {
      if (document.readyState === 'complete') r();
      else window.addEventListener('load', r, { once: true });
    });
    await new Promise(function (r) {
      setTimeout(r, 1500);
    });

    await load_script('600/misc.js');

    version.init();
    await load_impl();

    await load_script('600/ps4/userland.js');
    await userland_main();

    await load_script('600/kernel.js');
    await kernel_main();
  } catch (e) {
    logger.error((e && e.message) || String(e));
    hostFail();
  }
}

logger.init();
main();
