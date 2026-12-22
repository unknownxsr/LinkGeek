/* Linkgeek — Optimisation PC: the only file that talks to Windows for the check-up (src/pcopt.js decides, this reads and writes).
 *
 * Rules (do not loosen them):
 *  - documented Windows interfaces only: EnumDisplaySettings / ChangeDisplaySettingsEx (screen frequency),
 *    SystemParametersInfo SPI_GETMOUSE / SPI_SETMOUSE (« Améliorer la précision du pointeur »), powercfg (power plan),
 *    WMI classes (Win32_VideoController, Win32_Processor, Win32_PhysicalMemory, Win32_LogicalDisk, Win32_Battery,
 *    Win32_StartupCommand, Win32_PerfFormattedData_*), the Storage module (Get-PhysicalDisk / Get-Partition: SSD or HDD),
 *    the Windows Update Agent API (IUpdateInstaller.IsBusy, ISystemInformation.RebootRequired), NVIDIA's own nvidia-smi
 *    (graphics card temperature) and ms-settings: links. No forum « tweak », no game file is touched, the BIOS never.
 *  - settings with no documented way to be changed by a program (Game Mode, background recording, hardware-accelerated
 *    GPU scheduling, a game's graphics card, « optimisations pour les jeux en mode fenêtré ») are only READ, and the page
 *    opens the Windows setting for the player. « Ne pas déranger pendant le jeu » cannot be read at all: the page says so.
 *  - nothing here needs administrator rights, and nothing is written unless the player clicked (pcopt.js calls the setters).
 */
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');

const CS = `
using System; using System.Text; using System.Runtime.InteropServices;
public static class LgPc {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
    public short dmSpecVersion; public short dmDriverVersion; public short dmSize; public short dmDriverExtra; public int dmFields;
    public int dmPositionX; public int dmPositionY; public int dmDisplayOrientation; public int dmDisplayFixedOutput;
    public short dmColor; public short dmDuplex; public short dmYResolution; public short dmTTOption; public short dmCollate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
    public short dmLogPixels; public int dmBitsPerPel; public int dmPelsWidth; public int dmPelsHeight; public int dmDisplayFlags; public int dmDisplayFrequency;
    public int dmICMMethod; public int dmICMIntent; public int dmMediaType; public int dmDitherType; public int dmReserved1; public int dmReserved2; public int dmPanningWidth; public int dmPanningHeight;
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct DISPLAY_DEVICE {
    public int cb; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
    public int StateFlags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplayDevices(string dev, uint n, ref DISPLAY_DEVICE dd, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string dev, int mode, ref DEVMODE dm);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string dev, ref DEVMODE dm, IntPtr hwnd, uint flags, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint action, uint uiParam, int[] pv, uint winIni);
  static DEVMODE Dm() { DEVMODE d = new DEVMODE(); d.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE)); return d; }
  // one line per screen in use: name|label|width|height|bits|hz|maxHz (max = best non-interlaced mode at the same size)
  public static string Displays() {
    StringBuilder sb = new StringBuilder();
    for (uint i = 0; i < 16; i++) {
      DISPLAY_DEVICE dd = new DISPLAY_DEVICE(); dd.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE));
      if (!EnumDisplayDevices(null, i, ref dd, 0)) break;
      if ((dd.StateFlags & 1) == 0) continue;
      DEVMODE cur = Dm(); if (!EnumDisplaySettings(dd.DeviceName, -1, ref cur)) continue;
      int max = cur.dmDisplayFrequency;
      for (int m = 0; m < 2000; m++) {
        DEVMODE d = Dm(); if (!EnumDisplaySettings(dd.DeviceName, m, ref d)) break;
        if (d.dmPelsWidth == cur.dmPelsWidth && d.dmPelsHeight == cur.dmPelsHeight && d.dmBitsPerPel == cur.dmBitsPerPel && (d.dmDisplayFlags & 2) == 0 && d.dmDisplayFrequency > max) max = d.dmDisplayFrequency;
      }
      DISPLAY_DEVICE mon = new DISPLAY_DEVICE(); mon.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE));
      string label = EnumDisplayDevices(dd.DeviceName, 0, ref mon, 0) ? mon.DeviceString : "";
      sb.Append(dd.DeviceName).Append('|').Append(label.Replace('|', ' ')).Append('|').Append(cur.dmPelsWidth).Append('|').Append(cur.dmPelsHeight).Append('|')
        .Append(cur.dmBitsPerPel).Append('|').Append(cur.dmDisplayFrequency).Append('|').Append(max).Append('\\n');
    }
    return sb.ToString();
  }
  // 0 = done. Only the frequency changes; the mode is checked by Windows first (CDS_TEST) and refused if the screen does not list it.
  public static int SetHz(string dev, int hz, bool testOnly) {
    DEVMODE cur = Dm(); if (!EnumDisplaySettings(dev, -1, ref cur)) return -100;
    bool listed = false;
    for (int m = 0; m < 2000; m++) {
      DEVMODE d = Dm(); if (!EnumDisplaySettings(dev, m, ref d)) break;
      if (d.dmPelsWidth == cur.dmPelsWidth && d.dmPelsHeight == cur.dmPelsHeight && d.dmBitsPerPel == cur.dmBitsPerPel && (d.dmDisplayFlags & 2) == 0 && d.dmDisplayFrequency == hz) { listed = true; break; }
    }
    if (!listed) return -101;
    cur.dmDisplayFrequency = hz; cur.dmFields = 0x400000 | 0x80000 | 0x100000 | 0x40000;
    int t = ChangeDisplaySettingsEx(dev, ref cur, IntPtr.Zero, 2, IntPtr.Zero); if (t != 0 || testOnly) return t;
    return ChangeDisplaySettingsEx(dev, ref cur, IntPtr.Zero, 1, IntPtr.Zero);
  }
  public static string Mouse() { int[] v = new int[3]; return SystemParametersInfo(3, 0, v, 0) ? v[0] + "," + v[1] + "," + v[2] : ""; }
  public static bool SetMouse(int a, int b, int c) { return SystemParametersInfo(4, 0, new int[] { a, b, c }, 3); }
}`;

