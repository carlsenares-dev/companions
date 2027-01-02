// Ordinary windows for the live test on Windows (tests/live/windows.mjs compiles and starts it): it
// reads one JSON command a line and answers each with one JSON line. Coordinates are physical
// pixels, as in the app; a window's frame is the visible one, without its invisible resize
// borders. Its windows are plain ones filled with one color, so a screenshot can tell them. It also moves
// the real pointer and presses its button, counts the presses its windows get, and notes how late one of them comes to
// its turn. One can have a text that is scrolled. And it reads the system's own window for saving a file above the app's,
// writes into it and presses its buttons. For what becomes of a press over something of the app's (presses.mjs) it types,
// turns the wheel and presses to the millisecond, says who is in front, and has a palette and a menu. For what the app needs
// (figures-play.mjs) it opens no window: it says every second what goes on at the computer, and what each process has used.
// (C# 5: what the compiler that comes with Windows knows.)
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// (The Alt key that lets it come to the front would open its menu, and Windows would wait in there
// for the next key before anything else here went on.)
class PlainWindow : Form {
    const int WM_SYSCOMMAND = 0x0112, SC_KEYMENU = 0xF100, WM_LBUTTONDOWN = 0x0201, WM_LBUTTONUP = 0x0202, WM_LBUTTONDBLCLK = 0x0203;
    public int Downs, Ups;   // of the left button (the second one of a double click is a message of its own)
    protected override void WndProc(ref Message m) {
        if (m.Msg == WM_LBUTTONDOWN || m.Msg == WM_LBUTTONDBLCLK) Downs++;
        if (m.Msg == WM_LBUTTONUP) Ups++;
        if (m.Msg == WM_SYSCOMMAND && (m.WParam.ToInt64() & 0xFFF0) == SC_KEYMENU) return;
        base.WndProc(ref m);
    }
}

// Hears whether the screen is on: Windows says so at once to a window that asks for it, and then with each change. Never shown.
class Session : Form {
    const int WM_POWERBROADCAST = 0x0218, PBT_POWERSETTINGCHANGE = 0x8013;
    static Guid display = new Guid("2B84C20E-AD23-4DDF-93DB-05FFBD7EFCA5");   // GUID_SESSION_DISPLAY_STATUS
    [DllImport("user32.dll")] static extern IntPtr RegisterPowerSettingNotification(IntPtr window, ref Guid setting, int flags);
    public static volatile int Display = -1;   // 0 off, 1 on, 2 dimmed; -1: Windows has said nothing
    public void Ask() { ShowInTaskbar = false; RegisterPowerSettingNotification(Handle, ref display, 0); }
    protected override void WndProc(ref Message m) {
        // (POWERBROADCAST_SETTING: which setting, how long its value is, and the value.)
        if (m.Msg == WM_POWERBROADCAST && m.WParam.ToInt64() == PBT_POWERSETTINGCHANGE && m.LParam != IntPtr.Zero
            && (Guid)Marshal.PtrToStructure(m.LParam, typeof(Guid)) == display) Display = Marshal.ReadInt32(m.LParam, 20);
        base.WndProc(ref m);
    }
}

// A small window that floats over all ordinary ones, as programs have them for tools and colors. It opens without the keyboard.
class Palette : PlainWindow {
    const int WS_EX_TOPMOST = 0x8;   // (TopMost, as Forms has it, would give it the keyboard)
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams { get { var how = base.CreateParams; how.ExStyle |= WS_EX_TOPMOST; return how; } }
}

// What the mouse brings to this program's windows, seen as the program takes it from its queue, whichever part of the window it
// is for: how often the left button went down and up, the right one, and how many notches the wheel turned. (What a press on a
// title bar or an edge brings after it, Windows takes itself.) A press of the right button ends here: a text would open its menu.
class Mouse : IMessageFilter {
    const int WM_NCLBUTTONDOWN = 0x00A1, WM_NCLBUTTONUP = 0x00A2, WM_NCLBUTTONDBLCLK = 0x00A3, WM_NCRBUTTONDOWN = 0x00A4, WM_NCRBUTTONUP = 0x00A5,
        WM_LBUTTONDOWN = 0x0201, WM_LBUTTONUP = 0x0202, WM_LBUTTONDBLCLK = 0x0203, WM_RBUTTONDOWN = 0x0204, WM_RBUTTONUP = 0x0205, WM_RBUTTONDBLCLK = 0x0206, WM_MOUSEWHEEL = 0x020A;
    const uint GA_ROOT = 2;
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint which);
    readonly Dictionary<long, int[]> got = new Dictionary<long, int[]>();   // for each window: down, up, right, rightUp, wheel

    public int[] Of(IntPtr window) {
        int[] one;
        if (!got.TryGetValue(window.ToInt64(), out one)) got[window.ToInt64()] = one = new int[5];
        return one;
    }

    public bool PreFilterMessage(ref Message m) {
        if (m.Msg != WM_MOUSEWHEEL && (m.Msg < WM_LBUTTONDOWN || m.Msg > WM_RBUTTONDBLCLK) && (m.Msg < WM_NCLBUTTONDOWN || m.Msg > WM_NCRBUTTONUP)) return false;
        int[] one = Of(GetAncestor(m.HWnd, GA_ROOT));
        switch (m.Msg) {
            case WM_LBUTTONDOWN: case WM_LBUTTONDBLCLK: case WM_NCLBUTTONDOWN: case WM_NCLBUTTONDBLCLK: one[0]++; return false;
            case WM_LBUTTONUP: case WM_NCLBUTTONUP: one[1]++; return false;
            case WM_RBUTTONDOWN: case WM_RBUTTONDBLCLK: case WM_NCRBUTTONDOWN: one[2]++; return true;
            case WM_RBUTTONUP: case WM_NCRBUTTONUP: one[3]++; return true;
            default: one[4] += Math.Abs((short)((m.WParam.ToInt64() >> 16) & 0xFFFF)) / 120; return false;
        }
    }
}

// How late a window is that wants to be drawn anew every 33 ms, as one of somebody at the computer is: for each time
// how many ms after it was due its turn came, and how many until its picture was on the screen. A thread of its own
// says when it is due, as a window's own timers here only know 16 ms steps.
class Watch {
    const double EveryMs = 33;
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
    [DllImport("winmm.dll")] static extern uint timeEndPeriod(uint ms);
    [DllImport("dwmapi.dll")] static extern int DwmFlush();
    readonly Form window;
    readonly long began = Stopwatch.GetTimestamp();
    readonly List<double[]> late = new List<double[]>();
    volatile bool over;

    public Watch(Form f) {
        window = f;
        var thread = new Thread(Run);
        thread.IsBackground = true;
        thread.Start();
    }

    void Run() {
        long every = (long)(EveryMs * Stopwatch.Frequency / 1000), due = began + every;
        timeBeginPeriod(1);   // sleeps to the millisecond, for this program alone
        try {
            while (!over) {
                long left = due - Stopwatch.GetTimestamp();
                if (left > 0) { Thread.Sleep((int)(left * 1000 / Stopwatch.Frequency)); continue; }
                long now = 0;
                window.Invoke(new Action(() => { now = Stopwatch.GetTimestamp(); window.Refresh(); }));
                DwmFlush();
                long drawn = Stopwatch.GetTimestamp();
                lock (late) { late.Add(new[] { Ms(now - due), Ms(drawn - due) }); }
                // (Turns that were missed altogether are this one's lateness, and don't come later.)
                do { due += every; } while (due <= now);
            }
        } catch (InvalidOperationException) { }   // the window is closed
        finally { timeEndPeriod(1); }
    }

