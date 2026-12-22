; Only called after a successful Shield or combined install.
Function InstallOptionalClam
    IfSilent done
    IfFileExists "C:\Program Files\ClamAV\clamd.exe" daemon
    IfFileExists "C:\Program Files\ClamAV\freshclam.exe" partial
    IfFileExists "$LOCALAPPDATA\Microsoft\WindowsApps\winget.exe" install unavailable
install:
    DetailPrint "Starting the interactive ClamAV installation via WinGet..."
    ClearErrors
    ExecWait '"$LOCALAPPDATA\Microsoft\WindowsApps\winget.exe" install --id Cisco.ClamAV --exact --source winget --interactive --no-upgrade' $1
    IfErrors unavailable
    StrCmp $1 0 check unavailable
check:
    IfFileExists "C:\Program Files\ClamAV\clamd.exe" daemon unavailable
daemon:
    IfFileExists "C:\Program Files\ClamAV\freshclam.exe" present partial
present:
    MessageBox MB_OK|MB_ICONINFORMATION "ClamAV files found. Open Shield > Settings > Detection to check configuration, download definitions and enable scanning."
    Goto done
partial:
    MessageBox MB_OK|MB_ICONEXCLAMATION "Soap is installed. Only part of ClamAV was found. Repair the Windows installation, then choose Recheck in Shield > Settings > Detection."
    Goto done
unavailable:
    MessageBox MB_OK|MB_ICONEXCLAMATION "Soap is installed. ClamAV installation could not be confirmed. Use Shield > Settings > Detection for manual installation and setup."
done:
FunctionEnd