const PRE = `$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $api=$true; try { Add-Type -TypeDefinition @'\n${CS}\n'@ } catch { $api=$false }\n`;

function ps(script, { timeout = 25000, api = false } = {}) {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') return reject(new Error('Windows only'));
    const full = (api ? PRE : `$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8;\n`) + script;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(full, 'utf16le').toString('base64')],
      { timeout, windowsHide: true, maxBuffer: 1 << 22, encoding: 'utf8' }, (err, out) => (err ? reject(err) : resolve(String(out || '').trim())));
  });
}
const json = (s) => { try { return JSON.parse(s); } catch { return null; } };

const COLLECT = `
function Reg($p,$n){ try { (Get-ItemProperty -Path $p -Name $n -ErrorAction Stop).$n } catch { $null } }
$o=[ordered]@{}
$o.api=$api
$o.displays= if($api){ try { [LgPc]::Displays() } catch { $null } } else { $null }
$o.mouse= if($api){ try { [LgPc]::Mouse() } catch { $null } } else { $null }
$o.gameMode=Reg 'HKCU:\\Software\\Microsoft\\GameBar' 'AutoGameModeEnabled'
$o.recording=Reg 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR' 'HistoricalCaptureEnabled'
$o.hags=Reg 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' 'HwSchMode'
$o.powerActive= try { (& powercfg.exe /getactivescheme | Out-String) } catch { $null }
$o.powerList= try { (& powercfg.exe /list | Out-String) } catch { $null }
$o.battery= try { @(Get-CimInstance Win32_Battery).Count } catch { 0 }
$o.gpus= try { @(Get-CimInstance Win32_VideoController | ForEach-Object { [ordered]@{ name=$_.Name; vendor=$_.AdapterCompatibility; version=$_.DriverVersion; date= if($_.DriverDate){ $_.DriverDate.ToString('yyyy-MM-dd') } else { $null } } }) } catch { @() }
$o.disks= try { @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { [ordered]@{ drive=$_.DeviceID; size=[double]$_.Size; free=[double]$_.FreeSpace } }) } catch { @() }
$o.cpu= try { $c=@(Get-CimInstance Win32_Processor)[0]; [ordered]@{ name=[string]$c.Name; maker=[string]$c.Manufacturer; cores=[int]$c.NumberOfCores; threads=[int]$c.NumberOfLogicalProcessors; mhz=[int]$c.MaxClockSpeed } } catch { $null }
$o.ram= try { @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object { [ordered]@{ size=[double]$_.Capacity; speed=[int]$_.Speed; conf=[int]$_.ConfiguredClockSpeed; type=[int]$_.SMBIOSMemoryType } }) } catch { @() }
$o.physical= try { @(Get-PhysicalDisk | ForEach-Object { [ordered]@{ id=[string]$_.DeviceId; media=[string]$_.MediaType } }) } catch { @() }
$o.parts= try { @(Get-Partition | Where-Object { $_.DriveLetter -and [int]$_.DriveLetter -ne 0 } | ForEach-Object { [ordered]@{ drive=[string]$_.DriveLetter; disk=[string]$_.DiskNumber } }) } catch { @() }
$o.gpuPref= try { $k=Get-Item 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences'; @($k.GetValueNames() | Where-Object { $_ -match '^[A-Za-z]:\\\\' } | ForEach-Object { [ordered]@{ path=$_; v=[string]$k.GetValue($_) } }) } catch { @() }
$o.dxGlobal=Reg 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences' 'DirectXUserGlobalSettings'
$o.build= try { [int](Get-CimInstance Win32_OperatingSystem).BuildNumber } catch { $null }
$o.wuBusy= try { [bool](New-Object -ComObject Microsoft.Update.Installer).IsBusy } catch { $null }
$o.wuReboot= try { [bool](New-Object -ComObject Microsoft.Update.SystemInfo).RebootRequired } catch { $null }
$o.startup= try { @(Get-CimInstance Win32_StartupCommand | ForEach-Object { [ordered]@{ name=[string]$_.Caption; cmd=[string]$_.Command } }) } catch { @() }
$o.procs= try { @(Get-Process | Where-Object { $_.Path } | Group-Object Path | ForEach-Object { [ordered]@{ path=$_.Name; mem=[double](($_.Group | Measure-Object WorkingSet64 -Sum).Sum) } }) } catch { @() }
$o | ConvertTo-Json -Depth 4 -Compress`;

/** Everything the check-up needs, in one PowerShell call. Raw values: pcopt.snapshot() tidies them. */
async function collect() { return json(await ps(COLLECT, { api: true })) || {}; }

const DEV_RE = /^\\\\\.\\DISPLAY\d{1,2}$/;
/** Sets one screen's frequency. Resolves true, or throws with Windows' return code. `testOnly` asks Windows without changing anything. */
async function setHz(name, hz, testOnly = false) {
  if (!DEV_RE.test(String(name)) || !Number.isInteger(hz) || hz < 24 || hz > 1000) throw new Error('Écran inconnu');
  const out = await ps(`if(-not $api){ 'noapi' } else { [LgPc]::SetHz('${name}', ${hz}, $${testOnly ? 'true' : 'false'}) }`, { api: true });
  if (out !== '0') throw new Error('Windows a refusé ce réglage');
  return true;
}
/** Sets the three mouse values of SPI_SETMOUSE (thresholds 1 and 2, acceleration). */
async function setMouse(v) {
  if (!Array.isArray(v) || v.length !== 3 || v.some((n) => !Number.isInteger(n) || n < 0 || n > 20)) throw new Error('Réglage de souris invalide');
  const out = await ps(`if(-not $api){ 'noapi' } else { [LgPc]::SetMouse(${v[0]}, ${v[1]}, ${v[2]}) }`, { api: true });
  if (out !== 'True') throw new Error('Windows a refusé ce réglage');
  return true;
}
const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Makes a power plan the active one (powercfg /setactive, no administrator rights needed). */
function setPower(guid) {
  return new Promise((resolve, reject) => {
    if (!GUID_RE.test(String(guid))) return reject(new Error('Mode d\'alimentation inconnu'));
    execFile('powercfg.exe', ['/setactive', guid], { timeout: 10000, windowsHide: true }, (err) => (err ? reject(new Error('Windows a refusé ce réglage')) : resolve(true)));
  });
}

