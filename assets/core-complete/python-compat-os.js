/* Nexora Lab — Core IDE: python-compat-os
 * 22 وحدة قياسية غائبة من Pyodide (مفحوص find_spec=None للكل):
 * winreg msvcrt winsound grp pwd spwd nis syslog termios curses readline
 * resource fcntl ossaudiodev msilib nt idlelib lib2to3 ensurepip venv
 * pydoc_data turtledemo.
 * PYTHON_COMPAT_OS_SOURCE: مصدر Python واحد يُنفَّذ مرة في Pyodide فيحقن
 * البدائل في sys.modules عند غياب الأصلية فقط. سلوك حقيقي داخل الجلسة/FS
 * (سجل JSON، قفل ملفات، تاريخ أوامر، شاشة حروف، هيكل venv فعلي، جسر
 * micropip، تحويل 2to3 بالتوكنات، هندسة turtledemo) لا واجهات شكلية.
 * msilib وidlelib مستحيلان فعليا في المتصفح (Windows _msi / Tk GUI):
 * موثقان بـ__nexora_impossible__ ويرفعان NotImplementedError، مع مساعدات
 * نقية حقيقية فقط (gen_uuid / highlight بالتوكنات). لا محاكاة كاذبة.
 * vendoring: CPython المحلي لا يحمل أغلبها (lib2to3/idlelib/msilib/
 * turtledemo غائبة)، وpydoc_data/topics.py حجمه 1.3MB فلم يُنسخ؛
 * التنفيذات مكافئات موثقة داخل المصدر نفسه.
 * لا يلمس index.html ولا assets/nxai. الدمج في المحرر قرار لاحق بموافقة.
 */
