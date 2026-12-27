; Additions to Tauri's NSIS installer (bundle.windows.nsis.installerHooks in tauri.conf.json).
; Tauri's template inserts these macros; PRODUCTNAME, MANUPRODUCTKEY, MAINBINARYNAME and $UpdateMode are its own,
; RestartManager_ShutdownFile comes with NSIS (Win\RestartManager.nsh, included by the template).

!include WinVer.nsh

; Tauri includes this file before its WebView2 and app sections. This check also runs in silent setup.
Section "-Windows version"
  ${IfNot} ${AtLeastBuild} 16299
    MessageBox MB_OK|MB_ICONSTOP "Companions needs Windows 10 version 1709 (build 16299) or later. Update Windows before installing Companions." /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
SectionEnd

; Closes a running Companions before its files are replaced or removed, without asking.
; Restart Manager asks it to end the way Windows does at sign-out (it saves its settings) and
; ends it if it doesn't. Tauri's own check that follows then finds nothing running, so it shows
; no "Companions is running" prompt; if closing failed, that check still asks.
!macro CompanionsCloseRunningApp
  !insertmacro RestartManager_ShutdownFile "$INSTDIR\${MAINBINARYNAME}.exe" $0
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro CompanionsCloseRunningApp
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro CompanionsCloseRunningApp
!macroend

; Writes down which language the installer spoke. The uninstaller speaks the same one, and where none is written
; down it asks for one. Tauri's installer writes it when its progress page goes, but a silent installation (/S)
; has no pages.
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "${MANUPRODUCTKEY}" "Installer Language" $LANGUAGE
!macroend

; Uninstalling (not updating): Tauri removes the Start with Windows value from the current
; user's Run key itself. Turning the switch on also writes Task Manager's StartupApproved entry,
; which nothing else removes, so it goes here.
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${PRODUCTNAME}"
  ${EndIf}
!macroend
