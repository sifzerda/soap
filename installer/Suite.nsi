Unicode true
RequestExecutionLevel user
Name "Soap"
OutFile "out\Soap-Setup.exe"
Icon "..\src-tauri\icons\icon.ico"
SetCompress off
ShowInstDetails show
!include "MUI2.nsh"
!include "Sections.nsh"
!include "LogicLib.nsh"

!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_TEXT_TOP "Keep the detected selection to repair, or change components. Selecting both installs one Soap app."
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE ValidateChoices
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TEXT "Setup finished. Open your selected edition from Start."
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "English"

!macro InstallApp APP
    InitPluginsDir
    SetOutPath "$PLUGINSDIR"
    DetailPrint "Installing ${APP}..."
    ClearErrors
    File "out\${APP}-setup.exe"
    IfErrors fail${APP}
    ExecWait '"$PLUGINSDIR\${APP}-setup.exe" /P' $0
    IfErrors fail${APP}
    StrCmp $0 0 done${APP}
    fail${APP}:
    SetErrorLevel 1
    MessageBox MB_ICONSTOP|MB_OK "${APP} setup did not complete. Check Windows Installed Apps before retrying. Close running apps and try again."
    Abort
    done${APP}:
    Delete "$PLUGINSDIR\${APP}-setup.exe"
!macroend

Section "Shield - Security scanner" SEC_SHIELD
SectionEnd
Section /o "Spritz - System cleanup" SEC_SPRITZ
SectionEnd

Section /o "ClamAV for Shield (online)" SEC_CLAM
SectionEnd

!include "ClamAV.nsh"
!include "Maintenance.nsh"

Section "-Install Soap"
    Call CheckEdition
    ${If} ${SectionIsSelected} ${SEC_SHIELD}
    ${AndIf} ${SectionIsSelected} ${SEC_SPRITZ}
        !insertmacro InstallApp Combined
    ${ElseIf} ${SectionIsSelected} ${SEC_SHIELD}
        !insertmacro InstallApp Shield
    ${ElseIf} ${SectionIsSelected} ${SEC_SPRITZ}
        !insertmacro InstallApp Spritz
    ${Else}
        Abort
    ${EndIf}
    Call VerifyEdition
    ${If} ${SectionIsSelected} ${SEC_SHIELD}
    ${AndIf} ${SectionIsSelected} ${SEC_CLAM}
        Call InstallOptionalClam
    ${EndIf}
SectionEnd

Function ValidateChoices
    ${If} ${SectionIsSelected} ${SEC_CLAM}
    ${AndIfNot} ${SectionIsSelected} ${SEC_SHIELD}
        MessageBox MB_ICONEXCLAMATION|MB_OK "Select Shield to install ClamAV or clear the ClamAV option."
        Abort
    ${EndIf}
    ${IfNot} ${SectionIsSelected} ${SEC_SHIELD}
    ${AndIfNot} ${SectionIsSelected} ${SEC_SPRITZ}
        MessageBox MB_ICONEXCLAMATION|MB_OK "Select Shield, Spritz or both."
        Abort
    ${EndIf}
    Call ReviewEdition
FunctionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
!insertmacro MUI_DESCRIPTION_TEXT ${SEC_SHIELD} "Scan for malware and suspicious files, review findings and quarantine supported files."
!insertmacro MUI_DESCRIPTION_TEXT ${SEC_SPRITZ} "Review temporary files, crash reports and caches. Recycle selected items after confirmation."
!insertmacro MUI_DESCRIPTION_TEXT ${SEC_CLAM} "Optional separate ClamAV installation via WinGet. Requires Shield and internet access. Finish configuration in Settings > Detection."
!insertmacro MUI_FUNCTION_DESCRIPTION_END