/* ---- Mode compétition: the apps the player chose, and only those ---- */
const APPS = `
$me=$PID
@(Get-Process | Where-Object { $_.MainWindowTitle -and $_.Path -and $_.Id -ne $me } | ForEach-Object {
  $d= try { $_.MainModule.FileVersionInfo.FileDescription } catch { $null }
  [ordered]@{ path=$_.Path; name=$_.ProcessName; label= if($d){ $d } else { $_.ProcessName } }
}) | ConvertTo-Json -Depth 3 -Compress`;
/** Apps with a window, open right now: [{ path, name, label }] (pcopt filters what may not be chosen). */
async function openApps() { const r = json(await ps(APPS)); return Array.isArray(r) ? r : (r && r.path ? [r] : []); }

const b64 = (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64');
/**
 * Closes the given programs (exact .exe paths): asks each window to close, waits, then ends what is still open.
 * Resolves the paths that were running and are now closed.
 */
async function closeApps(paths) {
  const list = (paths || []).filter((p) => typeof p === 'string' && /^[a-z]:\\[^<>"|?*\n]+\.exe$/i.test(p));
  if (!list.length) return [];
  const r = json(await ps(`
$want=@(([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64(list)}')) | ConvertFrom-Json))
$hit=@(Get-Process | Where-Object { $_.Path -and ($want -contains $_.Path) })
$found=@($hit | ForEach-Object { $_.Path } | Sort-Object -Unique)
foreach($p in $hit){ try { [void]$p.CloseMainWindow() } catch {} }
if($hit.Count){ Start-Sleep -Seconds 4 }
foreach($p in @(Get-Process | Where-Object { $_.Path -and ($want -contains $_.Path) })){ try { Stop-Process -Id $p.Id -Force -ErrorAction Stop } catch {} }
Start-Sleep -Milliseconds 400
$left=@(Get-Process | Where-Object { $_.Path -and ($want -contains $_.Path) } | ForEach-Object { $_.Path })
ConvertTo-Json -Compress @($found | Where-Object { $left -notcontains $_ })`, { timeout: 30000 }));
  return Array.isArray(r) ? r : (typeof r === 'string' ? [r] : []);
}
/** Starts a program again (after the game). */
function openApp(file) {
  try {
    const { spawn } = require('child_process'); const path = require('path');
    spawn(file, [], { cwd: path.dirname(file), detached: true, stdio: 'ignore' }).unref();
    return true;
  } catch { return false; }
}

/* ---- Graphics card temperature: NVIDIA's own tool, when the driver installed it. Never a guess. ---- */
const SMI = [path32('System32\\nvidia-smi.exe'), 'C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe'];
function path32(rel) { return `${process.env.SystemRoot || 'C:\\Windows'}\\${rel}`; }
/** { name, temp, util } for the first NVIDIA card, or null (no NVIDIA card, tool missing, or no answer). */
function gpuTemp() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(null);
    const exe = SMI.find((p) => { try { return fs.existsSync(p); } catch { return false; } });
    if (!exe) return resolve(null);
    execFile(exe, ['--query-gpu=name,temperature.gpu,utilization.gpu', '--format=csv,noheader,nounits'], { timeout: 4000, windowsHide: true }, (err, out) => {
      if (err) return resolve(null);
      const p = String(out || '').split(/\r?\n/)[0].split(',').map((s) => s.trim());
      const temp = Number(p[1]); const util = Number(p[2]);
      resolve(p.length >= 3 && Number.isFinite(temp) && temp > 0 && temp < 130 ? { name: p[0].slice(0, 80), temp, util: Number.isFinite(util) ? util : null } : null);
    });
  });
}