    static double Ms(long ticks) { return Math.Round(ticks * 1000.0 / Stopwatch.Frequency, 1); }

    public Dictionary<string, object> End() {
        over = true;
        lock (late) return new Dictionary<string, object> { { "from", began }, { "to", Stopwatch.GetTimestamp() }, { "late", late.ToArray() } };
    }
}

public static class LiveWindows {
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] static extern void mouse_event(uint flags, int x, int y, uint data, UIntPtr extra);
    [DllImport("user32.dll")] static extern IntPtr GetTopWindow(IntPtr parent);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint which);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int what);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint process);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int what, out int value, int size);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentThread();
    [DllImport("kernel32.dll")] static extern bool QueryThreadCycleTime(IntPtr thread, out ulong cycles);
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, uint message, IntPtr w, IntPtr l);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int what, out RECT r, int size);
    [StructLayout(LayoutKind.Sequential)] struct LASTINPUTINFO { public uint Size, Time; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO info);
    [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint what, uint more, out int value, uint keep);
    [DllImport("user32.dll", SetLastError = true)] static extern bool SystemParametersInfo(uint what, uint more, IntPtr value, uint keep);

    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool EndMenu();
    [StructLayout(LayoutKind.Sequential)] struct APPBARDATA { public int Size; public IntPtr Window; public uint Message, Edge; public RECT At; public IntPtr More; }
    [DllImport("shell32.dll")] static extern UIntPtr SHAppBarMessage(uint what, ref APPBARDATA data);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string name, string title);
    [StructLayout(LayoutKind.Sequential)] struct CURSORINFO { public int Size, Flags; public IntPtr Shape; public int X, Y; }
    [DllImport("user32.dll", SetLastError = true)] static extern bool GetCursorInfo(ref CURSORINFO info);
    [DllImport("user32.dll")] static extern IntPtr LoadCursor(IntPtr module, IntPtr which);

    static readonly Dictionary<long, PlainWindow> open = new Dictionary<long, PlainWindow>();
    static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    static Watch watch;
    static readonly Mouse mouse = new Mouse();
    static readonly Dictionary<long, int> lost = new Dictionary<long, int>();   // how often each window with a text to write in lost the keyboard
    static int chosen;                                                         // how many items were picked in the menu

    static RECT Visible(IntPtr h) {
        RECT r;
        if (DwmGetWindowAttribute(h, 9, out r, Marshal.SizeOf(typeof(RECT))) != 0) GetWindowRect(h, out r);   // DWMWA_EXTENDED_FRAME_BOUNDS
        return r;
    }
    static RECT Visible(Form f) { return Visible(f.Handle); }

    // Which other window is in front of that one at a point, for the mouse, or null: one that lets clicks through or that
    // nobody sees is none. (`apart`: the app's process, whose windows are passed over.)
    static bool IsDesktop(string name) { return name == "Progman" || name == "WorkerW"; }
    static string Over(Form f, int x, int y, uint apart) {
        const uint GW_HWNDNEXT = 2;
        const int GWL_EXSTYLE = -20, WS_EX_TRANSPARENT = 0x20, DWMWA_CLOAKED = 14;
        for (IntPtr h = GetTopWindow(IntPtr.Zero); h != IntPtr.Zero; h = GetWindow(h, GW_HWNDNEXT)) {
            uint process;
            int cloaked;
            GetWindowThreadProcessId(h, out process);
            if (process == apart || !IsWindowVisible(h) || IsIconic(h) || (GetWindowLong(h, GWL_EXSTYLE) & WS_EX_TRANSPARENT) != 0) continue;
            if (DwmGetWindowAttribute(h, DWMWA_CLOAKED, out cloaked, sizeof(int)) == 0 && cloaked != 0) continue;
            RECT r = Visible(h);
            if (x < r.Left || x >= r.Right || y < r.Top || y >= r.Bottom) continue;
            if (h == f.Handle) return null;
            if (IsDesktop(ClassOf(h))) break;          // (the last one of all, and Explorer's)
            try { return "a window of " + Process.GetProcessById((int)process).ProcessName; } catch (Exception) { return "a window of process " + process; }
        }
        return "nothing of it is there";
    }

    static Dictionary<string, object> Box(int x, int y, int width, int height) {
        return new Dictionary<string, object> { { "x", x }, { "y", y }, { "width", width }, { "height", height } };
    }

    static Dictionary<string, object> Told(Form f) {
        RECT r = Visible(f);
        return new Dictionary<string, object> { { "id", f.Handle.ToInt64() }, { "frame", Box(r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top) } };
    }

    // Whether it is full screen as Windows sees it: over all of the screen, and in front with the focus.
    static Dictionary<string, object> ToldFull(Form f) {
        RECT r = Visible(f);
        Rectangle s = Screen.PrimaryScreen.Bounds;
        bool covers = r.Left <= s.Left && r.Top <= s.Top && r.Right >= s.Right && r.Bottom >= s.Bottom;
        bool front = GetForegroundWindow() == f.Handle;
        var answer = Told(f);
        answer["full"] = covers && front;
        if (!covers) answer["why"] = "it does not cover the screen";
        else if (!front) answer["why"] = "Windows did not bring it to the front";
        return answer;
    }

    // The system's own clock, as the app's log has it with each line (`qpc`).
    static Dictionary<string, object> Now() { return new Dictionary<string, object> { { "clock", Stopwatch.GetTimestamp() } }; }

    // How fast the processor counts: a hundred times 10 ms of work, each as [ms, cycles of this thread].
    static Dictionary<string, object> Rate() {
        IntPtr self = GetCurrentThread();
        ThreadPriority usual = Thread.CurrentThread.Priority;
        var pieces = new List<double[]>();
        long piece = Stopwatch.Frequency / 100;
        Thread.CurrentThread.Priority = ThreadPriority.Highest;
        try {
            for (int i = 0; i < 100; i++) {
                // (The time is read first and last, so whoever gets in between only makes a piece longer.)
                ulong first, last;
                long from = Stopwatch.GetTimestamp();
                if (!QueryThreadCycleTime(self, out first)) break;
                while (Stopwatch.GetTimestamp() - from < piece) { }
                if (!QueryThreadCycleTime(self, out last)) break;
                pieces.Add(new[] { (Stopwatch.GetTimestamp() - from) * 1000.0 / Stopwatch.Frequency, (double)(last - first) });
            }
        } finally { Thread.CurrentThread.Priority = usual; }
        object registry = Microsoft.Win32.Registry.GetValue(@"HKEY_LOCAL_MACHINE\HARDWARE\DESCRIPTION\System\CentralProcessor\0", "~MHz", null);
        return new Dictionary<string, object> { { "pieces", pieces.ToArray() }, { "registry", registry } };
    }

    // How many ms ago the last input was, asked as the app does it (src-tauri/src/system/windows.rs, idle_ms).
    static double Idle() {
        var last = new LASTINPUTINFO { Size = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO)) };
        return GetLastInputInfo(ref last) ? unchecked((uint)Environment.TickCount - last.Time) : 0;
    }

    // Whether Windows shows animations. Where it doesn't, a web page is told that less motion is wanted.
    static bool Animations() {
        const uint SPI_GETCLIENTAREAANIMATION = 0x1042;
        int on;
        return !SystemParametersInfo(SPI_GETCLIENTAREAANIMATION, 0, out on, 0) || on != 0;
    }

    // ---------- what goes on at the computer ----------
    [StructLayout(LayoutKind.Sequential)] struct SYSTEM_POWER_STATUS { public byte Line, Battery, Percent, Saver; public uint Life, FullLife; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public uint Size; public RECT Monitor, Work; public uint Flags; }
    delegate bool EachScreen(IntPtr monitor, IntPtr dc, IntPtr at, IntPtr more);
    [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS status);
    [DllImport("user32.dll")] static extern bool EnumDisplayMonitors(IntPtr dc, IntPtr clip, EachScreen each, IntPtr more);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFO info);
    [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr monitor, int kind, out uint x, out uint y);
    [DllImport("user32.dll")] static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint access);
    [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr desktop);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr thing, int what, StringBuilder text, int size, out int needed);
    [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint state);

    static double Ms() { return Stopwatch.GetTimestamp() * 1000.0 / Stopwatch.Frequency; }
    static double Wall() { return Math.Round((DateTime.UtcNow.Ticks - 621355968000000000L) / 10000.0); }

    // Whether the person's own desktop gets what is typed. The lock screen, what Windows asks for an administrator and a screen
    // saver with a password have one of their own, which this program may not open.
    static bool InFront() {
        const uint DESKTOP_READOBJECTS = 1;
        const int UOI_NAME = 2;
        IntPtr desktop = OpenInputDesktop(0, false, DESKTOP_READOBJECTS);
        if (desktop == IntPtr.Zero) return false;
        try {
            var name = new StringBuilder(256);
            int needed;
            return GetUserObjectInformation(desktop, UOI_NAME, name, 2 * name.Capacity, out needed) && name.ToString() == "Default";
        } finally { CloseDesktop(desktop); }
    }

    static Dictionary<string, object> Power() {
        var told = new Dictionary<string, object> { { "ac", null }, { "charging", null }, { "percent", null }, { "saver", null } };
        SYSTEM_POWER_STATUS s;
        if (!GetSystemPowerStatus(out s)) return told;
        bool known = s.Battery != 255, none = known && (s.Battery & 128) != 0;   // (without a battery it can only be plugged in)
        if (s.Line == 1 || (s.Line == 255 && none)) told["ac"] = true;
        if (s.Line == 0) told["ac"] = false;
        if (known) told["charging"] = (s.Battery & 8) != 0;
        if (s.Percent <= 100 && !none) told["percent"] = (int)s.Percent;
        told["saver"] = s.Saver == 1;
        return told;
    }

    static List<object> Screens() {
        var all = new List<object>();
        EachScreen each = (monitor, dc, at, more) => {
            var info = new MONITORINFO { Size = (uint)Marshal.SizeOf(typeof(MONITORINFO)) };
            if (!GetMonitorInfo(monitor, ref info)) return true;
            object scale = null;
            uint x, y;
            if (GetDpiForMonitor(monitor, 0, out x, out y) == 0) scale = x / 96.0;
            RECT b = info.Monitor;
            all.Add(new Dictionary<string, object> { { "x", b.Left }, { "y", b.Top }, { "width", b.Right - b.Left }, { "height", b.Bottom - b.Top }, { "scale", scale }, { "primary", (info.Flags & 1) != 0 } });
            return true;
        };
        EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, each, IntPtr.Zero);
        GC.KeepAlive(each);
        return all;
    }

    // One look, null for what Windows doesn't say. (Of heat it says nothing.)
    static Dictionary<string, object> Look() {
        double t = Ms();
        var last = new LASTINPUTINFO { Size = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO)) };
        object idle = null, display = null;
        if (GetLastInputInfo(ref last)) idle = (double)unchecked((uint)Environment.TickCount - last.Time);
        if (Session.Display >= 0) display = Session.Display != 0;
        return new Dictionary<string, object> { { "t", t }, { "wall", Wall() }, { "idle", idle }, { "front", InFront() }, { "display", display },
            { "screens", Screens() }, { "power", Power() }, { "thermal", null } };
    }

    static Session session;
    static void Listen() {
        if (session != null) return;
        session = new Session();
        session.Ask();
        Comes(2000, () => { Application.DoEvents(); return Session.Display >= 0; });
    }

    // From `guard` on a thread of its own looks every second, whatever the other commands do; `guarded` ends it. One look that fails leaves a hole.
    static List<object> looks;
    static readonly object looking = new object();
    static void Guard() {
        var mine = new List<object>();
        lock (looking) looks = mine;
        var thread = new Thread(() => {
            for (;;) {
                Dictionary<string, object> one = null;
                try { one = Look(); } catch (Exception) { }
                lock (looking) {
                    if (looks != mine) return;
                    if (one != null) mine.Add(one);
                }
                Thread.Sleep(1000);
            }
        });
        thread.IsBackground = true;
        thread.Start();
    }

    // ---------- what each process has used ----------
    [DllImport("ntdll.dll")] static extern int NtQuerySystemInformation(int what, IntPtr into, int size, out int needed);
    [DllImport("kernel32.dll")] static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll")] static extern bool GetProcessTimes(IntPtr process, out long created, out long ended, out long kernel, out long user);
    [DllImport("kernel32.dll")] static extern bool QueryProcessCycleTime(IntPtr process, out ulong cycles);
    [DllImport("kernel32.dll", EntryPoint = "K32GetProcessMemoryInfo")] static extern bool GetProcessMemoryInfo(IntPtr process, ref MEMORY told, int size);
    // (PROCESS_MEMORY_COUNTERS_EX2, which Windows has had since September 2023. An earlier one leaves the last two alone, or says no.)
    [StructLayout(LayoutKind.Sequential)] struct MEMORY {
        public int Size, Faults;
        public IntPtr PeakWorkingSet, WorkingSet, PeakPaged, Paged, PeakNonPaged, NonPaged, Pagefile, PeakPagefile, Private, PrivateWorkingSet;
        public long SharedCommit;
    }
    static readonly string[] NAMED = { "dwm.exe", "msedgewebview2.exe", "companions.exe" };   // no other name leaves this program

    // All of them in one answer, so it is the same moment for each of them and for the whole computer, and Windows gives it to every program also for
    // its own processes, such as the compositor. Its form (SYSTEM_PROCESS_INFORMATION) is only partly documented. Whether it is the one known
    // here shows this program's own entry, as Windows tells each program in a documented way what it has used itself: when that
    // doesn't fit there is an error, and no number. What is private of a working set only newer ones tell a program of itself: on the others nobody has that number.
    //
    // `worked` is what all of them together have used since this program asked first, in the cycles each is counted in. Windows' own count of how long
    // the cores did nothing (GetSystemTimes) only looks who is at work when the clock ticks, 64 times a second: whoever is woken by that tick and is done before the
    // next one is never seen, and frames are drawn just so. Each process is followed from one list to the next, so one that has ended since keeps what it had used
    // by the last list it was in. (The one with the number 0 is what a core does that has nothing to do. What the computer does for its devices in between is in none.)
    static Dictionary<string, long> before;
    static long worked;
    static Dictionary<string, object> Usage() {
        const int SystemProcessInformation = 5, TOO_SMALL = unchecked((int)0xC0000004);
        if (IntPtr.Size != 8) throw new InvalidOperationException("only a 64-bit Windows can be asked what each process uses");
        long idle, kernel, user, since = 0;
        int size = 1 << 20, needed, status;
        double t, wall, began;
        IntPtr list = Marshal.AllocHGlobal(size);
        try {
            for (;;) {
                began = Ms();
                if (!GetSystemTimes(out idle, out kernel, out user)) throw new InvalidOperationException("Windows does not say how busy the computer is");
                status = NtQuerySystemInformation(SystemProcessInformation, list, size, out needed);
                t = Ms();
                wall = Wall();
                if (status != TOO_SMALL) break;
                size = Math.Max(size, needed) + (1 << 18);   // (more may have come since)
                Marshal.FreeHGlobal(list);
                list = IntPtr.Zero;
                list = Marshal.AllocHGlobal(size);
            }
            if (status != 0) throw new InvalidOperationException("Windows does not say what each process uses");
            int self = Process.GetCurrentProcess().Id;
            bool fits = false, sets = false;
            const string OTHER_FORM = "Windows tells in another form than the known one what each process uses";
            const int FIXED = 256;   // bytes of a process before its threads
            long end = Math.Min(size, needed), begin = list.ToInt64();
            var processes = new List<object>();
            var now = new Dictionary<string, long>();
            for (long at = 0; ; ) {
                if (at + FIXED > end) throw new InvalidOperationException(OTHER_FORM);
                var p = new IntPtr(begin + at);
                long own = Marshal.ReadInt64(p, 8), cycles = Marshal.ReadInt64(p, 24), created = Marshal.ReadInt64(p, 32), inUser = Marshal.ReadInt64(p, 40), inKernel = Marshal.ReadInt64(p, 48);
                int letters = (ushort)Marshal.ReadInt16(p, 56) / 2, pid = (int)Marshal.ReadInt64(p, 80);
                IntPtr text = Marshal.ReadIntPtr(p, 64);
                if (text != IntPtr.Zero && (text.ToInt64() < begin || text.ToInt64() + 2 * letters > begin + end)) throw new InvalidOperationException(OTHER_FORM);
                long resident = Marshal.ReadInt64(p, 144), bytes = Marshal.ReadInt64(p, 200);
                string name = text == IntPtr.Zero ? "" : Marshal.PtrToStringUni(text, letters);
                if (pid != 0) {
                    string which = pid + " " + created;
                    long was;
                    if (before == null || !before.TryGetValue(which, out was)) was = 0;
                    now[which] = cycles;
                    since += Math.Max(0, cycles - was);
                }
                if (pid == self) { fits = Fits(created, inKernel, inUser, cycles, resident, bytes); sets = FitsSet(own); }
                processes.Add(new Dictionary<string, object> { { "ProcessId", pid }, { "ParentProcessId", (int)Marshal.ReadInt64(p, 88) }, { "SessionId", Marshal.ReadInt32(p, 100) },
                    { "Name", Array.IndexOf(NAMED, name.ToLowerInvariant()) >= 0 ? name.ToLowerInvariant() : "" }, { "Started", created > 0 ? (created - 116444736000000000L) / 10000 : 0 },
                    { "KernelModeTime", inKernel }, { "UserModeTime", inUser }, { "Cycles", cycles }, { "PrivatePageCount", bytes }, { "WorkingSetSize", resident },
                    { "PrivateWorkingSet", own }, { "HandleCount", Marshal.ReadInt32(p, 96) } });
                int next = Marshal.ReadInt32(p, 0);
                if (next == 0) break;
                if (next < FIXED) throw new InvalidOperationException(OTHER_FORM);
                at += next;
            }
            if (!fits) throw new InvalidOperationException(OTHER_FORM);
            if (!sets) foreach (Dictionary<string, object> one in processes) one["PrivateWorkingSet"] = null;
            if (before != null) worked += since;
            before = now;
            return new Dictionary<string, object> { { "t", t }, { "wall", wall }, { "took", t - began }, { "worked", worked }, { "all", (kernel + user) / 1e7 }, { "processes", processes } };
        } finally { Marshal.FreeHGlobal(list); }
    }
    // Whether these are this program's own numbers of a moment ago.
    static bool Fits(long created, long inKernel, long inUser, long cycles, long resident, long bytes) {
        const long SECOND = 10000000, MB = 1 << 20;
        long begun, ended, kernel, user;
        ulong counted;
        if (!GetProcessTimes(GetCurrentProcess(), out begun, out ended, out kernel, out user) || !QueryProcessCycleTime(GetCurrentProcess(), out counted)) return false;
        return created == begun && inKernel <= kernel && kernel - inKernel < SECOND && inUser <= user && user - inUser < SECOND
            && cycles > 0 && cycles <= (long)counted && resident > 0 && Math.Abs(bytes - Process.GetCurrentProcess().PrivateMemorySize64) < 64 * MB;
    }
    static bool FitsSet(long own) {
        const long MB = 1 << 20;
        var told = new MEMORY();
        told.Size = Marshal.SizeOf(typeof(MEMORY));
        if (!GetProcessMemoryInfo(GetCurrentProcess(), ref told, told.Size)) return false;
        long set = told.PrivateWorkingSet.ToInt64();
        return set > 0 && own > 0 && own <= told.PeakWorkingSet.ToInt64() && Math.Abs(own - set) < 8 * MB;
    }

    static int Int(Dictionary<string, object> c, string key) { return Convert.ToInt32(c[key]); }

    // Puts its visible frame there: what the borders add is measured once it's shown.
    static void Place(Form f, Dictionary<string, object> c) {
        f.WindowState = FormWindowState.Normal;
        f.Bounds = new Rectangle(Int(c, "x"), Int(c, "y"), Int(c, "width"), Int(c, "height"));
        Application.DoEvents();
        RECT seen = Visible(f), all;
        GetWindowRect(f.Handle, out all);
        f.Bounds = Rectangle.FromLTRB(Int(c, "x") - (seen.Left - all.Left), Int(c, "y") - (seen.Top - all.Top),
            Int(c, "x") + Int(c, "width") + (all.Right - seen.Right), Int(c, "y") + Int(c, "height") + (all.Bottom - seen.Bottom));
        Application.DoEvents();
    }

    // In front with the keyboard focus: Windows only lets a program that has just had a key do that.
    static void Front(Form f) {
        keybd_event(0x12, 0, 0, UIntPtr.Zero);   // Alt down and up
        keybd_event(0x12, 0, 2, UIntPtr.Zero);
        f.BringToFront();
        SetForegroundWindow(f.Handle);
        Application.DoEvents();
    }

    // ---------- the system's window for saving ----------
    // It is a dialog in the app's own process, with a field and buttons of the usual kinds in it, whatever is drawn around
    // them. So it is read with the messages they all know, and cancelled and answered with them, wherever the keyboard is.
    // (None of these waits for a program that hangs.) A place is typed with the real keyboard, and confirmed with Enter.
    delegate bool Each(IntPtr h, IntPtr more);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr more);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Each each, IntPtr more);
    [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr h, int id);
    [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr h);
    [DllImport("user32.dll", SetLastError = true)] static extern bool PostMessage(IntPtr h, uint message, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder name, int most);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint message, IntPtr w, IntPtr l, uint how, uint ms, out IntPtr result);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint message, IntPtr w, StringBuilder text, uint how, uint ms, out IntPtr result);
    [StructLayout(LayoutKind.Sequential)] struct GUITHREADINFO { public int Size, Flags; public IntPtr Active, Focus, Capture, MenuOwner, MoveSize, Caret; public RECT CaretPlace; }
    [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref GUITHREADINFO info);
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int X, Y; public uint Data, Flags, Time; public UIntPtr Extra; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort Key, Scan; public uint Flags, Time; public UIntPtr Extra; }
    [StructLayout(LayoutKind.Explicit)] struct EITHER { [FieldOffset(0)] public MOUSEINPUT Mouse; [FieldOffset(0)] public KEYBDINPUT Keyboard; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint Type; public EITHER Of; }
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, INPUT[] inputs, int size);
    const uint SMTO_ABORTIFHUNG = 0x0002;
    const int IDOK = 1, IDCANCEL = 2, IDYES = 6, IDNO = 7;

    static string ClassOf(IntPtr h) {
        var name = new StringBuilder(256);
        GetClassName(h, name, name.Capacity);
        return name.ToString();
    }
    static string TextOf(IntPtr h) {
        const uint WM_GETTEXT = 0x000D;
        var text = new StringBuilder(2048);
        IntPtr length;
        return SendMessageTimeout(h, WM_GETTEXT, new IntPtr(text.Capacity), text, SMTO_ABORTIFHUNG, 1000, out length) == IntPtr.Zero ? "" : text.ToString();
    }
    // What can be seen in a window, down to the last control.
    static List<IntPtr> Inside(IntPtr window) {
        var found = new List<IntPtr>();
        EnumChildWindows(window, (h, more) => { if (IsWindowVisible(h)) found.Add(h); return true; }, IntPtr.Zero);
        return found;
    }
    // The dialogs of a process that are on the screen, the one in front first.
    static List<IntPtr> Dialogs(uint process) {
        var found = new List<IntPtr>();
        EnumWindows((h, more) => {
            uint whose;
            GetWindowThreadProcessId(h, out whose);
            if (whose == process && IsWindowVisible(h) && ClassOf(h) == "#32770") found.Add(h);
            return true;
        }, IntPtr.Zero);
        return found;
    }
    // The field for the file's name, by the numbers it has in the windows for saving and for opening. Zero in any other dialog.
    static IntPtr NameField(IntPtr dialog) {
        return Inside(dialog).Find(h => ClassOf(h) == "Edit" && (GetDlgCtrlID(h) == 1001 || GetDlgCtrlID(h) == 1148));
    }
    static List<string> Buttons(IntPtr dialog) {
        return Inside(dialog).FindAll(h => ClassOf(h) == "Button").ConvertAll(h => TextOf(h).Replace("&", "")).FindAll(text => text != "");
    }
    // The folder it shows, as its address bar says it ("Address: C:\Users"). Empty when it says none.
    static string FolderOf(IntPtr dialog) {
        IntPtr bar = Inside(dialog).Find(h => ClassOf(h) == "ToolbarWindow32" && ClassOf(GetParent(h)) == "Breadcrumb Parent");
        string text = bar == IntPtr.Zero ? "" : TextOf(bar);
        return text.Substring(text.IndexOf(": ") < 0 ? 0 : text.IndexOf(": ") + 2);
    }
    // In words, what there was to see: every field, and whatever else has a text.
    static string Saw(uint process) {
        return string.Join("; ", Dialogs(process).ConvertAll(d => "\"" + TextOf(d) + "\" with " + string.Join(", ", Inside(d).FindAll(h => ClassOf(h) == "Edit" || TextOf(h) != "").ConvertAll(h => ClassOf(h) + " " + GetDlgCtrlID(h) + " \"" + TextOf(h) + "\""))));
    }

    // Null when that dialog belongs to the window `own` and is in front of it, else what is wrong.
    static string WhyNotAbove(IntPtr dialog, IntPtr own) {
        const uint GW_HWNDNEXT = 2, GW_OWNER = 4;
        if (GetWindow(dialog, GW_OWNER) != own) return "it does not belong to the settings window";
        for (IntPtr h = GetTopWindow(IntPtr.Zero); h != IntPtr.Zero; h = GetWindow(h, GW_HWNDNEXT)) {
            if (h == dialog) return null;
            if (h == own) return "the settings window is in front of it";
        }
        return "it is not on the screen";
    }

    // The windows for saving of a process, and what Windows asks in front of them. (A question whether a file may be replaced
    // has a title of its own. Whatever Windows says no to has the title of the window for saving.)
    static Dictionary<string, object> Savers(uint process, IntPtr own) {
        var all = Dialogs(process);
        var savers = all.FindAll(d => NameField(d) != IntPtr.Zero);
        IntPtr question = all.Find(d => !savers.Contains(d));
        var open = savers.ConvertAll(d => {
            string behind = WhyNotAbove(d, own);
            var told = new Dictionary<string, object> { { "name", TextOf(NameField(d)) }, { "at", FolderOf(d) }, { "above", behind == null }, { "how", behind ?? "it belongs to the settings window, in front of it" } };
            if (question != IntPtr.Zero) {
                string title = TextOf(question);
                var buttons = Buttons(question);
                var words = Inside(question).FindAll(h => ClassOf(h) == "Static").ConvertAll(h => TextOf(h)).FindAll(text => text != "");
                told["asks"] = new Dictionary<string, object> { { "text", (title + " " + string.Join(" ", words)).Trim() }, { "buttons", buttons }, { "replaces", title != TextOf(d) } };
            }
            return told;
        });
        return new Dictionary<string, object> { { "open", open }, { "saw", Saw(process) } };
    }

    static Dictionary<string, object> Why(string why) {
        var answer = new Dictionary<string, object>();
        if (why != null) answer["why"] = why;
        return answer;
    }

    // Where what is typed goes now.
    static IntPtr Keyboard() {
        var info = new GUITHREADINFO { Size = Marshal.SizeOf(typeof(GUITHREADINFO)) };
        return GetGUIThreadInfo(0, ref info) ? info.Focus : IntPtr.Zero;
    }
    // One key down and up: `key`, or with 0 the one that writes this letter, whatever the keyboard has on it.
    static bool Key(ushort key, char letter) {
        const uint KEYBOARD = 1, UP = 0x0002, UNICODE = 0x0004;
        var down = new INPUT { Type = KEYBOARD };
        down.Of.Keyboard = new KEYBDINPUT { Key = key, Scan = letter, Flags = key == 0 ? UNICODE : 0 };
        var up = down;
        up.Of.Keyboard.Flags |= UP;
        return SendInput(2, new[] { down, up }, Marshal.SizeOf(typeof(INPUT))) == 2;
    }
    static bool Comes(int ms, Func<bool> ok) {
        for (var since = Stopwatch.StartNew(); ; Thread.Sleep(50)) {
            if (ok()) return true;
            if (since.ElapsedMilliseconds > ms) return false;
        }
    }

    // Types the whole path into the field for the name, in place of what is there, as a person does it. (Put there by a
    // message alone, the field shows it, and the file did not go there.) Null, or why not.
    static string Fill(uint process, string place) {
        const uint EM_SETSEL = 0x00B1;
        IntPtr dialog = Dialogs(process).Find(d => NameField(d) != IntPtr.Zero), result;
        if (dialog == IntPtr.Zero) return "there is no window with a field for the name: " + Saw(process);
        IntPtr field = NameField(dialog);
        // (It has the keyboard when it opens. Else a click brings it there.)
        if (!Comes(1000, () => Keyboard() == field)) {
            RECT r;
            GetWindowRect(field, out r);
            Cursor.Position = new Point((r.Left + r.Right) / 2, (r.Top + r.Bottom) / 2);
            mouse_event(0x0002u, 0, 0, 0, UIntPtr.Zero);
            mouse_event(0x0004u, 0, 0, 0, UIntPtr.Zero);
            if (!Comes(2000, () => Keyboard() == field)) return "the keyboard does not come to its field for the name, but is at \"" + ClassOf(Keyboard()) + "\"";
        }
        if (SendMessageTimeout(field, EM_SETSEL, IntPtr.Zero, new IntPtr(-1), SMTO_ABORTIFHUNG, 2000, out result) == IntPtr.Zero) return "its field for the name does not answer";
        foreach (char letter in place) {
            if (!Key(0, letter)) return "Windows does not let this program type (error " + Marshal.GetLastWin32Error() + ")";
            Thread.Sleep(2);
        }
        Comes(3000, () => TextOf(field) == place);
        Thread.Sleep(300);   // (whether it stays: a window that is still busy with its own start may write there, too)
        string has = TextOf(field);
        return has == place ? null : "its field for the name has \"" + has + "\" in it, not \"" + place + "\"";
    }

    // Confirms the place that is typed, cancels, or answers what Windows asks. Null, or why not.
    static string Press(uint process, string what) {
        const uint WM_COMMAND = 0x0111, TDM_CLICK_BUTTON = 0x0466;
        const ushort ENTER = 0x0D;
        var all = Dialogs(process);
        bool answers = what == "yes" || what == "no";
        IntPtr dialog = all.Find(d => (NameField(d) == IntPtr.Zero) == answers);
        if (dialog == IntPtr.Zero) return (answers ? "Windows asks nothing: " : "there is no window for saving: ") + Saw(process);
        if (what == "save") {
            if (Keyboard() != NameField(dialog)) return "the keyboard is not in its field for the name any more, but at \"" + ClassOf(Keyboard()) + "\"";
            return Key(ENTER, '\0') ? null : "Windows does not let this program type (error " + Marshal.GetLastWin32Error() + ")";
        }
        // (What Windows says no to has an OK alone, and the title of the window for saving. A question gets its No, also while
        // not all of its buttons are there yet.)
        bool tells = Buttons(dialog).Count == 1 && TextOf(dialog) == TextOf(all.Find(d => NameField(d) != IntPtr.Zero));
        int id = what == "cancel" ? IDCANCEL : what == "yes" ? IDYES : tells ? IDOK : IDNO;
        IntPtr button = GetDlgItem(dialog, id);
        if (button == IntPtr.Zero && !answers) return "it has no button for \"" + what + "\": " + Saw(process);
        if (button != IntPtr.Zero && !IsWindowEnabled(button)) return "\"" + TextOf(button).Replace("&", "") + "\" is switched off there";
        // (Newer questions have no such buttons, but take the number of one.)
        bool sent = button != IntPtr.Zero ? PostMessage(dialog, WM_COMMAND, new IntPtr(id), button) : PostMessage(dialog, TDM_CLICK_BUTTON, new IntPtr(id), IntPtr.Zero);
        return sent ? null : "\"" + what + "\" could not be pressed (error " + Marshal.GetLastWin32Error() + ")";
    }

    // ---------- a press to the millisecond ----------
    static double Number(Dictionary<string, object> c, string key, double without) { return c.ContainsKey(key) ? Convert.ToDouble(c[key]) : without; }

    // To the millisecond, which sleeping alone isn't: Windows wakes a program every 16 ms or so.
    static void Wait(double ms) {
        long end = Stopwatch.GetTimestamp() + (long)(Math.Max(0, ms) * Stopwatch.Frequency / 1000);
        for (long left; (left = end - Stopwatch.GetTimestamp()) > 0;) {
            if (left * 1000 / Stopwatch.Frequency > 20) Thread.Sleep(1);
        }
    }
    static double Since(long from) { return (Stopwatch.GetTimestamp() - from) * 1000.0 / Stopwatch.Frequency; }
    static Dictionary<string, object> Took(long from) { return new Dictionary<string, object> { { "from", from }, { "to", Stopwatch.GetTimestamp() } }; }
    static void Press(uint what) { mouse_event(what, 0, 0, 0, UIntPtr.Zero); }
    const uint LEFT_DOWN = 0x0002, LEFT_UP = 0x0004, RIGHT_DOWN = 0x0008, RIGHT_UP = 0x0010, WHEEL = 0x0800;

    // The pointer's shape on the screen now, whoever gave it.
    static string Shape() {
        var now = new CURSORINFO { Size = Marshal.SizeOf(typeof(CURSORINFO)) };
        if (!GetCursorInfo(ref now)) return "Windows does not say (error " + Marshal.GetLastWin32Error() + ")";
        if (now.Flags != 1) return "hidden";
        string[] names = { "arrow", "text", "hand", "move", "no entry", "wait", "left and right", "up and down" };
        int[] numbers = { 32512, 32513, 32649, 32646, 32648, 32514, 32644, 32645 };
        for (int i = 0; i < names.Length; i++) if (LoadCursor(IntPtr.Zero, new IntPtr(numbers[i])) == now.Shape) return names[i];
        return "another one";
    }

    // Which program is in front, and all windows on the screen, the one in front first (layer 1: those that are always on top).
    static Dictionary<string, object> Who() {
        const uint GW_HWNDNEXT = 2;
        const int GWL_EXSTYLE = -20, WS_EX_TOPMOST = 0x8, DWMWA_CLOAKED = 14;
        uint front, process;
        int cloaked;
        string name = "nobody";
        GetWindowThreadProcessId(GetForegroundWindow(), out front);
        try { if (front != 0) name = Process.GetProcessById((int)front).ProcessName; } catch (Exception) { name = "process " + front; }
        var order = new List<object>();
        for (IntPtr h = GetTopWindow(IntPtr.Zero); h != IntPtr.Zero && order.Count < 200; h = GetWindow(h, GW_HWNDNEXT)) {
            if (!IsWindowVisible(h) || IsIconic(h) || (DwmGetWindowAttribute(h, DWMWA_CLOAKED, out cloaked, sizeof(int)) == 0 && cloaked != 0)) continue;
            GetWindowThreadProcessId(h, out process);
            order.Add(new Dictionary<string, object> { { "id", h.ToInt64() }, { "pid", process }, { "layer", (GetWindowLong(h, GWL_EXSTYLE) & WS_EX_TOPMOST) != 0 ? 1 : 0 } });
        }
        return new Dictionary<string, object> { { "front", front }, { "name", name }, { "order", order } };
    }

    // The text somebody writes in, in a window that has one.
    static TextBox FieldOf(Form f) { return f == null || f.Controls.Count == 0 ? null : f.Controls[0] as TextBox; }
    static void Lost(Form f) { long id = f.Handle.ToInt64(); lost[id] = (lost.ContainsKey(id) ? lost[id] : 0) + 1; }

    static Dictionary<string, object> Handle(Dictionary<string, object> c) {
        PlainWindow f = null;
        if (c.ContainsKey("id")) open.TryGetValue(Convert.ToInt64(c["id"]), out f);
        switch ((string)c["do"]) {
            case "screen": {
                Rectangle b = Screen.PrimaryScreen.Bounds, w = Screen.PrimaryScreen.WorkingArea;
                return new Dictionary<string, object> { { "width", b.Width }, { "height", b.Height }, { "scale", 1 }, { "work", Box(w.X, w.Y, w.Width, w.Height) } };
            }
            case "open": {
                f = new PlainWindow { Text = "Live test", StartPosition = FormStartPosition.Manual, BackColor = Color.FromArgb(0x2E, 0x9E, 0x5B), MinimumSize = new Size(1, 1) };
                f.Show();
                Place(f, c);
                Front(f);
                open[f.Handle.ToInt64()] = f;
                return Told(f);
            }
            case "hasKeyboard":
                if (f == null) break;
                return new Dictionary<string, object> { { "keyboard", GetForegroundWindow() == f.Handle } };
            // As the mouse itself does it: Windows decides which window gets it.
            case "point":
                Cursor.Position = new Point(Int(c, "x"), Int(c, "y"));
                // (Putting it there is no movement of the mouse yet, and a hidden taskbar may wait for one.)
                if (c.ContainsKey("moves")) mouse_event(0x0001u, 0, 1, 0, UIntPtr.Zero);
                return new Dictionary<string, object>();
            case "button":
                mouse_event((bool)c["down"] ? 0x0002u : 0x0004u, 0, 0, 0, UIntPtr.Zero);
                return new Dictionary<string, object>();
            case "pointer":   // where it is, whoever moved it
                return new Dictionary<string, object> { { "x", Cursor.Position.X }, { "y", Cursor.Position.Y } };
            // (`down` and `up` are what came to the window beside whatever is in it; `anywhere` counts all of it, with its title bar.)
            case "clicks": {
                if (f == null) break;
                int[] got = mouse.Of(f.Handle);
                return new Dictionary<string, object> { { "down", f.Downs }, { "up", f.Ups }, { "anywhere", got[0] }, { "right", got[2] }, { "rightUp", got[3] }, { "wheel", got[4] } };
            }
            case "frame": {
                if (f == null) break;
                var told = Told(f);
                told["dpi"] = GetDpiForWindow(f.Handle);
                return told;
            }
            // The window has an empty text with the cursor in it.
            case "field": {
                if (f == null) break;
                var field = FieldOf(f);
                if (field == null) {
                    field = new TextBox { Multiline = true, Dock = DockStyle.Fill, Font = new Font("Consolas", 10) };
                    f.Controls.Add(field);
                    f.Deactivate += (s, e) => Lost(f);
                    field.LostFocus += (s, e) => Lost(f);
                }
                field.Clear();
                field.Focus();
                return new Dictionary<string, object>();
            }
            // What is in that text, how often its window or the text itself lost the keyboard since the text is there, and whether
            // what is typed goes into it now.
            case "typed": {
                var field = FieldOf(f);
                if (field == null) return new Dictionary<string, object> { { "error", "no text in that window" } };
                long id = f.Handle.ToInt64();
                return new Dictionary<string, object> { { "text", field.Text }, { "lost", lost.ContainsKey(id) ? lost[id] : 0 }, { "keyboard", Keyboard() == field.Handle } };
            }
            case "who":
                return Who();
            case "shape":
                return new Dictionary<string, object> { { "shape", Shape() } };
            // Types a text with the real keyboard, a letter every so many ms. (The helper does nothing else meanwhile, so it is one
            // of its own.)
            case "type": {
                long from = Stopwatch.GetTimestamp();
                string text = (string)c["text"];
                for (int nth = 0; nth < text.Length; nth++) {
                    Wait(nth * Number(c, "every", 60) - Since(from));
                    if (!Key(0, text[nth])) return Why("Windows does not let this program type (error " + Marshal.GetLastWin32Error() + ")");
                }
                return Took(from);
            }
            // Turns the wheel by one notch, so many times.
            case "wheel": {
                long from = Stopwatch.GetTimestamp();
                for (int nth = 0; nth < Int(c, "times"); nth++) {
                    Wait(nth * Number(c, "every", 50) - Since(from));
                    mouse_event(WHEEL, 0, 0, unchecked((uint)-120), UIntPtr.Zero);
                }
                return Took(from);
            }
            // Presses the right button where the pointer is, twice: `gap` ms lie between letting go and pressing again.
            case "rightTwice":
                for (int nth = 0; nth < 2; nth++) {
                    if (nth > 0) Wait(Number(c, "gap", 150));
                    Press(RIGHT_DOWN);
                    Wait(40);
                    Press(RIGHT_UP);
                }
                return new Dictionary<string, object>();
            // From one place to another at once, and `wait` ms after that a press there. Answers how long it really was.
            case "leap": {
                Cursor.Position = new Point(Int(c, "x"), Int(c, "y"));
                Wait(Number(c, "rest", 0));
                Cursor.Position = new Point(Int(c, "toX"), Int(c, "toY"));
                long left = Stopwatch.GetTimestamp();
                Wait(Number(c, "wait", 0));
                double waited = Since(left);
                Press(LEFT_DOWN);
                Wait(30);
                Press(LEFT_UP);
                return new Dictionary<string, object> { { "waited", waited } };
            }
            // Presses at a place, drags to another one and lets go.
            case "haul": {
                const int steps = 5;
                int x = Int(c, "x"), y = Int(c, "y");
                Cursor.Position = new Point(x, y);
                Wait(60);
                Press(LEFT_DOWN);
                for (int nth = 1; nth <= steps; nth++) {
                    Wait(20);
                    Cursor.Position = new Point(x + (Int(c, "toX") - x) * nth / steps, y + (Int(c, "toY") - y) * nth / steps);
                }
                Wait(20);
                Press(LEFT_UP);
                Wait(60);
                return new Dictionary<string, object>();
            }
            case "palette": {
                f = new Palette { Text = "Live test", StartPosition = FormStartPosition.Manual, BackColor = Color.FromArgb(0x2E, 0x9E, 0x5B), FormBorderStyle = FormBorderStyle.SizableToolWindow, ShowInTaskbar = false };
                f.Show();
                Place(f, c);
                open[f.Handle.ToInt64()] = f;
                return Told(f);
            }
            // A menu drops down with its corner there. (It takes this thread until it closes, so it opens after the answer. What is
            // asked meanwhile still gets its turn: Windows hands on messages while a menu is open.)
            case "menu": {
                if (f == null) break;
                var items = new MenuItem[10];
                for (int nth = 0; nth < items.Length; nth++) items[nth] = new MenuItem("An item of the menu, number " + (nth + 1), (s, e) => chosen++);
                var menu = new ContextMenu(items);
                var at = f.PointToClient(new Point(Int(c, "x"), Int(c, "y")));
                f.BeginInvoke(new Action(() => menu.Show(f, at)));
                return new Dictionary<string, object> { { "chosen", chosen } };
            }
            case "menuOver":
                EndMenu();
                Application.DoEvents();   // (an item that was picked is told now)
                return new Dictionary<string, object> { { "chosen", chosen } };
            // How large Windows shows everything, in steps from what it recommends for this screen (0): 100, 125, 150 % ... It holds for
            // all of the computer, so only for one that is lent out (unattended.mjs lentOut()). Windows says this nowhere in its
            // documentation, so whoever asks for it looks afterwards what came of it.
            case "scale": {
                const uint SPI_SETLOGICALDPIOVERRIDE = 0x009F;
                return SystemParametersInfo(SPI_SETLOGICALDPIOVERRIDE, unchecked((uint)Int(c, "steps")), IntPtr.Zero, 1) ? new Dictionary<string, object>() : Why("Windows refused it (error " + Marshal.GetLastWin32Error() + ")");
            }
            // Whether the taskbar hides itself, as the switch in Windows' settings has it: for all of the computer, too.
            case "hideTaskbar": {
                const uint ABM_GETSTATE = 0x4, ABM_SETSTATE = 0xA, ABS_AUTOHIDE = 0x1;
                bool on = (bool)c["on"];
                var bar = new APPBARDATA { Size = Marshal.SizeOf(typeof(APPBARDATA)), Window = FindWindow("Shell_TrayWnd", null), More = new IntPtr(on ? ABS_AUTOHIDE : 0) };
                SHAppBarMessage(ABM_SETSTATE, ref bar);
                bool hides = (SHAppBarMessage(ABM_GETSTATE, ref bar).ToUInt32() & ABS_AUTOHIDE) != 0;
                return hides == on ? new Dictionary<string, object>() : Why("Windows did not take the setting for its taskbar");
            }
            case "taskbar": {   // where its upper edge really is
                RECT its;
                return GetWindowRect(FindWindow("Shell_TrayWnd", null), out its) ? new Dictionary<string, object> { { "top", its.Top } } : Why("there is no taskbar");
            }
            case "over":
                if (f == null) break;
                return new Dictionary<string, object> { { "over", Over(f, Int(c, "x"), Int(c, "y"), (uint)Int(c, "apart")) } };
            case "place":
                if (f == null) break;
                Place(f, c);
                return Told(f);
            case "drag": {   // as by its title bar: there, at the size it has
                if (f == null) break;
                RECT seen = Visible(f);
                f.Location = new Point(f.Left + Int(c, "x") - seen.Left, f.Top + Int(c, "y") - seen.Top);
                return Now();
            }
            // A text fills the window, one that could be typed in as in any editor; but nobody is in it.
            case "write": {
                if (f == null) break;
                var text = new TextBox { Multiline = true, WordWrap = false, ScrollBars = ScrollBars.Vertical, Dock = DockStyle.Fill, TabStop = false, Font = new Font("Consolas", 10) };
                text.Lines = (string[])((ArrayList)c["lines"]).ToArray(typeof(string));
                f.Controls.Add(text);
                f.ActiveControl = null;
                return new Dictionary<string, object>();
            }
            // That line of it (from 0) comes to the top, as far as the text goes. As a program does it: neither the pointer
            // nor the keyboard has a part in it.
            case "scroll": {
                var text = f == null || f.Controls.Count == 0 ? null : f.Controls[0] as TextBox;
                if (text == null) return new Dictionary<string, object> { { "error", "no text in that window" } };
                const uint EM_GETFIRSTVISIBLELINE = 0x00CE, EM_LINESCROLL = 0x00B6;
                int first = SendMessage(text.Handle, EM_GETFIRSTVISIBLELINE, IntPtr.Zero, IntPtr.Zero).ToInt32();
                SendMessage(text.Handle, EM_LINESCROLL, IntPtr.Zero, new IntPtr(Int(c, "line") - first));
                return new Dictionary<string, object> { { "first", SendMessage(text.Handle, EM_GETFIRSTVISIBLELINE, IntPtr.Zero, IntPtr.Zero).ToInt32() } };
            }
            case "warp":
                SetCursorPos(Int(c, "x"), Int(c, "y"));
                return Now();
            // One step to the side and one back. Answers how long ago the last input was right before and right after it, and
            // whether Windows shows animations.
            case "nudge": {
                double before = Idle();
                mouse_event(0x0001, 1, 0, 0, UIntPtr.Zero);
                mouse_event(0x0001, -1, 0, 0, UIntPtr.Zero);
                Thread.Sleep(100);   // (until it has come through)
                return new Dictionary<string, object> { { "idle", new[] { before, Idle() } }, { "animations", Animations() } };
            }
            // Has Windows show animations, or none, until somebody logs off: with the 0 at the end it isn't kept for later.
            case "animate": {
                const uint SPI_SETCLIENTAREAANIMATION = 0x1043;
                bool on = (bool)c["on"];
                if (!SystemParametersInfo(SPI_SETCLIENTAREAANIMATION, 0, new IntPtr(on ? 1 : 0), 0)) return new Dictionary<string, object> { { "why", "Windows refused it (error " + Marshal.GetLastWin32Error() + ")" } };
                return Animations() == on ? new Dictionary<string, object>() : new Dictionary<string, object> { { "why", "Windows took it and changed nothing" } };
            }
            case "clock":
                return Now();
            case "rate":
                return Rate();
            case "look": {
                Listen();
                var told = Look();
                told["perMs"] = Stopwatch.Frequency / 1000.0;
                told["animations"] = Animations();
                return told;
            }
            case "guard":
                Listen();
                Guard();
                return new Dictionary<string, object>();
            case "guarded": {
                List<object> told;
                lock (looking) { told = looks; looks = null; }
                if (told == null) return new Dictionary<string, object> { { "error", "nobody was looking" } };
                return new Dictionary<string, object> { { "looks", told } };
            }
            // As long as this thread lives: the system and the screen stay on.
            case "awake": {
                const uint ES_CONTINUOUS = 0x80000000, ES_SYSTEM_REQUIRED = 1, ES_DISPLAY_REQUIRED = 2;
                if (SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED) != 0) return new Dictionary<string, object>();
                return new Dictionary<string, object> { { "why", "Windows refused it" } };
            }
            case "usage":
                return Usage();
            case "watch":
                if (f == null) break;
                if (watch != null) watch.End();
                watch = new Watch(f);
                return new Dictionary<string, object>();
            case "watched": {
                if (watch == null) return new Dictionary<string, object> { { "error", "nothing is watched" } };
                var told = watch.End();
                watch = null;
                return told;
            }
            case "minimize":
                if (f == null) break;
                f.WindowState = FormWindowState.Minimized;
                Application.DoEvents();
                return new Dictionary<string, object>();
            case "restore":
                if (f == null) break;
                f.WindowState = FormWindowState.Normal;
                Front(f);
                return Told(f);
            case "close":
                if (f == null) break;
                open.Remove(f.Handle.ToInt64());
                f.Close();
                return new Dictionary<string, object>();
            case "fullScreen":   // as players and games do it: no borders, all of the screen; again: back
                if (f == null) break;
                if (f.FormBorderStyle != FormBorderStyle.None) {
                    f.Tag = f.Bounds;
                    f.FormBorderStyle = FormBorderStyle.None;
                    f.Bounds = Screen.PrimaryScreen.Bounds;
                } else {
                    f.FormBorderStyle = FormBorderStyle.Sizable;
                    f.Bounds = (Rectangle)f.Tag;
                }
                Front(f);
                return ToldFull(f);
            case "savers":
                return Savers((uint)Int(c, "app"), new IntPtr(Convert.ToInt64(c["own"])));
            case "fill":
                return Why(Fill((uint)Int(c, "app"), (string)c["folder"] + "\\" + (string)c["name"]));
            case "press":
                return Why(Press((uint)Int(c, "app"), (string)c["button"]));
            case "quit":
                Application.Exit();
                return new Dictionary<string, object>();
            default:
                return new Dictionary<string, object> { { "error", "unknown command" } };
        }
        return new Dictionary<string, object> { { "error", "no such window" } };
    }

    // `per-monitor`: it sees the pixels of the screen as they are also after the scale changed while it was logged in.
    [STAThread] public static void Main(string[] args) {
        if (Array.IndexOf(args, "per-monitor") < 0 || !SetProcessDpiAwarenessContext(new IntPtr(-4))) SetProcessDPIAware();
        Application.AddMessageFilter(mouse);
        var host = new Form { ShowInTaskbar = false };   // never shown: commands come to its thread
        var handle = host.Handle;
        var reader = new Thread(() => {
            string line;
            while ((line = Console.In.ReadLine()) != null) {
                var command = json.Deserialize<Dictionary<string, object>>(line);
                host.BeginInvoke(new Action(() => {
                    Dictionary<string, object> answer;
                    try { answer = Handle(command); } catch (Exception e) { answer = new Dictionary<string, object> { { "error", e.Message } }; }
                    answer["n"] = command["n"];
                    Console.Out.WriteLine(json.Serialize(answer));
                    Console.Out.Flush();
                }));
            }
            host.BeginInvoke(new Action(Application.Exit));   // the test is gone, and so are its windows
        });
        reader.IsBackground = true;
        reader.Start();
        Application.Run();
    }
}
