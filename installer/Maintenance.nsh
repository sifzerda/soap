; Read only the three known Tauri registrations. Never run registry command strings.
!define SOAP_ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall"
Var CurrentEdition
Var RequestedEdition
Var RegistrationProblem
Var InstalledVersion
Var SetupMutex
Var ReviewedEdition
Var ReviewedVersion

!macro DetectSoap PRODUCT BINARY
    ReadRegStr $1 HKCU "${SOAP_ARP}\${PRODUCT}" "DisplayName"
    ReadRegStr $2 HKCU "${SOAP_ARP}\${PRODUCT}" "MainBinaryName"
    ReadRegStr $3 HKCU "${SOAP_ARP}\${PRODUCT}" "UninstallString"
    ${If} $1 != ""
    ${OrIf} $2 != ""
    ${OrIf} $3 != ""
        ${If} $1 != "${PRODUCT}"
        ${OrIf} $2 != "${BINARY}"
        ${OrIf} $3 == ""
            StrCpy $RegistrationProblem "An incomplete or unrecognised registration uses the name ${PRODUCT}. Check Installed Apps before continuing."
        ${ElseIf} $CurrentEdition != ""
            StrCpy $RegistrationProblem "Several Soap editions are registered. Keep only the intended edition before continuing."
        ${Else}
            StrCpy $CurrentEdition "${PRODUCT}"
            ReadRegStr $InstalledVersion HKCU "${SOAP_ARP}\${PRODUCT}" "DisplayVersion"
        ${EndIf}
    ${EndIf}
    ReadRegStr $1 HKLM "${SOAP_ARP}\${PRODUCT}" "DisplayName"
    ${If} $1 != ""
        StrCpy $RegistrationProblem "A machine-wide registration exists for ${PRODUCT}. Ask its administrator to review it before a current-user installation."
    ${EndIf}
!macroend

Function DetectEditions
    StrCpy $CurrentEdition ""
    StrCpy $InstalledVersion ""
    StrCpy $RegistrationProblem ""
    SetRegView 64
    !insertmacro DetectSoap "Soap Shield" "soap.exe"
    !insertmacro DetectSoap "Soap Spritz" "spritz.exe"
    !insertmacro DetectSoap "Soap" "soap.exe"
    SetRegView 32
    ReadRegStr $1 HKLM "${SOAP_ARP}\Soap" "DisplayName"
    ReadRegStr $2 HKLM "${SOAP_ARP}\Soap Shield" "DisplayName"
    ReadRegStr $3 HKLM "${SOAP_ARP}\Soap Spritz" "DisplayName"
    ${If} $1 != ""
    ${OrIf} $2 != ""
    ${OrIf} $3 != ""
        StrCpy $RegistrationProblem "A machine-wide Soap registration exists. Review it in Windows Installed Apps."
    ${EndIf}
    ClearErrors
FunctionEnd

Function .onInit
    System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\Sifzerda.Soap.Suite.Setup") p .r0 ?e'
    Pop $1
    StrCpy $SetupMutex $0
    ${If} $SetupMutex == 0
    ${OrIf} $1 == 183
        MessageBox MB_ICONSTOP|MB_OK "Cannot start another Soap Setup. Close any running setup and retry." /SD IDOK
        SetErrorLevel 1
        Abort
    ${EndIf}
    Call DetectEditions
    ${If} $CurrentEdition == "Soap Spritz"
        !insertmacro UnselectSection ${SEC_SHIELD}
        !insertmacro SelectSection ${SEC_SPRITZ}
    ${ElseIf} $CurrentEdition == "Soap"
        !insertmacro SelectSection ${SEC_SHIELD}
        !insertmacro SelectSection ${SEC_SPRITZ}
    ${EndIf}
FunctionEnd

Function ResolveEdition
    StrCpy $RequestedEdition ""
    ${If} ${SectionIsSelected} ${SEC_SHIELD}
        StrCpy $RequestedEdition "Soap Shield"
        ${If} ${SectionIsSelected} ${SEC_SPRITZ}
            StrCpy $RequestedEdition "Soap"
        ${EndIf}
    ${ElseIf} ${SectionIsSelected} ${SEC_SPRITZ}
        StrCpy $RequestedEdition "Soap Spritz"
    ${EndIf}
FunctionEnd

Function ReviewEdition
    Call ResolveEdition
    Call DetectEditions
    StrCpy $ReviewedEdition $CurrentEdition
    StrCpy $ReviewedVersion $InstalledVersion
    ${If} $RegistrationProblem != ""
        MessageBox MB_YESNO|MB_DEFBUTTON2|MB_ICONEXCLAMATION "$RegistrationProblem$\r$\n$\r$\nBack up your data. Leave application data removal unchecked if uninstalling Soap. Open Windows Installed Apps?" IDNO stay
        Goto settings
    ${EndIf}
    ${If} $CurrentEdition == ""
        Return
    ${EndIf}
    ${If} $CurrentEdition == $RequestedEdition
        MessageBox MB_YESNO|MB_DEFBUTTON2|MB_ICONQUESTION "Repair or update $CurrentEdition $InstalledVersion?$\r$\n$\r$\nClose Soap first. Setup will reinstall the selected edition. Back up settings and review quarantine before continuing." IDNO stay
        Return
    ${EndIf}
    MessageBox MB_YESNO|MB_DEFBUTTON2|MB_ICONQUESTION "Change $CurrentEdition to $RequestedEdition?$\r$\n$\r$\nBack up your settings and review quarantine first. Quit Soap, uninstall $CurrentEdition in Windows, and leave application data removal unchecked. Return here and click Install again. Standalone Spritz settings stay separate. Open Installed Apps?" IDNO stay
settings:
    ClearErrors
    ExecShell "open" "ms-settings:appsfeatures"
    IfErrors 0 stay
    MessageBox MB_OK "Open Windows Settings > Apps > Installed apps manually."
stay:
    Abort
FunctionEnd

Function CheckEdition
    Call ResolveEdition
    Call DetectEditions
    ${If} $CurrentEdition != $ReviewedEdition
    ${OrIf} $InstalledVersion != $ReviewedVersion
    ${OrIf} $RequestedEdition == ""
    ${OrIf} $RegistrationProblem != ""
        Goto blocked
    ${EndIf}
    ${If} $CurrentEdition != ""
        ${If} $CurrentEdition != $RequestedEdition
            Goto blocked
        ${EndIf}
        IfSilent blocked
    ${EndIf}
    Return
blocked:
    SetErrorLevel 1
    MessageBox MB_ICONSTOP|MB_OK "Installation state changed or an existing edition requires review. Run Soap Setup interactively." /SD IDOK
    Abort
FunctionEnd

Function VerifyEdition
    Call DetectEditions
    ${If} $RegistrationProblem != ""
    ${OrIf} $CurrentEdition != $RequestedEdition
        SetErrorLevel 1
        MessageBox MB_ICONSTOP|MB_OK "Could not confirm the requested Soap edition. Review Windows Installed Apps before retrying." /SD IDOK
        Abort
    ${EndIf}
FunctionEnd
