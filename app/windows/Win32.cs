// What .NET has no words for. The icon and its menu come straight from Windows: that is the menu that people and screen readers know,
// and the one of Windows Forms neither opens on a left click nor looks like it.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

static class Win32 {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct NotifyIcon {
        public int Size; public IntPtr Window; public int Id, Flags, Message; public IntPtr Icon;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Tip;
        public int State, StateMask;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Info;
        public int Version;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string InfoTitle;
        public int InfoFlags; public Guid Guid; public IntPtr BalloonIcon;
    }

    [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }

    public const int WM_NULL = 0, WM_CLOSE = 0x10, WM_CONTEXTMENU = 0x7b, WM_DPICHANGED = 0x2e0, WM_APP = 0x8000, NIN_SELECT = 0x400, NIN_KEYSELECT = 0x401;
    public const int NIM_ADD = 0, NIM_MODIFY = 1, NIM_DELETE = 2, NIM_SETFOCUS = 3, NIM_SETVERSION = 4;
    const uint MF_GRAYED = 1, MF_CHECKED = 8, MF_POPUP = 16, MF_SEPARATOR = 0x800, TPM_RIGHTBUTTON = 2, TPM_BOTTOMALIGN = 0x20, TPM_RETURNCMD = 0x100;

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern bool Shell_NotifyIconW(int what, ref NotifyIcon icon);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int RegisterWindowMessageW(string name);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowW(string kind, string title);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int process);
    [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr window, int message, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern IntPtr CreatePopupMenu();
    [DllImport("user32.dll")] static extern bool DestroyMenu(IntPtr menu);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool AppendMenuW(IntPtr menu, uint flags, IntPtr id, string text);
    [DllImport("user32.dll")] static extern int TrackPopupMenuEx(IntPtr menu, uint flags, int x, int y, IntPtr window, IntPtr more);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int what);
    [DllImport("user32.dll")] static extern int GetSystemMetricsForDpi(int what, int dpi);
    [DllImport("user32.dll")] static extern int GetDpiForWindow(IntPtr window);

    /// <summary>The dots per inch where a window is, or 96. Windows before version 1607 cannot say.</summary>
    public static int DpiOf(IntPtr window) {
        try { int dpi = GetDpiForWindow(window); return dpi > 0 ? dpi : 96; } catch (EntryPointNotFoundException) { return 96; }
    }

    /// <summary>How large the taskbar shows icons now.</summary>
    public static int TraySize() {
        const int SM_CXSMICON = 49;
        try { int size = GetSystemMetricsForDpi(SM_CXSMICON, DpiOf(FindWindowW("Shell_TrayWnd", null))); if (size > 0) return size; } catch (EntryPointNotFoundException) { }
        return GetSystemMetrics(SM_CXSMICON);
    }

    /// <summary>Shows a menu at a place on the screen, and waits until the user has picked something or not. Answers what.</summary>
    public static Entry Pick(List<Entry> entries, IntPtr window, int x, int y) {
        var all = new List<Entry>();
        var menu = Build(entries, all);
        try {
            // Otherwise it stays when the user clicks somewhere else. The empty message at the end is for the same reason.
            SetForegroundWindow(window);
            int picked = TrackPopupMenuEx(menu, TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_BOTTOMALIGN, x, y, window, IntPtr.Zero);
            PostMessageW(window, WM_NULL, IntPtr.Zero, IntPtr.Zero);
            return picked > 0 && picked <= all.Count ? all[picked - 1] : null;
        } finally { DestroyMenu(menu); }
    }

    static IntPtr Build(List<Entry> entries, List<Entry> all) {
        var menu = CreatePopupMenu();
        foreach (var e in entries) {
            // The number of an entry is its place in the list, from 1: 0 stands for nothing.
            if (e.Inside != null) AppendMenuW(menu, MF_POPUP, Build(e.Inside, all), e.Text);
            else if (e == Entry.Line) AppendMenuW(menu, MF_SEPARATOR, IntPtr.Zero, null);
            else { all.Add(e); AppendMenuW(menu, (e.Do == null ? MF_GRAYED : 0) | (e.Ticked ? MF_CHECKED : 0), (IntPtr)all.Count, e.Text); }
        }
        return menu;
    }
}
