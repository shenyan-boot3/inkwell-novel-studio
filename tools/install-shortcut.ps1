# 在桌面创建「墨隐 Inkwell」快捷方式（Windows）
# 用法：在项目目录执行
#   powershell -ExecutionPolicy Bypass -File tools\install-shortcut.ps1
#
# 说明：WScript.Shell 在非 Unicode 代码页（如 1252）的系统上会把中文路径写成 "?"，
# 所以这里直接用 IShellLinkW + IPersistFile（LPWSTR）来写 .lnk。

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$launch = Join-Path $root 'tools\launch.ps1'
$icon = Join-Path $root 'assets\inkwell.ico'

if (-not (Test-Path $launch)) { throw "找不到启动脚本：$launch" }

$code = @'
using System;
using System.Runtime.InteropServices;
using System.Text;

namespace Inkwell {
  [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
  internal class ShellLinkCoClass { }

  [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
  internal interface IShellLinkW {
    void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszFile, int cch, IntPtr pfd, int fFlags);
    void GetIDList(out IntPtr ppidl);
    void SetIDList(IntPtr pidl);
    void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszName, int cch);
    void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string pszName);
    void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszDir, int cch);
    void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string pszDir);
    void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszArgs, int cch);
    void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string pszArgs);
    void GetHotkey(out short pwHotkey);
    void SetHotkey(short wHotkey);
    void GetShowCmd(out int piShowCmd);
    void SetShowCmd(int iShowCmd);
    void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszIconPath, int cch, out int piIcon);
    void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string pszIconPath, int iIcon);
    void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string pszPathRel, int dwReserved);
    void Resolve(IntPtr hwnd, int fFlags);
    void SetPath([MarshalAs(UnmanagedType.LPWStr)] string pszFile);
  }

  [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("0000010b-0000-0000-C000-000000000046")]
  internal interface IPersistFile {
    void GetClassID(out Guid pClassID);
    [PreserveSig] int IsDirty();
    void Load([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, uint dwMode);
    void Save([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, [MarshalAs(UnmanagedType.Bool)] bool fRemember);
    void SaveCompleted([MarshalAs(UnmanagedType.LPWStr)] string pszFileName);
    void GetCurFile([MarshalAs(UnmanagedType.LPWStr)] out string ppszFileName);
  }

  public static class Link {
    public static void Create(string lnkPath, string target, string args, string workDir, string iconPath, string desc) {
      var link = (IShellLinkW)new ShellLinkCoClass();
      link.SetPath(target);
      link.SetArguments(args);
      link.SetWorkingDirectory(workDir);
      link.SetDescription(desc);
      link.SetShowCmd(1);
      if (!string.IsNullOrEmpty(iconPath)) link.SetIconLocation(iconPath, 0);
      ((IPersistFile)link).Save(lnkPath, true);
    }
  }
}
'@

if (-not ('Inkwell.Link' -as [type])) {
  Add-Type -TypeDefinition $code -Language CSharp | Out-Null
}

$desktop = [Environment]::GetFolderPath('Desktop')
$linkPath = Join-Path $desktop '墨隐 Inkwell.lnk'
$powershell = (Get-Command powershell.exe).Source
$arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$launch`""

[Inkwell.Link]::Create($linkPath, $powershell, $arguments, $root, $icon, '墨隐 Inkwell · AI 小说工坊')

if (Test-Path $linkPath) {
  Write-Host ''
  Write-Host "  已创建桌面快捷方式：$linkPath" -ForegroundColor Green
  Write-Host "  双击即可启动，关闭窗口即停止服务。" -ForegroundColor DarkGray
  Write-Host ''
} else {
  throw '快捷方式创建失败'
}
