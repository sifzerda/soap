$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$service = [Activator]::CreateInstance([type]::GetTypeFromProgID('Schedule.Service'))
$service.Connect()
$pending = [Collections.Generic.Queue[object]]::new()
$pending.Enqueue($service.GetFolder('\'))
$rows = [Collections.Generic.List[object]]::new()
$count = 0
$folders = 1
$partial = $false
$unsupported = 0
while ($pending.Count -gt 0) {
    $folder = $pending.Dequeue()
    try {
        foreach ($child in $folder.GetFolders(0)) {
            if ($folders -ge 512) { $partial = $true; break }
            $pending.Enqueue($child)
            $folders++
        }
    } catch { $partial = $true }
    try {
        foreach ($task in $folder.GetTasks(1)) {
            if ($count -ge 2048 -or $rows.Count -ge 2048) { $partial = $true; break }
            $count++
            try {
                $name = [string]$task.Path
                if ($name.Length -gt 512) { $partial = $true; continue }
                foreach ($action in $task.Definition.Actions) {
                    if ($rows.Count -ge 2048) { $partial = $true; break }
                    if ($action.Type -ne 0) { $unsupported++; continue }
                    $target = [string]$action.Path
                    if ($target.Length -gt 1024) { $target = ''; $partial = $true }
                    $rows.Add(@{name=$name; enabled=[bool]$task.Enabled; target=$target})
                }
            } catch { $partial = $true }
        }
    } catch { $partial = $true }
    if ($count -ge 2048 -or $rows.Count -ge 2048) { $partial = $true; break }
}
$data = @{tasks=$count; partial=$partial; unsupported=$unsupported; items=$rows.ToArray()}
[Console]::Write((ConvertTo-Json -InputObject $data -Depth 4 -Compress))
