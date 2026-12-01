'use strict';
const {execFile} = require('node:child_process');
const path = require('node:path');
// Fixed command, no user data or clipboard text in the command or output.
// No execution-policy override, no elevation, no registry changes.
const command = String.raw`
$ErrorActionPreference = 'Stop'
$clear = $false; $history = $false; $remaining = -1
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.ApplicationModel.DataTransfer.Clipboard,Windows.ApplicationModel.DataTransfer,ContentType=WindowsRuntime]
  [Windows.ApplicationModel.DataTransfer.Clipboard]::Clear(); $clear = $true
  if (-not [Windows.ApplicationModel.DataTransfer.Clipboard]::IsHistoryEnabled()) { $history = $true; $remaining = 0 }
  else {
    $null = [Windows.ApplicationModel.DataTransfer.Clipboard]::ClearHistory()
    $null = [Windows.ApplicationModel.DataTransfer.ClipboardHistoryItemsResult,Windows.ApplicationModel.DataTransfer,ContentType=WindowsRuntime]
    $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name.StartsWith('IAsyncOperation') } | Select-Object -First 1
    $method = $asTask.MakeGenericMethod([Windows.ApplicationModel.DataTransfer.ClipboardHistoryItemsResult])
    function Read-History {
      $op = [Windows.ApplicationModel.DataTransfer.Clipboard]::GetHistoryItemsAsync()
      $task = $method.Invoke($null, @($op)); $task.Wait(); return $task.Result
    }
    $r = Read-History
    if ($r.Status.ToString() -eq 'Success') {
      foreach ($item in $r.Items) { try { $null = [Windows.ApplicationModel.DataTransfer.Clipboard]::DeleteItemFromHistory($item) } catch {} }
      $r = Read-History
      if ($r.Status.ToString() -eq 'Success') { $remaining = @($r.Items | ForEach-Object { $_ }).Count; $history = ($remaining -eq 0) }
    }
  }
} catch {}
@{current=$clear;history=$history;remaining=$remaining} | ConvertTo-Json -Compress
`;
// Avoid a literal backtick in the JS template by matching the generic name below.
function clearWindows() {
    return new Promise(resolve => {
        if (process.platform !== 'win32' || !process.env.SystemRoot) return resolve({current:false,history:false,remaining:-1});
        const exe = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
        execFile(exe, ['-NoLogo','-NoProfile','-NonInteractive','-STA','-Command',command], {windowsHide:true,timeout:12000,maxBuffer:4096}, (err,out) => {
            if (err) return resolve({current:false,history:false,remaining:-1});
            try { const r = JSON.parse(out.trim()); resolve({current:r.current===true,history:r.history===true,remaining:Number.isInteger(r.remaining)?r.remaining:-1}); }
            catch { resolve({current:false,history:false,remaining:-1}); }
        });
    });
}
module.exports = {clearWindows};
