$ErrorActionPreference = 'Stop'
try {
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $name = "Soap $env:SOAP_PRODUCT scans - $sid"
    $marker = "Soap scheduled scans v1 - $sid"
    $service = New-Object -ComObject Schedule.Service
    $service.Connect()
    $folder = $service.GetFolder('\')
    $old = $null
    try { $old = $folder.GetTask($name) }
    catch {
        if ($_.Exception.GetBaseException().HResult -ne -2147024894) { throw }
    }
    if ($old) {
        $def = $old.Definition
        if ($def.RegistrationInfo.Description -ne $marker -or $def.Actions.Count -ne 1 -or
            $def.Actions.Item(1).Path -ne $env:SOAP_EXE -or $def.Actions.Item(1).Arguments -or
            $def.Principal.RunLevel -ne 0 -or $def.Principal.LogonType -ne 3) {
            throw 'Task differs from this installation. Review it manually in Task Scheduler.'
        }
    }
    if ($env:SOAP_OPERATION -eq 'status') {
        if (!$old) { Write-Output 'No managed task registered.' }
        else { Write-Output "$name | Enabled: $($old.Enabled) | Triggers: $($def.Triggers.Count) | Next: $($old.NextRunTime)" }
    } elseif ($env:SOAP_OPERATION -eq 'remove') {
        if ($old) { $folder.DeleteTask($name,0) }
        Write-Output 'No managed task remains. In-app schedules are unchanged.'
    } elseif ($env:SOAP_OPERATION -eq 'apply') {
        $task = $service.NewTask(0)
        $task.RegistrationInfo.Description = $marker
        $task.Principal.UserId = $sid
        $task.Principal.LogonType = 3
        $task.Principal.RunLevel = 0
        $task.Settings.MultipleInstances = 2
        $task.Settings.StartWhenAvailable = $true
        $task.Settings.DisallowStartIfOnBatteries = $false
        $task.Settings.StopIfGoingOnBatteries = $false
        $task.Settings.ExecutionTimeLimit = 'PT0S'
        $task.Settings.WakeToRun = $false
        $action = $task.Actions.Create(0)
        $action.Path = $env:SOAP_EXE
        foreach ($row in (ConvertFrom-Json -InputObject $env:SOAP_TIMES)) {
            if ($row.day -eq -1) {
                $trigger = $task.Triggers.Create(2)
                $trigger.DaysInterval = 1
            } elseif ($row.day -eq -2) {
                $trigger = $task.Triggers.Create(4)
                $trigger.MonthsOfYear = 4095
                if ($row.date -eq 0) { $trigger.RunOnLastDayOfMonth = $true }
                else { $trigger.DaysOfMonth = 1 -shl ($row.date - 1) }
            } else {
                $trigger = $task.Triggers.Create(3)
                $trigger.WeeksInterval = 1
                $trigger.DaysOfWeek = 1 -shl $row.day
            }
            $trigger.StartBoundary = [DateTime]::Today.AddHours($row.hour).AddMinutes($row.minute).ToString('s',[Globalization.CultureInfo]::InvariantCulture)
        }
        $flags = if ($old) { 4 } else { 2 }
        $saved = $folder.RegisterTaskDefinition($name,$task,$flags,$sid,$null,3)
        Write-Output "Saved $name | Triggers: $($saved.Definition.Triggers.Count) | Next: $($saved.NextRunTime)"
    } else { throw 'Unknown request.' }
} catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }
