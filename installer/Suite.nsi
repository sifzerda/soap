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
!define MUI_COMPONENTSPAGE_TEXT_TOP "Selecting both installs one Soap app. Remove older separate installations first if switching editions."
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
    MessageBox MB_ICONSTOP|MB_OK "${APP} setup did not complete. Previously installed apps were left in place. Close running apps and try again."
    Abort
    done${APP}:
    Delete "$PLUGINSDIR\${APP}-setup.exe"
!macroend

Section "Shield - Security scanner" SEC_SHIELD
SectionEnd
Section /o "Spritz - System cleanup" SEC_SPRITZ
SectionEnd

Section "-Install Soap"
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
SectionEnd

Function ValidateChoices
    ${IfNot} ${SectionIsSelected} ${SEC_SHIELD}
    ${AndIfNot} ${SectionIsSelected} ${SEC_SPRITZ}
        MessageBox MB_ICONEXCLAMATION|MB_OK "Select Shield, Spritz or both."
        Abort
    ${EndIf}
FunctionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
!insertmacro MUI_DESCRIPTION_TEXT ${SEC_SHIELD} "Scan for malware and suspicious files, review findings and quarantine supported files."
!insertmacro MUI_DESCRIPTION_TEXT ${SEC_SPRITZ} "Review temporary files, crash reports and caches. Recycle selected items after confirmation."
!insertmacro MUI_FUNCTION_DESCRIPTION_END