/* ---- « En direct »: read only while the category is on screen (the page asks every 2 s) ---- */
let lastCpu = null;
const cpuTimes = () => os.cpus().reduce((a, c) => { const t = c.times; a.idle += t.idle; a.all += t.user + t.nice + t.sys + t.irq + t.idle; return a; }, { idle: 0, all: 0 });
/** { cpu: 0–100 | null (first call), mem: { used, total } in bytes, gpu: gpuTemp() }. Node's own counters, no PowerShell. */
async function live() {
  const now = cpuTimes(); let cpu = null;
  if (lastCpu && now.all > lastCpu.all) cpu = Math.round(100 * (1 - (now.idle - lastCpu.idle) / (now.all - lastCpu.all)));
  lastCpu = now;
  const total = os.totalmem();
  return { cpu, mem: { used: total - os.freemem(), total }, gpu: await gpuTemp() };
}
const HOGS = `
$n=[Environment]::ProcessorCount
$a=@{}; Get-Process | Where-Object { $_.Path } | ForEach-Object { try { $a[$_.Id]=$_.TotalProcessorTime.TotalMilliseconds } catch {} }
Start-Sleep -Milliseconds 1000
$rows=@(Get-Process | Where-Object { $_.Path } | ForEach-Object { $c=0; try { if($a.ContainsKey($_.Id)){ $c=($_.TotalProcessorTime.TotalMilliseconds - $a[$_.Id]) / 10 / $n } } catch {}; [pscustomobject]@{ path=$_.Path; cpu=[math]::Max(0,$c); mem=[double]$_.WorkingSet64 } })
$top=@($rows | Group-Object path | ForEach-Object { [pscustomobject]@{ path=$_.Name; cpu=[math]::Round((($_.Group | Measure-Object cpu -Sum).Sum),1); mem=[double](($_.Group | Measure-Object mem -Sum).Sum) } } | Sort-Object { $_.cpu * 40000000 + $_.mem } -Descending | Select-Object -First 30)
@($top | ForEach-Object { $d= try { [Diagnostics.FileVersionInfo]::GetVersionInfo($_.path).FileDescription } catch { $null }; [ordered]@{ path=$_.path; label=$d; cpu=$_.cpu; mem=$_.mem } }) | ConvertTo-Json -Depth 3 -Compress`;
/** The programs using the most processor and memory right now: [{ path, label, cpu (% of the whole processor), mem (bytes) }]. */
async function hogs() { const r = json(await ps(HOGS, { timeout: 15000 })); return Array.isArray(r) ? r : (r && r.path ? [r] : []); }

// What fills each disk, READ ONLY (Stockage):
// - the Windows folder: robocopy's documented list-only mode (/L copies nothing and creates nothing), its byte total;
// - Windows' own files at the root of each fixed disk (pagefile, hibernation, swap);
// - installed programs: the size each installer declared in the documented « Uninstall » keys (EstimatedSize, in KB).
const USAGE = `
$o=[ordered]@{}
$win=$env:SystemRoot; $o.winDrive=$win.Substring(0,2)
$r=@(& robocopy $win (Join-Path $env:TEMP ('lg-none-' + $PID)) /L /S /XJ /NFL /NDL /NJH /NP /BYTES /R:0 /W:0 /MT:8 2>$null)
$rows=@($r | Where-Object { $_ -match '^\\s*[^:]+:\\s+\\d+(\\s+\\d+){5}\\s*$' })
$o.windows= if($rows.Count -ge 3){ [double]((($rows[2] -split ':',2)[1]).Trim() -split '\\s+')[0] } else { $null }
$o.sysFiles=@(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { $d=$_.DeviceID; Get-ChildItem ($d + '\\') -Force -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -in 'pagefile.sys','hiberfil.sys','swapfile.sys' } | ForEach-Object { [ordered]@{ drive=$d; bytes=[double]$_.Length } } })
$keys='HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
$o.apps=@(Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object { $_.EstimatedSize -gt 0 } | ForEach-Object {
  $l=$_.InstallLocation; if(-not $l -and $_.DisplayIcon){ $l=($_.DisplayIcon -replace '^"|"?(,\\s*-?\\d+)?$','') }
  if(-not $l -and $_.UninstallString -match '^"?([a-zA-Z]:\\\\[^"]+?\\.exe)'){ $l=$matches[1] }
  [ordered]@{ loc=[string]$l; kb=[double]$_.EstimatedSize } })
$o | ConvertTo-Json -Depth 4 -Compress`;
/** { winDrive: 'C:', windows: bytes of the Windows folder | null, sysFiles: [{ drive, bytes }], apps: [{ loc, kb }] }. About 5 s. */
async function diskUse() { return json(await ps(USAGE, { timeout: 90000 })) || {}; }

module.exports = { collect, setHz, setMouse, setPower, openApps, closeApps, openApp, gpuTemp, live, hogs, diskUse };
