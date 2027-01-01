/* Nexora Lab — Core IDE: python-compat-a
 * بدائل متصفح موثّقة لوحدات قياسية لا تعمل أصلية في Pyodide:
 * antigravity وpty وtty (ومعها termios shim الذي تعتمد عليه tty،
 * وdbm بنسخة dumbdbm نقية لأن dbm غير موجودة أصلاً في فهرس
 * Pyodide 0.26.4 — لا حزمة loadPackage لها، وdbm.gnu/ndbm غير
 * متاحتين).
 * الوحدة تصدّر PYTHON_COMPAT_A_SOURCE: مصدر Python يُنفَّذ مرة
 * واحدة داخل Pyodide قبل كود المستخدم فيحقن sys.modules.
 * لا نشر، لا لمس وحدات AI، لا تعديل index.html من هذه المهمة؛
 * التوصيل داخل التطبيق خطوة لاحقة بموافقة محمد.
 * حدود صادقة:
 *  - antigravity: يفتح xkcd عبر window.open إن وُجدت نافذة،
 *    وإلا يسجّل الرابط في antigravity.opened_urls ولا يدّعي فتحاً.
 *  - pty: لا fork ولا ptmx في المتصفح. openpty بأنبوبين حقيقيين
 *    (os.pipe) داخل FS: الزوج المرجَع (master, slave) هو طرفا
 *    قناة master→slave (os.write(master) ثم os.read(slave))،
 *    والقناة العكسية slave→master أطرافها متاحة عبر
 *    pty.reverse_fds(master) أو pty.write_slave/pty.read_master.
 *    القراءة غير حاجبة (BlockingIOError عند الفراغ) حتى لا
 *    يتجمد المتصفح. fork/spawn/login_tty ترفع OSError موثقة.
 *  - tty/termios: حالة طرفية محفوظة لكل fd في الذاكرة،
 *    setraw/setcbreak بنفس منطق CPython فوقها. لا جهاز حقيقي.
 *  - dbm: واجهة dumbdbm (open/whichdb وقاموس bytes) بملفي
 *    .dat/.dir؛ صيغة الملف ليست صيغة gdbm ولا تُقرأ به.
 */
