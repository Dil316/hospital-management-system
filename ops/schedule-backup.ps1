# Registers the daily HMS backup in Windows Task Scheduler (called by schedule-backup.bat).
# It runs as the current user, also when nobody is logged in, and runs late if the PC was off at 23:00.
$ErrorActionPreference = 'Stop'
try {
  $server = (Resolve-Path (Join-Path $PSScriptRoot '..\server')).Path
  $node = (Get-Command node.exe).Source
  $user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
  $action = New-ScheduledTaskAction -Execute $node -Argument 'scripts\backup.js' -WorkingDirectory $server
  $trigger = New-ScheduledTaskTrigger -Daily -At '23:00'
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2)
  $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType S4U -RunLevel Limited
  Register-ScheduledTask -TaskName 'HMS Daily Backup' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
  Write-Host 'Scheduled: HMS Daily Backup, every day at 23:00.'
  Write-Host 'Starting it once now to check it...'
  Start-ScheduledTask -TaskName 'HMS Daily Backup'
  do { Start-Sleep -Seconds 2 } while ((Get-ScheduledTask -TaskName 'HMS Daily Backup').State -eq 'Running')
  $code = (Get-ScheduledTaskInfo -TaskName 'HMS Daily Backup').LastTaskResult
  if ($code -eq 0) { Write-Host 'The scheduled backup works.' }
  else { Write-Host "The scheduled backup failed (code $code). See backup.log in the backup folder." }
} catch {
  Write-Host "Could not schedule the backup: $($_.Exception.Message)"
  exit 1
}