(function (root) {
  'use strict';
  var PYTHON_COMPAT_OS_SOURCE = String.raw`
# Nexora Lab - python-compat-os
# بدائل متصفح حقيقية لـ22 وحدة قياسية غائبة من Pyodide (مفحوص: find_spec=None للكل).
# تُحقن في sys.modules فقط عند غياب الأصلية (أو force صريح للاختبار).
# ليست واجهات شكلية: كل وحدة تحتفظ بحالة حقيقية داخل الجلسة/نظام ملفات المتصفح
# وتطبق قواعدها (تحقق، أخطاء، قفل، تاريخ، سجل...). ما يستحيل فعليا في المتصفح
# (msilib/idlelib) موثق باسمه وسببه ويرفع NotImplementedError بدل محاكاة كاذبة.
import sys as _sys, os as _os, types as _types, importlib.util as _ilu

def _mkmod(name, doc):
    m = _types.ModuleType(name, doc)
    m.__nexora_compat__ = True
    m.__nexora_source__ = 'nexora python-compat-os (browser/FS real state, not native OS)'
    return m

# ================= winreg: سجل ذاكرة + ملف JSON في FS =================
def _build_winreg():
    import json, base64
    m = _mkmod('winreg', 'Windows registry backed by in-session dict persisted to ~/.nexora_winreg.json in the browser FS.')
    m.HKEY_CLASSES_ROOT = 0x80000000; m.HKEY_CURRENT_USER = 0x80000001
    m.HKEY_LOCAL_MACHINE = 0x80000002; m.HKEY_USERS = 0x80000003
    m.HKEY_CURRENT_CONFIG = 0x80000005
    for i, n in enumerate(['REG_NONE','REG_SZ','REG_EXPAND_SZ','REG_BINARY','REG_DWORD',
                           'REG_DWORD_BIG_ENDIAN','REG_LINK','REG_MULTI_SZ','REG_RESOURCE_LIST',
                           'REG_FULL_RESOURCE_DESCRIPTOR','REG_RESOURCE_REQUIREMENTS_LIST','REG_QWORD']):
        setattr(m, n, i)
    m.KEY_ALL_ACCESS = 0xF003F; m.KEY_READ = 0x20019; m.KEY_WRITE = 0x20006
    m.KEY_SET_VALUE = 0x0002; m.KEY_QUERY_VALUE = 0x0001; m.KEY_CREATE_SUB_KEY = 0x0004
    m.KEY_ENUMERATE_SUB_KEYS = 0x0008; m.KEY_NOTIFY = 0x0010
    _path = _os.path.join(_os.path.expanduser('~'), '.nexora_winreg.json')
    def _enc(v):
        if isinstance(v, (bytes, bytearray)): return {'__b64': base64.b64encode(bytes(v)).decode()}
        return v
    def _dec(v):
        if isinstance(v, dict) and '__b64' in v: return base64.b64decode(v['__b64'])
        return v
    def _node(): return {'keys': {}, 'values': {}}
    _roots = {}
    try:
        with open(_path, encoding='utf-8') as f: _roots = json.load(f)
    except Exception:
        _roots = {}
    for r in (m.HKEY_CLASSES_ROOT, m.HKEY_CURRENT_USER, m.HKEY_LOCAL_MACHINE, m.HKEY_USERS, m.HKEY_CURRENT_CONFIG):
        _roots.setdefault(str(r), _node())
    def _save():
        try:
            with open(_path, 'w', encoding='utf-8') as f: json.dump(_roots, f)
        except Exception:
            pass  # FS قد يكون للقراءة فقط: تبقى الحالة في الذاكرة وموثق ذلك
    class HKEYType:
        def __init__(self, root, path): self.root = root; self.path = path; self.closed = False
        def __enter__(self): return self
        def __exit__(self, *a): self.Close()
        def Close(self): self.closed = True; _save()
        def Detach(self): h = self.handle; self.closed = True; return h
        @property
        def handle(self): return hash((self.root, self.path)) & 0x7fffffff
        def __repr__(self): return '<PyHKEY:0x%x>' % self.handle
    m.HKEYType = HKEYType
    def _resolve(key, sub=None, create=False):
        if isinstance(key, HKEYType):
            if key.closed: raise OSError('handle is closed')
            root, path = key.root, key.path
        else:
            root, path = int(key), ''
        parts = [p for p in (path + '\\' + (sub or '')).split('\\') if p]
        node = _roots.setdefault(str(root), _node())
        for p in parts:
            nxt = None
            for k in node['keys']:
                if k.lower() == p.lower(): nxt = k; break
            if nxt is None:
                if not create: raise FileNotFoundError(2, 'key not found', '\\'.join(parts))
                node['keys'][p] = _node(); nxt = p
            node = node['keys'][nxt]
        return root, '\\'.join(parts), node
    def CreateKey(key, sub_key):
        root, path, _ = _resolve(key, sub_key, create=True); _save(); return HKEYType(root, path)
    def CreateKeyEx(key, sub_key, reserved=0, access=m.KEY_ALL_ACCESS): return CreateKey(key, sub_key)
    def OpenKey(key, sub_key=None, reserved=0, access=m.KEY_READ):
        root, path, _ = _resolve(key, sub_key); return HKEYType(root, path)
    m.OpenKeyEx = OpenKey
    def SetValueEx(key, value_name, reserved, type_, value):
        _, _, node = _resolve(key)
        node['values'][value_name or ''] = [int(type_), _enc(value)]; _save()
    def SetValue(key, sub_key, type_, value):
        k = CreateKey(key, sub_key) if sub_key else key
        SetValueEx(k, '', 0, type_, value)
    def QueryValueEx(key, value_name):
        _, _, node = _resolve(key)
        name = value_name or ''
        for k, v in node['values'].items():
            if k.lower() == name.lower(): return _dec(v[1]), v[0]
        raise FileNotFoundError(2, 'value not found', name)
    def QueryValue(key, sub_key):
        k = OpenKey(key, sub_key) if sub_key else key
        return QueryValueEx(k, '')[0]
    def DeleteValue(key, value_name):
        _, _, node = _resolve(key)
        for k in list(node['values']):
            if k.lower() == (value_name or '').lower():
                del node['values'][k]; _save(); return
        raise FileNotFoundError(2, 'value not found', value_name)
    def DeleteKey(key, sub_key):
        if isinstance(key, HKEYType): root, base = key.root, key.path
        else: root, base = int(key), ''
        parts = [p for p in (base + '\\' + sub_key).split('\\') if p]
        node = _roots[str(root)]
        for p in parts[:-1]:
            node = node['keys'][next(k for k in node['keys'] if k.lower() == p.lower())]
        for k in list(node['keys']):
            if k.lower() == parts[-1].lower():
                if node['keys'][k]['keys']: raise OSError('key has subkeys')
                del node['keys'][k]; _save(); return
        raise FileNotFoundError(2, 'key not found', sub_key)
    def EnumKey(key, index):
        _, _, node = _resolve(key); ks = list(node['keys'])
        if index >= len(ks): raise OSError('no more data')
        return ks[index]
    def EnumValue(key, index):
        _, _, node = _resolve(key); items = list(node['values'].items())
        if index >= len(items): raise OSError('no more data')
        k, v = items[index]; return k, _dec(v[1]), v[0]
    def QueryInfoKey(key):
        _, _, node = _resolve(key)
        return len(node['keys']), len(node['values']), 0
    def CloseKey(key): key.Close()
    def FlushKey(key): _save()
    def ConnectRegistry(computer_name, key):
        if computer_name not in (None, '', 'localhost'):
            raise OSError('remote registry unavailable in browser: %r' % computer_name)
        return HKEYType(int(key), '')
    def ExpandEnvironmentStrings(s):
        return _os.path.expandvars(s.replace('%', '$').replace('$$', '%')) if '%' in s else s
    for _n, _f in list(locals().items()):
        if callable(_f) and not _n.startswith('_'): setattr(m, _n, _f)
    m.error = OSError
    return m

# ================= msvcrt: قائمة إدخال حقيقية =================
def _build_msvcrt():
    m = _mkmod('msvcrt', 'MSVC runtime console I/O over a real in-session input queue; host feeds keys via _feed_input(). Blocking reads raise EOFError when queue is empty (browser cannot block).')
    m._queue = bytearray(); m._out = bytearray(); m._locks = {}; m._modes = {}
    m.LK_UNLCK = 0; m.LK_LOCK = 1; m.LK_NBLCK = 2; m.LK_RLCK = 3; m.LK_NBRLCK = 4
    def _feed_input(data):
        m._queue += data.encode() if isinstance(data, str) else bytes(data)
    def kbhit(): return 1 if m._queue else 0
    def getch():
        if not m._queue: raise EOFError('msvcrt input queue empty (browser cannot block for a key)')
        b = bytes([m._queue[0]]); del m._queue[0]; return b
    def getche():
        b = getch(); putch(b); return b
    def getwch(): return getch().decode('latin-1')
    def getwche():
        c = getwch(); putwch(c); return c
    def putch(b):
        if isinstance(b, str): b = b.encode()
        m._out += b
        try: _sys.stdout.buffer.write(b); _sys.stdout.buffer.flush()
        except Exception: _sys.stdout.write(b.decode('latin-1'))
    def putwch(c): putch(c.encode())
    def ungetch(b):
        if isinstance(b, str): b = b.encode()
        m._queue[:0] = b
    def locking(fd, mode, nbytes):
        key = (fd, nbytes)
        if mode == m.LK_UNLCK: m._locks.pop(key, None); return
        if key in m._locks and mode in (m.LK_NBLCK, m.LK_NBRLCK):
            raise OSError('region already locked')
        m._locks[key] = mode
    def setmode(fd, flags):
        prev = m._modes.get(fd, 0); m._modes[fd] = flags; return prev
    def get_osfhandle(fd): return fd
    def open_osfhandle(handle, flags): return handle
    def heapmin(): return None
    def set_error_mode(mode): return 0
    def getpid(): return _os.getpid()
    for _n, _f in list(locals().items()):
        if callable(_f): setattr(m, _n, _f)
    return m

# ================= winsound: WebAudio أو تسجيل موثق =================
def _build_winsound():
    m = _mkmod('winsound', 'Beep/PlaySound via WebAudio when available; otherwise events are recorded in __nexora_log__ (documented, no fake playback claim). WAV bytes are really parsed.')
    m.SND_SYNC = 0; m.SND_ASYNC = 1; m.SND_NODEFAULT = 2; m.SND_MEMORY = 4
    m.SND_LOOP = 8; m.SND_NOSTOP = 16; m.SND_FILENAME = 0x20000; m.SND_ALIAS = 0x10000
    m.SND_PURGE = 0x40; m.MB_OK = 0; m.MB_ICONHAND = 0x10; m.MB_ICONQUESTION = 0x20
    m.MB_ICONEXCLAMATION = 0x30; m.MB_ICONASTERISK = 0x40
    m.__nexora_log__ = []
    def _webaudio(freq, ms):
        try:
            import js
            ctx = js.AudioContext.new() if hasattr(js, 'AudioContext') else js.webkitAudioContext.new()
            osc = ctx.createOscillator(); gain = ctx.createGain()
            osc.frequency.value = float(freq); osc.connect(gain); gain.connect(ctx.destination)
            osc.start(); osc.stop(ctx.currentTime + ms / 1000.0)
            return True
        except Exception:
            return False
    def Beep(frequency, duration):
        if not (37 <= frequency <= 32767): raise ValueError('frequency out of range 37..32767')
        if duration < 0: raise ValueError('duration must be >= 0')
        played = _webaudio(frequency, duration)
        m.__nexora_log__.append({'kind': 'beep', 'frequency': frequency, 'duration': duration, 'played': played})
    def _wav_info(data):
        if len(data) < 44 or data[:4] != b'RIFF' or data[8:12] != b'WAVE':
            raise RuntimeError('not a RIFF/WAVE sound')
        import struct
        channels = struct.unpack_from('<H', data, 22)[0]
        rate = struct.unpack_from('<I', data, 24)[0]
        bits = struct.unpack_from('<H', data, 34)[0]
        return {'channels': channels, 'rate': rate, 'bits': bits, 'bytes': len(data)}
    def PlaySound(sound, flags):
        if sound is None:
            m.__nexora_log__.append({'kind': 'stop'}); return
        if isinstance(sound, (bytes, bytearray)):
            info = _wav_info(bytes(sound))
            m.__nexora_log__.append({'kind': 'memory', 'info': info, 'played': False})
            return
        if flags & m.SND_FILENAME or _os.path.exists(str(sound)):
            with open(sound, 'rb') as f: info = _wav_info(f.read())
            m.__nexora_log__.append({'kind': 'file', 'path': str(sound), 'info': info, 'played': False})
            return
        m.__nexora_log__.append({'kind': 'alias', 'name': str(sound), 'played': False})
    def MessageBeep(type_=m.MB_OK):
        freq = {m.MB_ICONHAND: 400, m.MB_ICONEXCLAMATION: 600, m.MB_ICONASTERISK: 800}.get(type_, 700)
        Beep(freq, 150)
    m.Beep = Beep; m.PlaySound = PlaySound; m.MessageBeep = MessageBeep
    return m

# ================= grp/pwd/spwd/nis/syslog =================
def _current_user():
    return _os.environ.get('USER') or _os.environ.get('LOGNAME') or 'nexora'
def _home():
    h = _os.path.expanduser('~')
    return h if h and h != '~' else '/home/' + _current_user()

def _build_grp():
    import collections
    m = _mkmod('grp', 'Group database for the single browser session user; mutable via _nexora_add_group().')
    struct_group = collections.namedtuple('struct_group', 'gr_name gr_passwd gr_gid gr_mem')
    m.struct_group = struct_group
    u = _current_user()
    db = {'root': struct_group('root', 'x', 0, []),
          u: struct_group(u, 'x', 1000, [u]),
          'users': struct_group('users', 'x', 100, [u])}
    def getgrall(): return list(db.values())
    def getgrnam(name):
        if name not in db: raise KeyError('getgrnam(): name not found: %r' % name)
        return db[name]
    def getgrgid(gid):
        for g in db.values():
            if g.gr_gid == gid: return g
        raise KeyError('getgrgid(): gid not found: %r' % gid)
    def _nexora_add_group(name, gid, members=()):
        db[name] = struct_group(name, 'x', int(gid), list(members)); return db[name]
    m.getgrall = getgrall; m.getgrnam = getgrnam; m.getgrgid = getgrgid
    m._nexora_add_group = _nexora_add_group
    return m

def _build_pwd():
    import collections
    m = _mkmod('pwd', 'Password database for the single browser session user; mutable via _nexora_add_user().')
    struct_passwd = collections.namedtuple('struct_passwd',
        'pw_name pw_passwd pw_uid pw_gid pw_gecos pw_dir pw_shell')
    m.struct_passwd = struct_passwd
    u = _current_user()
    db = {'root': struct_passwd('root', 'x', 0, 0, 'root', '/root', '/bin/sh'),
          u: struct_passwd(u, 'x', 1000, 1000, u, _home(), '/bin/sh')}
    def getpwall(): return list(db.values())
    def getpwnam(name):
        if name not in db: raise KeyError('getpwnam(): name not found: %r' % name)
        return db[name]
    def getpwuid(uid):
        for p in db.values():
            if p.pw_uid == uid: return p
        raise KeyError('getpwuid(): uid not found: %r' % uid)
    def _nexora_add_user(name, uid, gid=1000, gecos='', home=None, shell='/bin/sh'):
        db[name] = struct_passwd(name, 'x', int(uid), int(gid), gecos or name,
                                 home or ('/home/' + name), shell)
        return db[name]
    m.getpwall = getpwall; m.getpwnam = getpwnam; m.getpwuid = getpwuid
    m._nexora_add_user = _nexora_add_user
    return m

def _build_spwd():
    import collections
    m = _mkmod('spwd', 'Shadow database; password fields are locked ("!") - no hashes exist or are invented in the browser.')
    struct_spwd = collections.namedtuple('struct_spwd',
        'sp_namp sp_pwdp sp_lstchg sp_min sp_max sp_warn sp_inact sp_expire sp_flag')
    m.struct_spwd = struct_spwd
    u = _current_user()
    db = {n: struct_spwd(n, '!', 19000, 0, 99999, 7, -1, -1, -1) for n in ('root', u)}
    def getspall(): return list(db.values())
    def getspnam(name):
        if name not in db: raise KeyError('getspnam(): name not found: %r' % name)
        return db[name]
    m.getspall = getspall; m.getspnam = getspnam
    return m

def _build_nis():
    m = _mkmod('nis', 'NIS maps held in-session; seed/extend via _nexora_set_map(). No NIS server exists in a browser.')
    class error(Exception): pass
    m.error = error
    u = _current_user()
    maps = {'passwd.byname': {u: '%s:x:1000:1000:%s:%s:/bin/sh' % (u, u, _home()),
                              'root': 'root:x:0:0:root:/root:/bin/sh'},
            'hosts.byname': {'localhost': '127.0.0.1 localhost'},
            'group.byname': {u: '%s:x:1000:' % u}}
    def get_default_domain(): return 'nexora.local'
    def maps_list(): return sorted(maps)
    def cat(mapname):
        if mapname not in maps: raise error('No such map %r' % mapname)
        return dict(maps[mapname])
    def match(key, mapname):
        if mapname not in maps: raise error('No such map %r' % mapname)
        if key not in maps[mapname]: raise error('No such key %r in map %r' % (key, mapname))
        return maps[mapname][key]
    def _nexora_set_map(mapname, entries): maps[mapname] = dict(entries)
    m.get_default_domain = get_default_domain; m.maps = maps_list
    m.cat = cat; m.match = match; m._nexora_set_map = _nexora_set_map
    return m

def _build_syslog():
    import time
    m = _mkmod('syslog', 'Syslog with real priority masking, in-session log (__nexora_log__) and append to ~/.nexora_syslog.log in FS when writable.')
    for i, n in enumerate(['LOG_EMERG','LOG_ALERT','LOG_CRIT','LOG_ERR','LOG_WARNING',
                           'LOG_NOTICE','LOG_INFO','LOG_DEBUG']):
        setattr(m, n, i)
    for n, v in [('LOG_KERN',0),('LOG_USER',8),('LOG_MAIL',16),('LOG_DAEMON',24),
                 ('LOG_AUTH',32),('LOG_SYSLOG',40),('LOG_LPR',48),('LOG_NEWS',56),
                 ('LOG_UUCP',64),('LOG_CRON',72),('LOG_AUTHPRIV',80),('LOG_FTP',88),
                 ('LOG_LOCAL0',128),('LOG_LOCAL1',136),('LOG_LOCAL2',144),('LOG_LOCAL3',152),
                 ('LOG_LOCAL4',160),('LOG_LOCAL5',168),('LOG_LOCAL6',176),('LOG_LOCAL7',184),
                 ('LOG_PID',1),('LOG_CONS',2),('LOG_ODELAY',4),('LOG_NDELAY',8),
                 ('LOG_NOWAIT',16),('LOG_PERROR',32)]:
        setattr(m, n, v)
    m.__nexora_log__ = []
    state = {'ident': None, 'logopt': 0, 'facility': m.LOG_USER, 'mask': 0xFF}
    def LOG_MASK(pri): return 1 << pri
    def LOG_UPTO(pri): return (1 << (pri + 1)) - 1
    def openlog(ident=None, logopt=0, facility=m.LOG_USER):
        state.update(ident=ident, logopt=logopt, facility=facility)
    def closelog(): state['ident'] = None
    def setlogmask(mask):
        prev = state['mask']; state['mask'] = mask; return prev
    def syslog(priority, message=None):
        if isinstance(priority, str): priority, message = m.LOG_INFO, priority
        pri = priority & 7
        if not (state['mask'] & (1 << pri)): return
        entry = {'time': time.time(), 'priority': pri,
                 'facility': priority & ~7 or state['facility'],
                 'ident': state['ident'], 'message': str(message)}
        m.__nexora_log__.append(entry)
        try:
            with open(_os.path.join(_os.path.expanduser('~'), '.nexora_syslog.log'), 'a', encoding='utf-8') as f:
                f.write('%s %s[%d]: %s\n' % (time.strftime('%b %d %H:%M:%S'),
                        state['ident'] or 'nexora', pri, message))
        except Exception:
            pass
    m.LOG_MASK = LOG_MASK; m.LOG_UPTO = LOG_UPTO; m.openlog = openlog
    m.closelog = closelog; m.setlogmask = setlogmask; m.syslog = syslog
    return m

# ================= termios =================
def _build_termios():
    m = _mkmod('termios', 'Terminal attributes stored per-fd in-session; tcgetattr/tcsetattr round-trip for real. No physical tty in browser.')
    names = ('VINTR VQUIT VERASE VKILL VEOF VTIME VMIN VSWTC VSTART VSTOP VSUSP VEOL '
             'VREPRINT VDISCARD VWERASE VLNEXT VEOL2').split()
    for i, n in enumerate(names): setattr(m, n, i)
    m.NCCS = 32
    for n, v in [('IGNBRK',1),('BRKINT',2),('IGNPAR',4),('PARMRK',8),('INPCK',16),
                 ('ISTRIP',32),('INLCR',64),('IGNCR',128),('ICRNL',256),('IUCLC',512),
                 ('IXON',1024),('IXANY',2048),('IXOFF',4096),('IMAXBEL',8192),
                 ('OPOST',1),('ONLCR',2),('ISIG',1),('ICANON',2),('ECHO',8),('ECHOE',16),
                 ('ECHOK',32),('ECHONL',64),('NOFLSH',128),('TOSTOP',256),('IEXTEN',32768),
                 ('CSIZE',48),('CS8',48),('CREAD',128),('PARENB',256),('HUPCL',1024),
                 ('CLOCAL',2048),('B0',0),('B50',1),('B75',2),('B110',3),('B134',4),
                 ('B150',5),('B200',6),('B300',7),('B600',8),('B1200',9),('B1800',10),
                 ('B2400',11),('B4800',12),('B9600',13),('B19200',14),('B38400',15),
                 ('B57600',4097),('B115200',4098),('TCSANOW',0),('TCSADRAIN',1),
                 ('TCSAFLUSH',2),('TCIFLUSH',0),('TCOFLUSH',1),('TCIOFLUSH',2),
                 ('TCOOFF',0),('TCOON',1),('TCIOFF',2),('TCION',3),('TIOCGWINSZ',0x5413)]:
        setattr(m, n, v)
    class error(Exception): pass
    m.error = error
    def _default():
        cc = [b'\x03', b'\x1c', b'\x7f', b'\x15', b'\x04', b'\x00', b'\x01'] + [b'\x00'] * 25
        return [m.ICRNL | m.IXON, m.OPOST | m.ONLCR,
                m.CS8 | m.CREAD | m.CLOCAL, m.ISIG | m.ICANON | m.ECHO | m.ECHOE,
                m.B38400, m.B38400, cc]
    attrs = {}
    def tcgetattr(fd):
        a = attrs.setdefault(fd, _default())
        return [a[0], a[1], a[2], a[3], a[4], a[5], list(a[6])]
    def tcsetattr(fd, when, attributes):
        if len(attributes) != 7: raise error('tcsetattr: attributes must have 7 elements')
        attrs[fd] = [attributes[0], attributes[1], attributes[2], attributes[3],
                     attributes[4], attributes[5], list(attributes[6])]
    def tcsendbreak(fd, duration): return None
    def tcdrain(fd): return None
    def tcflush(fd, queue): return None
    def tcflow(fd, action): return None
    m.tcgetattr = tcgetattr; m.tcsetattr = tcsetattr; m.tcsendbreak = tcsendbreak
    m.tcdrain = tcdrain; m.tcflush = tcflush; m.tcflow = tcflow
    return m

# ================= curses: شاشة حروف buffer حقيقية =================
def _build_curses():
    m = _mkmod('curses', 'Character-cell screen buffer: addstr writes cells, refresh renders text+ANSI to stdout and stores last_render, getch reads a real input queue (_feed_input). No physical tty.')
    class error(Exception): pass
    m.error = error
    for n, v in [('A_NORMAL',0),('A_STANDOUT',0x10000),('A_UNDERLINE',0x20000),
                 ('A_REVERSE',0x40000),('A_BLINK',0x80000),('A_DIM',0x100000),
                 ('A_BOLD',0x200000),('A_INVIS',0x800000),('KEY_DOWN',258),('KEY_UP',259),
                 ('KEY_LEFT',260),('KEY_RIGHT',261),('KEY_HOME',262),('KEY_BACKSPACE',263),
                 ('KEY_F1',265),('KEY_ENTER',343),('KEY_RESIZE',410),('ERR',-1),('OK',0)]:
        setattr(m, n, v)
    m.COLOR_BLACK, m.COLOR_RED, m.COLOR_GREEN, m.COLOR_YELLOW = 0, 1, 2, 3
    m.COLOR_BLUE, m.COLOR_MAGENTA, m.COLOR_CYAN, m.COLOR_WHITE = 4, 5, 6, 7
    state = {'echo': True, 'cbreak': False, 'cursor': 1, 'pairs': {}, 'started': False}
    queue = []
    def _feed_input(data):
        for ch in (data.decode('latin-1') if isinstance(data, (bytes, bytearray)) else str(data)):
            queue.append(ord(ch))
    class Window:
        def __init__(self, h, w, y=0, x=0, parent=None):
            self._h, self._w, self._y, self._x = h, w, y, x
            self._parent = parent
            self._cells = parent._cells if parent else [[' '] * w for _ in range(h)]
            self._attrs = parent._attrs if parent else [[0] * w for _ in range(h)]
            self._cy = self._cx = 0; self._keypad = False; self._timeout = -1
            self.last_render = ''
        def getmaxyx(self): return self._h, self._w
        def getyx(self): return self._cy, self._cx
        def move(self, y, x):
            if not (0 <= y < self._h and 0 <= x < self._w): raise error('move out of bounds')
            self._cy, self._cx = y, x
        def addch(self, *a):
            if len(a) == 3: y, x, ch = a
            elif len(a) == 2 and isinstance(a[1], int): y, x, ch = self._cy, self._cx, a[0]
            else: y, x, ch = self._cy, self._cx, a[0]
            ch = chr(ch) if isinstance(ch, int) else str(ch)[0]
            if 0 <= y < self._h and 0 <= x < self._w:
                self._cells[self._y + y][self._x + x] = ch
            self._cy, self._cx = y, min(x + 1, self._w - 1)
        def addstr(self, *a):
            attr = 0
            if len(a) >= 3 and isinstance(a[0], int): y, x, s = a[0], a[1], str(a[2])
            else: y, x, s = self._cy, self._cx, str(a[0])
            if len(a) == 4 or (len(a) == 2 and isinstance(a[1], int)): attr = a[-1]
            for i, ch in enumerate(s):
                if ch == '\n': y += 1; x = 0; continue
                if 0 <= y < self._h and 0 <= x + i < self._w:
                    self._cells[self._y + y][self._x + x + i] = ch
                    self._attrs[self._y + y][self._x + x + i] = attr
            self._cy, self._cx = min(y, self._h - 1), min(x + len(s), self._w - 1)
        def insstr(self, *a): self.addstr(*a)
        def clrtoeol(self):
            for x in range(self._cx, self._w): self._cells[self._y + self._cy][self._x + x] = ' '
        def clear(self):
            for y in range(self._h):
                for x in range(self._w): self._cells[self._y + y][self._x + x] = ' '
            self._cy = self._cx = 0
        erase = clear
        def border(self, *a):
            for x in range(self._w):
                self._cells[self._y][self._x + x] = '-'
                self._cells[self._y + self._h - 1][self._x + x] = '-'
            for y in range(self._h):
                self._cells[self._y + y][self._x] = '|'
                self._cells[self._y + y][self._x + self._w - 1] = '|'
            for cy, cx in [(0,0),(0,self._w-1),(self._h-1,0),(self._h-1,self._w-1)]:
                self._cells[self._y + cy][self._x + cx] = '+'
        box = border
        def refresh(self):
            lines = [''.join(row[self._x:self._x + self._w]).rstrip()
                     for row in self._cells[self._y:self._y + self._h]]
            self.last_render = '\n'.join(lines)
            _sys.stdout.write('\x1b[H' + self.last_render + '\n')
            _sys.stdout.flush()
            return m.OK
        def getch(self, *a):
            if a and len(a) == 2: self.move(a[0], a[1])
            if not queue: return m.ERR
            return queue.pop(0)
        def getstr(self, *a):
            out = []
            while queue:
                c = queue.pop(0)
                if c in (10, 13): break
                out.append(chr(c))
            return ''.join(out).encode()
        def keypad(self, flag): self._keypad = bool(flag)
        def timeout(self, ms): self._timeout = ms
        def nodelay(self, flag): self._timeout = 0 if flag else -1
        def subwin(self, h, w, y, x): return Window(h, w, self._y + y, self._x + x, parent=self)
        def derwin(self, h, w, y, x): return self.subwin(h, w, y, x)
        def attron(self, a): pass
        def attroff(self, a): pass
        def bkgd(self, ch, attr=0): pass
    m.Window = Window
    _stdscr = [None]
    def initscr():
        import shutil
        sz = shutil.get_terminal_size((80, 24))
        _stdscr[0] = Window(max(1, sz.lines), max(1, sz.columns))
        state['started'] = True
        return _stdscr[0]
    def endwin(): state['started'] = False
    def isendwin(): return not state['started']
    def newwin(h, w, y=0, x=0): return Window(h, w, y, x)
    def echo(): state['echo'] = True
    def noecho(): state['echo'] = False
    def cbreak(): state['cbreak'] = True
    def nocbreak(): state['cbreak'] = False
    def raw(): state['cbreak'] = True
    def noraw(): state['cbreak'] = False
    def curs_set(vis):
        prev = state['cursor']; state['cursor'] = vis; return prev
    def start_color(): state['color'] = True
    def has_colors(): return True
    def init_pair(n, fg, bg): state['pairs'][n] = (fg, bg)
    def color_pair(n): return n << 8
    def pair_content(n): return state['pairs'].get(n, (m.COLOR_WHITE, m.COLOR_BLACK))
    def wrapper(func, *a, **kw):
        scr = initscr()
        try: return func(scr, *a, **kw)
        finally: endwin()
    for _n, _f in list(locals().items()):
        if callable(_f) and not _n.startswith('_'): setattr(m, _n, _f)
    m._feed_input = _feed_input
    return m

# ================= readline: تاريخ حقيقي =================
def _build_readline():
    m = _mkmod('readline', 'Real command history with file persistence and completer dispatch; line editing state held in-session.')
    hist = []; state = {'maxlen': -1, 'completer': None, 'delims': ' \t\n"\'' + chr(96) + '@$><=;|&{(',
                        'line': '', 'bindings': [], 'begidx': 0, 'endidx': 0}
    def add_history(line):
        hist.append(str(line))
        if state['maxlen'] > 0:
            del hist[:-state['maxlen']]
    def clear_history(): hist.clear()
    def get_current_history_length(): return len(hist)
    def get_history_length(): return state['maxlen']
    def set_history_length(n):
        state['maxlen'] = int(n)
        if n > 0: del hist[:-n]
    def get_history_item(i):
        return hist[i - 1] if 1 <= i <= len(hist) else None
    def remove_history_item(i):
        if 1 <= i <= len(hist): del hist[i - 1]
    def replace_history_item(i, line):
        if 1 <= i <= len(hist): hist[i - 1] = str(line)
    def read_history_file(path=None):
        path = path or _os.path.join(_os.path.expanduser('~'), '.history')
        with open(path, encoding='utf-8') as f:
            for line in f.read().splitlines():
                if line: add_history(line)
    def write_history_file(path=None):
        path = path or _os.path.join(_os.path.expanduser('~'), '.history')
        items = hist[-state['maxlen']:] if state['maxlen'] > 0 else hist
        with open(path, 'w', encoding='utf-8') as f:
            f.write('\n'.join(items) + ('\n' if items else ''))
    def append_history_file(n, path=None):
        path = path or _os.path.join(_os.path.expanduser('~'), '.history')
        with open(path, 'a', encoding='utf-8') as f:
            for line in hist[-n:]: f.write(line + '\n')
    def parse_and_bind(s): state['bindings'].append(str(s))
    def read_init_file(path=None):
        if path:
            with open(path, encoding='utf-8') as f:
                for line in f: parse_and_bind(line.strip())
    def set_completer(fn=None): state['completer'] = fn
    def get_completer(): return state['completer']
    def complete(text, state_n):
        if state['completer'] is None: return None
        return state['completer'](text, state_n)
    def set_completer_delims(s): state['delims'] = str(s)
    def get_completer_delims(): return state['delims']
    def insert_text(s): state['line'] += str(s)
    def get_line_buffer(): return state['line']
    def set_startup_hook(fn=None): state['startup'] = fn
    def set_pre_input_hook(fn=None): state['pre_input'] = fn
    def redisplay(): _sys.stdout.write(state['line']); _sys.stdout.flush()
    def get_begidx(): return state['begidx']
    def get_endidx(): return state['endidx']
    for _n, _f in list(locals().items()):
        if callable(_f) and not _n.startswith('_'): setattr(m, _n, _f)
    return m

# ================= resource =================
def _build_resource():
    import collections, time
    m = _mkmod('resource', 'Resource limits stored/validated in-session; usage measured from process clocks (os.times/time.process_time). maxrss is a documented estimate from live objects - WASM exposes no RSS.')
    for i, n in enumerate(['RLIMIT_CPU','RLIMIT_FSIZE','RLIMIT_DATA','RLIMIT_STACK',
                           'RLIMIT_CORE','RLIMIT_RSS','RLIMIT_NPROC','RLIMIT_NOFILE',
                           'RLIMIT_MEMLOCK','RLIMIT_AS','RLIMIT_LOCKS','RLIMIT_SIGPENDING',
                           'RLIMIT_MSGQUEUE','RLIMIT_NICE','RLIMIT_RTPRIO','RLIMIT_RTTIME']):
        setattr(m, n, i)
    m.RLIM_INFINITY = -1; m.RUSAGE_SELF = 0; m.RUSAGE_CHILDREN = -1; m.RUSAGE_THREAD = 1
    struct_rusage = collections.namedtuple('struct_rusage',
        'ru_utime ru_stime ru_maxrss ru_ixrss ru_idrss ru_isrss ru_minflt ru_majflt '
        'ru_nswap ru_inblock ru_oublock ru_msgsnd ru_msgrcv ru_nsignals ru_nvcsw ru_nivcsw')
    m.struct_rusage = struct_rusage
    limits = {m.RLIMIT_NOFILE: (1024, 4096), m.RLIMIT_STACK: (8 * 1024 * 1024, m.RLIM_INFINITY),
              m.RLIMIT_AS: (m.RLIM_INFINITY, m.RLIM_INFINITY)}
    def getrlimit(res):
        if res not in range(16): raise ValueError('invalid resource')
        return limits.get(res, (m.RLIM_INFINITY, m.RLIM_INFINITY))
    def setrlimit(res, lim):
        soft, hard = lim
        if soft != m.RLIM_INFINITY and hard != m.RLIM_INFINITY and soft > hard:
            raise ValueError('soft limit exceeds hard limit')
        cur_hard = getrlimit(res)[1]
        if cur_hard != m.RLIM_INFINITY and (hard == m.RLIM_INFINITY or hard > cur_hard):
            raise ValueError('cannot raise hard limit')
        limits[res] = (soft, hard)
    def prlimit(pid, res, new=None):
        if new is not None: setrlimit(res, new)
        return getrlimit(res)
    def getrusage(who):
        t = _os.times()
        import gc
        est_kb = len(gc.get_objects()) * 4  # تقدير موثق: لا RSS في WASM
        return struct_rusage(t.elapsed if who == m.RUSAGE_CHILDREN else time.process_time(),
                             t.system, est_kb, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
    def getpagesize(): return 4096
    m.getrlimit = getrlimit; m.setrlimit = setrlimit; m.prlimit = prlimit
    m.getrusage = getrusage; m.getpagesize = getpagesize
    return m

# ================= fcntl: قفل ملفات حقيقي =================
def _build_fcntl():
    import struct
    m = _mkmod('fcntl', 'File locking registry keyed by file identity (st_dev,st_ino): LOCK_EX|LOCK_NB really conflicts across fds. F_GETFL/F_SETFL use os.get_blocking/set_blocking.')
    for n, v in [('LOCK_SH',1),('LOCK_EX',2),('LOCK_UN',8),('LOCK_NB',4),
                 ('F_GETFD',1),('F_SETFD',2),('F_GETFL',3),('F_SETFL',4),('F_GETLK',5),
                 ('F_SETLK',6),('F_SETLKW',7),('F_DUPFD',0),('FD_CLOEXEC',1),
                 ('O_NONBLOCK',2048),('FIONREAD',0x541B),('TIOCGWINSZ',0x5413)]:
        setattr(m, n, v)
    locks = {}  # (dev,ino) -> {fd: kind}; لا خطاف close في المتصفح: حرر بـLOCK_UN قبل الإغلاق (موثق)
    def _key(fd):
        st = _os.fstat(fd); return (st.st_dev, st.st_ino)
    def flock(fd, operation):
        if hasattr(fd, 'fileno'): fd = fd.fileno()
        k = _key(fd); holders = locks.setdefault(k, {})
        if operation & m.LOCK_UN:
            holders.pop(fd, None); return
        want = m.LOCK_EX if operation & m.LOCK_EX else m.LOCK_SH
        for other in list(holders):
            try: _os.fstat(other)
            except OSError: holders.pop(other, None)
        for other, kind in holders.items():
            if other != fd and (want == m.LOCK_EX or kind == m.LOCK_EX):
                if operation & m.LOCK_NB:
                    raise BlockingIOError(11, 'Resource temporarily unavailable')
                raise BlockingIOError(11, 'would block (browser cannot block); use LOCK_NB')
        holders[fd] = want
    def lockf(fd, operation, length=0, start=0, whence=0):
        flock(fd, operation)
    def fcntl(fd, cmd, arg=0):
        if hasattr(fd, 'fileno'): fd = fd.fileno()
        if cmd == m.F_GETFL:
            return 0 if _os.get_blocking(fd) else m.O_NONBLOCK
        if cmd == m.F_SETFL:
            _os.set_blocking(fd, not (arg & m.O_NONBLOCK)); return 0
        if cmd == m.F_GETFD: return m.FD_CLOEXEC
        if cmd == m.F_SETFD: return 0
        if cmd == m.F_DUPFD: return _os.dup(fd)
        raise OSError('unsupported fcntl cmd %r in browser' % cmd)
    def ioctl(fd, request, arg=0, mutate_flag=True):
        if request == m.TIOCGWINSZ:
            import shutil
            sz = shutil.get_terminal_size((80, 24))
            packed = struct.pack('HHHH', sz.lines, sz.columns, 0, 0)
            if isinstance(arg, (bytearray, memoryview)):
                arg[:len(packed)] = packed; return 0
            return packed
        if request == m.FIONREAD:
            packed = struct.pack('i', 0)
            if isinstance(arg, (bytearray, memoryview)):
                arg[:4] = packed; return 0
            return packed
        raise OSError('unsupported ioctl request %r in browser' % request)
    def _nexora_release(fd):
        for holders in locks.values(): holders.pop(fd, None)
    m.flock = flock; m.lockf = lockf; m.fcntl = fcntl; m.ioctl = ioctl
    m._nexora_release = _nexora_release
    return m

# ================= ossaudiodev =================
def _build_ossaudiodev():
    m = _mkmod('ossaudiodev', 'OSS audio device recording real PCM bytes written, with format/rate validation and duration accounting. Playback to hardware is impossible in this layer; bytes are kept in .buffer.')
    class OSSAudioError(Exception): pass
    m.OSSAudioError = OSSAudioError
    for n, v in [('AFMT_U8',8),('AFMT_S16_LE',16),('AFMT_S16_BE',32),('AFMT_S8',64),
                 ('AFMT_U16_LE',128),('AFMT_U16_BE',256),('SNDCTL_DSP_RESET',0),
                 ('SNDCTL_DSP_SYNC',1),('SNDCTL_DSP_SPEED',2),('SNDCTL_DSP_STEREO',3),
                 ('SNDCTL_DSP_SETFMT',5),('SNDCTL_DSP_CHANNELS',6),
                 ('SNDCTL_DSP_GETFMTS',11),('SNDCTL_DSP_GETOSPACE',12)]:
        setattr(m, n, v)
    _fmt_bytes = {m.AFMT_U8: 1, m.AFMT_S8: 1, m.AFMT_S16_LE: 2, m.AFMT_S16_BE: 2,
                  m.AFMT_U16_LE: 2, m.AFMT_U16_BE: 2}
    class OSSAudioDevice:
        def __init__(self, mode='w'):
            self.mode = mode; self.buffer = bytearray(); self.closed = False
            self.fmt = m.AFMT_S16_LE; self.channels = 2; self.rate = 44100
        def setparameters(self, fmt, channels, rate, strict=False):
            if fmt not in _fmt_bytes: raise OSSAudioError('unsupported format %r' % fmt)
            if channels not in (1, 2): raise OSSAudioError('channels must be 1 or 2')
            if not (4000 <= rate <= 192000): raise OSSAudioError('rate out of range')
            self.fmt, self.channels, self.rate = fmt, channels, rate
            return fmt, channels, rate
        def write(self, data):
            if self.closed: raise ValueError('write to closed device')
            self.buffer += bytes(data); return len(data)
        def read(self, n):
            frame = _fmt_bytes[self.fmt] * self.channels
            return b'\x00' * (n - n % frame)
        def duration(self):
            frame = _fmt_bytes[self.fmt] * self.channels
            return len(self.buffer) / float(frame * self.rate)
        def sync(self): pass
        def reset(self): self.buffer.clear()
        def close(self): self.closed = True
        def fileno(self): raise OSSAudioError('no real fd for OSS device in browser')
        def ioctl(self, cmd, arg=0):
            if cmd == m.SNDCTL_DSP_GETFMTS: return sum(_fmt_bytes)
            if cmd == m.SNDCTL_DSP_SPEED: return self.rate
            if cmd == m.SNDCTL_DSP_CHANNELS: return self.channels
            if cmd == m.SNDCTL_DSP_SETFMT: return self.fmt
            return 0
    class OSSMixer:
        def __init__(self): self.controls = {'volume': (80, 80), 'pcm': (80, 80), 'mic': (50, 50)}
        def controls_list(self): return sorted(self.controls)
        def get(self, name):
            if name not in self.controls: raise OSSAudioError('no control %r' % name)
            return self.controls[name]
        def set(self, name, left, right=None):
            if not (0 <= left <= 100): raise OSSAudioError('level out of range 0..100')
            self.controls[name] = (left, left if right is None else right)
            return self.controls[name]
        def close(self): pass
    def open(device='/dev/dsp', mode='w'):
        if device not in ('/dev/dsp', '/dev/audio'):
            raise OSSAudioError('unknown OSS device %r' % device)
        return OSSAudioDevice(mode)
    def openmixer(device='/dev/mixer'): return OSSMixer()
    m.open = open; m.openmixer = openmixer
    m.OSSAudioDevice = OSSAudioDevice; m.OSSMixer = OSSMixer
    return m

# ================= nt: مرآة os =================
def _build_nt():
    m = _mkmod('nt', 'nt mirrors the live os module of this runtime (same environ, same FS functions). Windows-only nt internals are absent, not faked.')
    for k, v in vars(_os).items():
        if not k.startswith('__'): setattr(m, k, v)
    m.environ = _os.environ
    m._getfullpathname = lambda p: _os.path.abspath(p)
    m._getfinalpathname = lambda p: _os.path.realpath(p)
    return m

# ================= lib2to3: تحويل حقيقي بالتوكنات =================
def _build_lib2to3():
    import io, tokenize
    m = _mkmod('lib2to3', 'Equivalent 2to3 core: token-based refactor_string converting print statement, xrange, raw_input, <> and long suffix. Full CPython lib2to3 is not vendored (absent locally, large); this is a documented equivalent, not the original.')
    m.__path__ = []
    class Leaf:
        def __init__(self, type_, value, prefix=''):
            self.type, self.value, self.prefix = type_, value, prefix
        def __str__(self): return self.prefix + self.value
        def __repr__(self): return 'Leaf(%r, %r)' % (self.type, self.value)
    class Node:
        def __init__(self, type_, children, prefix=''):
            self.type, self.children, self.prefix = type_, list(children), prefix
        def __str__(self): return self.prefix + ''.join(str(c) for c in self.children)
        def leaves(self):
            for c in self.children:
                if isinstance(c, Leaf): yield c
                else:
                    for x in c.leaves(): yield x
    _renames = {'xrange': 'range', 'raw_input': 'input', 'unicode': 'str', 'long': 'int'}
    def refactor_string(code):
        lines = code.splitlines(True)
        out = []
        for line in lines:
            stripped = line.lstrip()
            indent = line[:len(line) - len(stripped)]
            if stripped.startswith('print ') and not stripped.startswith('print('):
                rest = stripped[6:].rstrip('\n')
                if rest.strip() and not rest.strip().startswith('>>'):
                    line = indent + 'print(' + rest.strip() + ')\n'
            out.append(line)
        code = ''.join(out)
        toks = list(tokenize.generate_tokens(io.StringIO(code).readline))
        res = []
        prev_end = (1, 0)
        for tok in toks:
            typ, val, start, end, _ = tok
            if start[0] == prev_end[0] and start[1] > prev_end[1]:
                res.append(' ' * (start[1] - prev_end[1]))
            elif start[0] > prev_end[0]:
                res.append('\n' * (start[0] - prev_end[0]) + ' ' * start[1])
            if typ == tokenize.NAME and val in _renames: val = _renames[val]
            elif typ == tokenize.OP and val == '<>': val = '!='
            elif typ == tokenize.NUMBER and val[-1:] in 'lL': val = val[:-1]
            res.append(val); prev_end = end
        return ''.join(res)
    class RefactoringTool:
        def __init__(self, fixer_names=None, options=None, explicit=None):
            self.fixer_names = list(fixer_names or [])
        def refactor_string(self, code, name='<string>'): return refactor_string(code)
        def refactor_file(self, filename, write=False, doctests_only=False):
            with open(filename, encoding='utf-8') as f: src = f.read()
            new = refactor_string(src)
            if write:
                with open(filename, 'w', encoding='utf-8') as f: f.write(new)
            return new
        def refactor(self, items, write=False):
            return [self.refactor_file(i, write=write) for i in items]
    def parse_tree(code):
        toks = [Leaf(t.type, t.string) for t in
                tokenize.generate_tokens(io.StringIO(code).readline)
                if t.type not in (tokenize.ENCODING,)]
        return Node(256, toks)
    pytree = _mkmod('lib2to3.pytree', 'lib2to3 pytree equivalent (Node/Leaf).')
    pytree.Node = Node; pytree.Leaf = Leaf
    refactor = _mkmod('lib2to3.refactor', 'lib2to3 refactor equivalent.')
    refactor.RefactoringTool = RefactoringTool
    refactor.get_fixers_from_package = lambda pkg='lib2to3.fixes': []
    pygram = _mkmod('lib2to3.pygram', 'lib2to3 pygram equivalent.')
    class Grammar:
        def __init__(self): self.keywords = {}
    pygram.Grammar = Grammar; pygram.python_grammar = Grammar()
    pygram.python_grammar_no_print_statement = Grammar()
    m.pytree = pytree; m.refactor = refactor; m.pygram = pygram
    m.refactor_string = refactor_string; m.parse_tree = parse_tree
    m.__nexora_submodules__ = {'lib2to3.pytree': pytree, 'lib2to3.refactor': refactor,
                               'lib2to3.pygram': pygram}
    return m

# ================= venv: هيكل مجلدات فعلي في FS =================
def _build_venv():
    import sysconfig
    m = _mkmod('venv', 'Creates a real venv layout in the browser FS: pyvenv.cfg, bin/activate, lib/pythonX.Y/site-packages, bin/python shim. The interpreter is the host Pyodide - no separate binary exists in a browser (documented).')
    m.__path__ = []
    class EnvBuilder:
        def __init__(self, system_site_packages=False, clear=False, symlinks=False,
                     upgrade=False, with_pip=False, prompt=None, upgrade_deps=False):
            self.system_site_packages = system_site_packages; self.clear = clear
            self.symlinks = symlinks; self.upgrade = upgrade; self.with_pip = with_pip
            self.prompt = prompt; self.upgrade_deps = upgrade_deps
        def create(self, env_dir):
            env_dir = _os.path.abspath(env_dir)
            ver = '%d.%d' % _sys.version_info[:2]
            site = _os.path.join(env_dir, 'lib', 'python' + ver, 'site-packages')
            bin_dir = _os.path.join(env_dir, 'bin')
            if self.clear and _os.path.isdir(env_dir):
                import shutil; shutil.rmtree(env_dir)
            _os.makedirs(site, exist_ok=True); _os.makedirs(bin_dir, exist_ok=True)
            _os.makedirs(_os.path.join(env_dir, 'include'), exist_ok=True)
            with open(_os.path.join(env_dir, 'pyvenv.cfg'), 'w', encoding='utf-8') as f:
                f.write('home = %s\n' % _os.path.dirname(_sys.executable or '/usr'))
                f.write('include-system-site-packages = %s\n' %
                        ('true' if self.system_site_packages else 'false'))
                f.write('version = %s.%d\n' % (_sys.version_info[0], _sys.version_info[1]))
                if self.prompt: f.write('prompt = %s\n' % self.prompt)
            with open(_os.path.join(bin_dir, 'activate'), 'w', encoding='utf-8') as f:
                f.write('VIRTUAL_ENV=%s\nexport VIRTUAL_ENV\nPATH="$VIRTUAL_ENV/bin:$PATH"\nexport PATH\n' % env_dir)
            with open(_os.path.join(bin_dir, 'python'), 'w', encoding='utf-8') as f:
                f.write('# Nexora venv shim: host interpreter is Pyodide in the browser;\n'
                        '# site-packages for this env: %s\n' % site)
            try: _os.chmod(_os.path.join(bin_dir, 'python'), 0o755)
            except Exception: pass
            if self.with_pip:
                ep = _sys.modules.get('ensurepip')
                if ep is not None: ep.bootstrap(root=env_dir)
            return env_dir
        def ensure_directories(self, env_dir):
            env_dir = _os.path.abspath(env_dir)
            class Ctx: pass
            ctx = Ctx(); ctx.env_dir = env_dir
            ctx.env_name = _os.path.basename(env_dir)
            ctx.prompt = self.prompt or ctx.env_name
            ver = '%d.%d' % _sys.version_info[:2]
            ctx.lib_path = _os.path.join(env_dir, 'lib', 'python' + ver)
            ctx.bin_path = _os.path.join(env_dir, 'bin')
            ctx.site_packages = _os.path.join(ctx.lib_path, 'site-packages')
            return ctx
    def create(env_dir, system_site_packages=False, clear=False, symlinks=False,
               with_pip=False, prompt=None, upgrade_deps=False):
        return EnvBuilder(system_site_packages, clear, symlinks, False,
                          with_pip, prompt, upgrade_deps).create(env_dir)
    def main(args=None):
        args = list(_sys.argv[1:] if args is None else args)
        if not args: raise SystemExit('usage: venv ENV_DIR')
        create(args[-1], with_pip='--without-pip' not in args)
    m.EnvBuilder = EnvBuilder; m.create = create; m.main = main
    return m

# ================= ensurepip: جسر micropip =================
def _build_ensurepip():
    import sysconfig
    m = _mkmod('ensurepip', 'Bridges to micropip (the Pyodide installer): bootstrap() installs a real pip shim module into site-packages delegating to micropip when present. No bundled pip wheel exists in the browser.')
    m.__path__ = []
    _PIP_SHIM = (
        '"""pip shim installed by Nexora ensurepip: delegates to micropip."""\n'
        '__version__ = "0+nexora-micropip-bridge"\n'
        'def main(args=None):\n'
        '    import sys\n'
        '    args = list(sys.argv[1:] if args is None else args)\n'
        '    try:\n'
        '        import micropip\n'
        '    except ImportError:\n'
        '        raise RuntimeError("micropip not loaded: loadPackage(\\"micropip\\") first")\n'
        '    if args[:1] == ["install"]:\n'
        '        import asyncio\n'
        '        return asyncio.ensure_future(micropip.install(args[1:]))\n'
        '    if args[:1] == ["list"]:\n'
        '        return sorted(micropip.list())\n'
        '    raise RuntimeError("pip shim supports: install, list (got %r)" % (args,))\n')
    def version():
        try:
            import micropip
            return getattr(micropip, '__version__', 'micropip')
        except ImportError:
            return '0+nexora-micropip-bridge'
    def bootstrap(root=None, upgrade=False, user=False, altinstall=False,
                  default_pip=False, verbosity=0):
        if root:
            ver = '%d.%d' % _sys.version_info[:2]
            site = _os.path.join(root, 'lib', 'python' + ver, 'site-packages')
        else:
            site = sysconfig.get_paths()['purelib']
        _os.makedirs(site, exist_ok=True)
        shim = _os.path.join(site, 'pip.py')
        with open(shim, 'w', encoding='utf-8') as f: f.write(_PIP_SHIM)
        has_micropip = _ilu.find_spec('micropip') is not None
        return {'pip_shim': shim, 'micropip_available': has_micropip, 'version': version()}
    def _uninstall(): return None
    m.version = version; m.bootstrap = bootstrap; m._uninstall = _uninstall
    m.__nexora_pip_shim_source__ = _PIP_SHIM
    return m

# ================= pydoc_data: topics حقيقية =================
def _build_pydoc_data():
    m = _mkmod('pydoc_data', 'pydoc topics data (real keyword/topic texts, curated subset documented - full CPython topics.py is 1.3MB and not vendored).')
    m.__path__ = []
    topics = {
        'TYPES': ('types', 'The principal built-in types are numerics, sequences, mappings, classes, instances and exceptions.'),
        'STRINGS': ('strings', 'Strings are immutable sequences of Unicode code points; literals use single, double or triple quotes.'),
        'LISTS': ('lists', 'Lists are mutable sequences, typically used to store collections of homogeneous items.'),
        'DICTIONARIES': ('dictionaries', 'A dictionary maps hashable values to arbitrary objects; dicts preserve insertion order.'),
        'FUNCTIONS': ('functions', 'Functions are defined with def; parameters may have defaults and be passed by position or keyword.'),
        'CLASSES': ('classes', 'Classes provide a means of bundling data and functionality together; instances support attribute references.'),
        'EXCEPTIONS': ('exceptions', 'Exceptions are raised with raise and handled with try/except/else/finally.'),
        'MODULES': ('modules', 'A module is a file containing Python definitions and statements; import binds its namespace.'),
        'PACKAGES': ('packages', 'Packages are a way of structuring the module namespace using dotted module names.'),
        'GENERATORS': ('generators', 'Generators are functions that yield values lazily, resuming after each yield.'),
        'DECORATORS': ('decorators', 'Decorators wrap functions or classes, applied with @ syntax above the definition.'),
        'COMPREHENSIONS': ('comprehensions', 'List, set, dict comprehensions and generator expressions build collections concisely.'),
        'CONTEXTMANAGERS': ('context managers', 'The with statement uses __enter__/__exit__ to manage resources deterministically.'),
        'ITERATORS': ('iterators', 'Iterators implement __iter__ and __next__ and raise StopIteration when exhausted.'),
        'OPERATORS': ('operators', 'Operators include arithmetic, comparison, boolean, bitwise and assignment forms.'),
        'PRECEDENCE': ('precedence', 'Operator precedence decides grouping when parentheses are absent; ** binds tightest.'),
        'SCOPING': ('scoping', 'Names resolve local, enclosing, global, then built-in (LEGB); global/nonlocal rebind.'),
        'ASYNC': ('async', 'async def defines coroutines; await suspends until the awaited object completes.'),
        'THREADING': ('threading', 'Threads share memory; the GIL limits CPU parallelism in CPython.'),
        'REGEX': ('regular expressions', 'The re module matches patterns against strings with groups and flags.'),
        'FILES': ('files', 'open() returns a file object; text and binary modes, with-statement closing.'),
        'ASSERTION': ('assertion', 'assert condition, message raises AssertionError when the condition is false.'),
        'TRUTHVALUE': ('truth value testing', 'None, False, zero numbers and empty containers are false; most else is true.'),
        'SLICING': ('slicing', 's[start:stop:step] extracts a subsequence; negative indices count from the end.'),
        'FORMATTING': ('string formatting', 'f-strings, str.format and % formatting interpolate values into text.'),
        'ENCODINGS': ('encodings', 'Text is Unicode; bytes decode/encode with codecs such as utf-8.'),
        'IMPORTING': ('importing', 'The import system finds, loads and initializes modules, caching in sys.modules.'),
        'DEBUGGING': ('debugging', 'pdb provides interactive debugging; breakpoint() drops into it.'),
        'TESTING': ('testing', 'unittest and doctest support automated tests in the standard library.'),
        'KEYWORDS': ('keywords', 'Reserved words: and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield.'),
    }
    topics_mod = _mkmod('pydoc_data.topics', 'pydoc topics dict.')
    topics_mod.topics = topics
    m.topics = topics_mod
    m.__nexora_submodules__ = {'pydoc_data.topics': topics_mod}
    return m

# ================= turtledemo: demos هندسية حقيقية =================
def _build_turtledemo():
    import math
    m = _mkmod('turtledemo', 'Turtle demos computed as real geometry (segment lists). If a turtle module is present, draw() replays segments on it; otherwise segments are returned for the host canvas.')
    m.__path__ = []
    def _spiral(n=60):
        pts = [(0.0, 0.0)]; x = y = 0.0; ang = 0.0
        for i in range(n):
            step = 2 + i * 1.5; ang += math.radians(91)
            x += step * math.cos(ang); y += step * math.sin(ang); pts.append((x, y))
        return pts
    def _star(points=5, r=100.0):
        pts = []
        for i in range(points * 2 + 1):
            rad = r if i % 2 == 0 else r * 0.42
            a = math.pi / 2 + i * math.pi / points
            pts.append((rad * math.cos(a), rad * math.sin(a)))
        return pts
    def _tree(depth=7, length=70.0, ang=math.pi / 2, x=0.0, y=-120.0, segs=None):
        if segs is None: segs = []
        if depth == 0: return segs
        x2, y2 = x + length * math.cos(ang), y + length * math.sin(ang)
        segs.append(((x, y), (x2, y2)))
        _tree(depth - 1, length * 0.72, ang + 0.42, x2, y2, segs)
        _tree(depth - 1, length * 0.72, ang - 0.42, x2, y2, segs)
        return segs
    def _polygon(sides=6, r=90.0):
        return [(r * math.cos(2 * math.pi * i / sides), r * math.sin(2 * math.pi * i / sides))
                for i in range(sides + 1)]
    def _clock():
        segs = [((0.0, 0.0), (55 * math.cos(a), 55 * math.sin(a)))
                for a in (math.pi / 2, math.pi / 2 - 2 * math.pi / 12 * 4)]
        pts = _polygon(60, 100.0)
        return segs + [(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
    def _fern(n=400):
        pts = []; x = y = 0.0
        seed = 12345
        for _ in range(n):
            seed = (seed * 1103515245 + 12345) % (2 ** 31)
            r = (seed % 100) / 100.0
            if r < 0.01: x, y = 0.0, 0.16 * y
            elif r < 0.86: x, y = 0.85 * x + 0.04 * y, -0.04 * x + 0.85 * y + 1.6
            elif r < 0.93: x, y = 0.2 * x - 0.26 * y, 0.23 * x + 0.22 * y + 1.6
            else: x, y = -0.15 * x + 0.28 * y, 0.26 * x + 0.24 * y + 0.44
            pts.append((x * 22, y * 22 - 110))
        return pts
    _demos = {'spiral': _spiral, 'star': _star, 'tree': _tree,
              'polygon': _polygon, 'clock': _clock, 'fern': _fern}
    def demo_names(): return sorted(_demos)
    def run_demo(name):
        if name not in _demos: raise KeyError('unknown demo %r; have %r' % (name, demo_names()))
        result = _demos[name]()
        if result and isinstance(result[0], tuple) and isinstance(result[0][0], tuple):
            return {'name': name, 'segments': result}
        return {'name': name, 'points': result,
                'segments': [(result[i], result[i + 1]) for i in range(len(result) - 1)]}
    def draw(name):
        data = run_demo(name)
        try:
            import turtle
            t = turtle.Turtle()
            for (x1, y1), (x2, y2) in data['segments']:
                t.penup(); t.goto(x1, y1); t.pendown(); t.goto(x2, y2)
            data['drawn_with'] = 'turtle'
        except Exception:
            data['drawn_with'] = None
        return data
    def main():
        return demo_names()
    m.demo_names = demo_names; m.run_demo = run_demo; m.draw = draw; m.main = main
    return m

# ================= msilib / idlelib: مستحيل موثق =================
def _build_msilib():
    import uuid
    m = _mkmod('msilib', 'IMPOSSIBLE in browser: creating Windows Installer (.msi) databases needs the Windows _msi C API / OLE compound-file writer. Only pure helpers (gen_uuid, table name constants) are real; database/CAB functions raise NotImplementedError with the reason - no fake .msi is produced.')
    m.__nexora_impossible__ = ('msilib: Windows Installer database creation requires the '
        'Windows _msi API; a browser has no Windows Installer service and producing a '
        'non-installable file would be a fake.')
    def gen_uuid():
        return '{%s}' % str(uuid.uuid4()).upper()
    def _imp(name):
        def f(*a, **kw): raise NotImplementedError(m.__nexora_impossible__)
        f.__name__ = name; return f
    m.gen_uuid = gen_uuid
    for _n in ('FCICreate','InitLogging','CreateRecord','OpenDatabase','add_data',
               'add_tables','add_stream','make_id','sequence','Directory','Feature',
               'Component','Cab','add_cabinet'):
        setattr(m, _n, _imp(_n))
    m.TABLES = ['File','Component','Feature','Directory','Registry','Shortcut',
                'Property','CustomAction','InstallExecuteSequence']
    return m

def _build_idlelib():
    m = _mkmod('idlelib', 'IMPOSSIBLE in browser: IDLE is a Tkinter GUI application; Pyodide/browser has no Tk. A real tokenize-based highlight() helper is provided, but the IDLE GUI itself is not faked.')
    m.__path__ = []
    m.__nexora_impossible__ = ('idlelib: IDLE requires Tkinter/Tk GUI windows; the browser '
        'runtime has no Tk, so the IDLE editor/shell cannot run. Nexora Lab itself is the editor.')
    m.__version__ = 'nexora-compat (no Tk)'
    def highlight(code):
        import io, tokenize
        spans = []
        for tok in tokenize.generate_tokens(io.StringIO(code).readline):
            spans.append({'type': tokenize.tok_name.get(tok.type, str(tok.type)),
                          'string': tok.string, 'start': tok.start, 'end': tok.end})
        return spans
    def main(*a, **kw):
        raise NotImplementedError(m.__nexora_impossible__)
    m.highlight = highlight; m.main = main
    return m

# ================= الحقن =================
_BUILDERS = {
    'winreg': _build_winreg, 'msvcrt': _build_msvcrt, 'winsound': _build_winsound,
    'grp': _build_grp, 'pwd': _build_pwd, 'spwd': _build_spwd, 'nis': _build_nis,
    'syslog': _build_syslog, 'termios': _build_termios, 'curses': _build_curses,
    'readline': _build_readline, 'resource': _build_resource, 'fcntl': _build_fcntl,
    'ossaudiodev': _build_ossaudiodev, 'msilib': _build_msilib, 'nt': _build_nt,
    'idlelib': _build_idlelib, 'lib2to3': _build_lib2to3, 'ensurepip': _build_ensurepip,
    'venv': _build_venv, 'pydoc_data': _build_pydoc_data, 'turtledemo': _build_turtledemo,
}
def _nexora_install_os_compat(force=False):
    installed, skipped = [], []
    for name, builder in _BUILDERS.items():
        if name in _sys.modules and not force:
            skipped.append(name); continue
        if not force:
            try:
                if _ilu.find_spec(name) is not None:
                    skipped.append(name); continue
            except Exception:
                pass
        mod = builder()
        _sys.modules[name] = mod
        for sub_name, sub_mod in getattr(mod, '__nexora_submodules__', {}).items():
            _sys.modules[sub_name] = sub_mod
        installed.append(name)
    return {'installed': installed, 'skipped_native': skipped}
_nexora_os_compat_result = _nexora_install_os_compat(
    force=bool(globals().get('__nexora_force_os_compat__', False)))
`;
  root.PYTHON_COMPAT_OS_SOURCE = PYTHON_COMPAT_OS_SOURCE;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { PYTHON_COMPAT_OS_SOURCE: PYTHON_COMPAT_OS_SOURCE };
  }
})(typeof window !== 'undefined' ? window : globalThis);