(function () {
  'use strict';

  var PYTHON_COMPAT_A_SOURCE = `
# Nexora Lab python-compat-a: antigravity / pty / tty (+termios, dbm.dumb)
import sys as _sys
if _sys.platform in ("emscripten", "wasi"):
    import os as _os, types as _types, copy as _copy, errno as _errno

    def _nx_make_module(_name, _attrs):
        _mod = _types.ModuleType(_name)
        _mod.__dict__.update(_attrs)
        _sys.modules[_name] = _mod
        return _mod

    # ---------- termios shim (حالة لكل fd في الذاكرة) ----------
    class _TermiosError(OSError):
        pass

    _TC = {
        "IGNBRK": 1, "BRKINT": 2, "IGNPAR": 4, "PARMRK": 8, "INPCK": 16,
        "ISTRIP": 32, "INLCR": 64, "IGNCR": 128, "ICRNL": 256, "IUCLC": 512,
        "IXON": 1024, "IXANY": 2048, "IXOFF": 4096, "IMAXBEL": 8192, "IUTF8": 16384,
        "OPOST": 1, "ONLCR": 2, "OCRNL": 8, "ONOCR": 16, "ONLRET": 32,
        "CSIZE": 48, "CS5": 0, "CS6": 16, "CS7": 32, "CS8": 48, "CSTOPB": 64,
        "CREAD": 128, "PARENB": 256, "PARODD": 512, "HUPCL": 1024, "CLOCAL": 2048,
        "ISIG": 1, "ICANON": 2, "ECHO": 8, "ECHOE": 16, "ECHOK": 32,
        "ECHONL": 64, "NOFLSH": 128, "TOSTOP": 256, "IEXTEN": 32768,
        "VINTR": 0, "VQUIT": 1, "VERASE": 2, "VKILL": 3, "VEOF": 4,
        "VTIME": 5, "VMIN": 6, "VSWTC": 7, "VSTART": 8, "VSTOP": 9,
        "VSUSP": 10, "VEOL": 11, "VREPRINT": 12, "VDISCARD": 13,
        "VWERASE": 14, "VLNEXT": 15, "VEOL2": 16,
        "TCSANOW": 0, "TCSADRAIN": 1, "TCSAFLUSH": 2,
        "TCIFLUSH": 0, "TCOFLUSH": 1, "TCIOFLUSH": 2,
        "TCOOFF": 0, "TCOON": 1, "TCIOFF": 2, "TCION": 3,
        "B0": 0, "B50": 1, "B75": 2, "B110": 3, "B134": 4, "B150": 5,
        "B200": 6, "B300": 7, "B600": 8, "B1200": 9, "B1800": 10,
        "B2400": 11, "B4800": 12, "B9600": 13, "B19200": 14, "B38400": 15,
        "B57600": 4097, "B115200": 4098, "B230400": 4099,
        "NCCS": 32, "TIOCGWINSZ": 21523, "TIOCSWINSZ": 21524,
    }
    _termios_attrs = {}
    _termios_winsize = {}
    _termios_last_when = {}

    def _nx_fd_key(fd):
        return fd.fileno() if hasattr(fd, "fileno") else int(fd)

    def _nx_default_attrs():
        cc = [b"\\x03", b"\\x1c", b"\\x7f", b"\\x15", b"\\x04", 0, 1,
              b"\\x00", b"\\x11", b"\\x13", b"\\x1a", b"\\x00", b"\\x12",
              b"\\x0f", b"\\x17", b"\\x16", b"\\x00"] + [b"\\x00"] * 15
        return [_TC["ICRNL"] | _TC["IXON"] | _TC["BRKINT"] | _TC["INPCK"] | _TC["ISTRIP"],
                _TC["OPOST"] | _TC["ONLCR"],
                _TC["CS8"] | _TC["CREAD"] | _TC["CLOCAL"],
                _TC["ISIG"] | _TC["ICANON"] | _TC["ECHO"] | _TC["ECHOE"] | _TC["IEXTEN"],
                _TC["B9600"], _TC["B9600"], cc]

    def _nx_check_fd(fd):
        key = _nx_fd_key(fd)
        if key not in _termios_attrs:
            try:
                _os.fstat(key)
            except OSError as exc:
                # أنابيب Emscripten: fstat يفشل بـENOENT رغم أن fd حي؛
                # EBADF وحده يعني fd غير موجود فعلاً.
                if exc.errno == _errno.EBADF:
                    raise _TermiosError(_errno.EBADF, "Bad file descriptor", key)
            _termios_attrs[key] = _nx_default_attrs()
        return key

    def _tcgetattr(fd):
        return _copy.deepcopy(_termios_attrs[_nx_check_fd(fd)])

    def _tcsetattr(fd, when, attrs):
        key = _nx_check_fd(fd)
        if len(attrs) != 7:
            raise _TermiosError(_errno.EINVAL, "termios attrs must have 7 items")
        _termios_attrs[key] = _copy.deepcopy(list(attrs))
        _termios_last_when[key] = when

    def _tc_noop(fd, *args):
        _nx_check_fd(fd)
        return None

    def _tcgetwinsize(fd):
        return _termios_winsize.get(_nx_check_fd(fd), (24, 80))

    def _tcsetwinsize(fd, winsize):
        rows, cols = int(winsize[0]), int(winsize[1])
        _termios_winsize[_nx_check_fd(fd)] = (rows, cols)

    _termios_mod = _nx_make_module("termios", dict(
        _TC, error=_TermiosError, tcgetattr=_tcgetattr, tcsetattr=_tcsetattr,
        tcdrain=lambda fd: _tc_noop(fd), tcflush=_tc_noop, tcflow=_tc_noop,
        tcsendbreak=_tc_noop, tcgetwinsize=_tcgetwinsize,
        tcsetwinsize=_tcsetwinsize,
        __doc__="Nexora browser shim: per-fd terminal state in memory, no real device."))

    # ---------- tty (نفس منطق CPython فوق الـshim) ----------
    def _cfmakeraw(mode):
        mode[0] &= ~(_TC["IGNBRK"] | _TC["BRKINT"] | _TC["IGNPAR"] | _TC["PARMRK"] |
                     _TC["INPCK"] | _TC["ISTRIP"] | _TC["INLCR"] | _TC["IGNCR"] |
                     _TC["ICRNL"] | _TC["IXON"] | _TC["IXANY"] | _TC["IXOFF"])
        mode[1] &= ~_TC["OPOST"]
        mode[2] &= ~(_TC["PARENB"] | _TC["CSIZE"])
        mode[2] |= _TC["CS8"]
        mode[3] &= ~(_TC["ECHO"] | _TC["ECHOE"] | _TC["ECHOK"] | _TC["ECHONL"] |
                     _TC["ICANON"] | _TC["IEXTEN"] | _TC["ISIG"] | _TC["NOFLSH"] |
                     _TC["TOSTOP"])
        mode[6] = list(mode[6])
        mode[6][_TC["VMIN"]] = 1
        mode[6][_TC["VTIME"]] = 0

    def _cfmakecbreak(mode):
        mode[3] &= ~(_TC["ECHO"] | _TC["ICANON"])
        mode[6] = list(mode[6])
        mode[6][_TC["VMIN"]] = 1
        mode[6][_TC["VTIME"]] = 0

    def _setraw(fd, when=_TC["TCSAFLUSH"]):
        mode = _tcgetattr(fd)
        new = list(mode)
        _cfmakeraw(new)
        _tcsetattr(fd, when, new)
        return mode

    def _setcbreak(fd, when=_TC["TCSAFLUSH"]):
        mode = _tcgetattr(fd)
        new = list(mode)
        _cfmakecbreak(new)
        _tcsetattr(fd, when, new)
        return mode

    _nx_make_module("tty", {
        "IFLAG": 0, "OFLAG": 1, "CFLAG": 2, "LFLAG": 3,
        "ISPEED": 4, "OSPEED": 5, "CC": 6,
        "cfmakeraw": _cfmakeraw, "cfmakecbreak": _cfmakecbreak,
        "setraw": _setraw, "setcbreak": _setcbreak,
        "__all__": ["cfmakeraw", "cfmakecbreak", "setraw", "setcbreak"],
        "__doc__": "Nexora browser tty over the termios shim."})

    # ---------- pty (أنبوبان حقيقيان، بلا fork/ptmx) ----------
    _pty_pairs = {}

    def _pty_openpty():
        slave_read, master_write = _os.pipe()
        master_read, slave_write = _os.pipe()
        for fd in (slave_read, master_write, master_read, slave_write):
            try:
                _os.set_blocking(fd, False)
            except Exception:
                pass
        pair = {"master": master_write, "slave": slave_read,
                "master_read": master_read, "slave_write": slave_write}
        _pty_pairs[master_write] = pair
        _pty_pairs[slave_read] = pair
        return master_write, slave_read

    def _pty_pair(fd):
        pair = _pty_pairs.get(_nx_fd_key(fd))
        if pair is None:
            raise OSError(_errno.EINVAL, "fd is not a Nexora pty pair end", fd)
        return pair

    def _pty_reverse_fds(fd):
        pair = _pty_pair(fd)
        return pair["master_read"], pair["slave_write"]

    def _pty_read_master(fd, n=1024):
        return _os.read(_pty_pair(fd)["master_read"], n)

    def _pty_write_slave(fd, data):
        return _os.write(_pty_pair(fd)["slave_write"], data)

    def _pty_close_pair(fd):
        pair = _pty_pair(fd)
        for key in ("master", "slave", "master_read", "slave_write"):
            try:
                _os.close(pair[key])
            except OSError:
                pass
        _pty_pairs.pop(pair["master"], None)
        _pty_pairs.pop(pair["slave"], None)
        for key in ("master", "slave", "master_read", "slave_write"):
            _termios_attrs.pop(pair[key], None)
            _termios_winsize.pop(pair[key], None)

    def _pty_no_fork(*args, **kwargs):
        raise OSError(_errno.ENOSYS,
                      "pty.fork/spawn/login_tty غير متاحة في المتصفح: لا fork ولا ptmx")

    _nx_make_module("pty", {
        "openpty": _pty_openpty, "fork": _pty_no_fork, "spawn": _pty_no_fork,
        "login_tty": _pty_no_fork,
        "reverse_fds": _pty_reverse_fds, "read_master": _pty_read_master,
        "write_slave": _pty_write_slave, "close_pair": _pty_close_pair,
        "get_winsize": _tcgetwinsize, "set_winsize": _tcsetwinsize,
        "STDIN_FILENO": 0, "STDOUT_FILENO": 1, "STDERR_FILENO": 2,
        "__doc__": ("Nexora browser pty: openpty returns (master, slave) ends of a "
                    "real os.pipe master->slave channel; reverse channel via "
                    "reverse_fds/read_master/write_slave. No fork/ptmx.")})

    # ---------- antigravity (window.open إن وُجدت، وإلا تسجيل) ----------
    _ag_opened_urls = []
    _ag_state = {"last_url": None, "opened_via": None}

    def _ag_try_window(url):
        try:
            import js as _js
            win = getattr(_js, "window", None)
            if win is not None and hasattr(win, "open"):
                win.open(url, "_blank")
                return "window.open"
        except Exception:
            pass
        return None

    def _ag_open_url(url="https://xkcd.com/353/"):
        via = _ag_try_window(url)
        _ag_opened_urls.append(url)
        _ag_state["last_url"] = url
        _ag_state["opened_via"] = via
        return via is not None

    def _ag_geohash(latitude, longitude, datedow):
        import hashlib as _hashlib
        h = _hashlib.md5(datedow, usedforsecurity=False).hexdigest()
        p, q = [("%f" % float.fromhex("0." + x)) for x in (h[:16], h[16:32])]
        print("%d%s %d%s" % (latitude, p[1:], longitude, q[1:]))

    _ag_mod = _nx_make_module("antigravity", {
        "geohash": _ag_geohash, "open_url": _ag_open_url,
        "opened_urls": _ag_opened_urls, "state": _ag_state,
        "url": "https://xkcd.com/353/",
        "__doc__": "Nexora browser antigravity: window.open if present, else recorded."})
    _ag_open_url()

    # ---------- dbm (dumbdbm نقي؛ لا gdbm في Pyodide) ----------
    import pickle as _pickle

    class _DbmError(OSError):
        pass

    class _DumbDbm:
        def __init__(self, filename, flag="r"):
            self._filename = str(filename)
            self._dat = self._filename + ".dat"
            self._dir = self._filename + ".dir"
            self._closed = False
            if flag == "n":
                self._data = {}
                self.sync()
            elif flag == "w":
                self._data = {}
                self.sync()
            elif flag in ("c", "r"):
                if _os.path.exists(self._dat):
                    with open(self._dat, "rb") as fh:
                        self._data = _pickle.load(fh)
                elif flag == "c":
                    self._data = {}
                    self.sync()
                else:
                    raise _DbmError(_errno.ENOENT, "dbm file does not exist", self._dat)
            else:
                raise _DbmError(_errno.EINVAL, "bad dbm flag: " + str(flag))

        @staticmethod
        def _key(key):
            return key if isinstance(key, bytes) else str(key).encode("utf-8")

        def sync(self):
            tmp = self._dat + ".tmp"
            with open(tmp, "wb") as fh:
                _pickle.dump(self._data, fh, protocol=4)
            _os.replace(tmp, self._dat)
            with open(self._dir, "w", encoding="utf-8") as fh:
                fh.write("nexora-dumbdbm %d keys\\n" % len(self._data))

        def __getitem__(self, key):
            return self._data[self._key(key)]

        def __setitem__(self, key, value):
            self._data[self._key(key)] = self._key(value)
            self.sync()

        def __delitem__(self, key):
            del self._data[self._key(key)]
            self.sync()

        def __contains__(self, key):
            return self._key(key) in self._data

        def __iter__(self):
            return iter(list(self._data.keys()))

        def __len__(self):
            return len(self._data)

        def keys(self):
            return list(self._data.keys())

        def values(self):
            return list(self._data.values())

        def items(self):
            return list(self._data.items())

        def get(self, key, default=None):
            return self._data.get(self._key(key), default)

        def close(self):
            if not self._closed:
                self.sync()
                self._closed = True

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            self.close()
            return False

    def _dbm_open(filename, flag="r", mode=0o666):
        return _DumbDbm(filename, flag)

    def _dbm_whichdb(filename):
        filename = str(filename)
        if _os.path.exists(filename + ".dat"):
            return "dbm.dumb"
        if _os.path.exists(filename):
            return ""
        return None

    _dbm_mod = _nx_make_module("dbm", {
        "open": _dbm_open, "whichdb": _dbm_whichdb, "error": _DbmError,
        "_defaultmod": None, "__path__": [],
        "__doc__": "Nexora dumbdbm: pure-python dbm.dumb API; dbm.gnu/ndbm unavailable."})
    _dumb_mod = _nx_make_module("dbm.dumb", {
        "open": _dbm_open, "error": _DbmError, "_Database": _DumbDbm,
        "__doc__": "Nexora pure-python dumbdbm."})
    _dbm_mod.dumb = _dumb_mod
`;

  var api = { PYTHON_COMPAT_A_SOURCE: PYTHON_COMPAT_A_SOURCE };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.PYTHON_COMPAT_A_SOURCE = PYTHON_COMPAT_A_SOURCE;
    window.NXPythonCompatA = api;
  }
})();
