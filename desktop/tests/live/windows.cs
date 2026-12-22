// Ordinary windows for the live test on Windows (tests/live/windows.mjs compiles and starts it): it
// reads one JSON command a line and answers each with one JSON line. Coordinates are physical
// pixels, as in the app; a window's frame is the visible one, without its invisible resize
// borders. Its windows are plain ones filled with one color, so a screenshot can tell them.
// (C# 5: what the compiler that comes with Windows knows.)
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// (The Alt key that lets it come to the front would open its menu, and Windows would wait in there
// for the next key before anything else here went on.)
class PlainWindow : Form {
    const int WM_SYSCOMMAND = 0x0112, SC_KEYMENU = 0xF100;
    protected override void WndProc(ref Message m) {
        if (m.Msg == WM_SYSCOMMAND && (m.WParam.ToInt64() & 0xFFF0) == SC_KEYMENU) return;
        base.WndProc(ref m);
    }
}

public static class LiveWindows {
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int what, out RECT r, int size);

    static readonly Dictionary<long, Form> open = new Dictionary<long, Form>();
    static readonly JavaScriptSerializer json = new JavaScriptSerializer();

    static RECT Visible(Form f) {
        RECT r;
        if (DwmGetWindowAttribute(f.Handle, 9, out r, Marshal.SizeOf(typeof(RECT))) != 0) GetWindowRect(f.Handle, out r);   // DWMWA_EXTENDED_FRAME_BOUNDS
        return r;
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

    static Dictionary<string, object> Handle(Dictionary<string, object> c) {
        Form f = null;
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
            case "place":
                if (f == null) break;
                Place(f, c);
                return Told(f);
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
            case "quit":
                Application.Exit();
                return new Dictionary<string, object>();
            default:
                return new Dictionary<string, object> { { "error", "unknown command" } };
        }
        return new Dictionary<string, object> { { "error", "no such window" } };
    }

    [STAThread] public static void Main() {
        SetProcessDPIAware();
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
