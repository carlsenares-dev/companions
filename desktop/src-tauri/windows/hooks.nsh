; Additions to Tauri's NSIS installer (bundle.windows.nsis.installerHooks in tauri.conf.json).
; Tauri's template inserts these macros; PRODUCTNAME, MAINBINARYNAME and $UpdateMode are its own,
; RestartManager_ShutdownFile comes with NSIS (Win\RestartManager.nsh, included by the template).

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

; Uninstalling (not updating): Tauri removes the Start with Windows value from the current
; user's Run key itself. Turning the switch on also writes Task Manager's StartupApproved entry,
; which nothing else removes, so it goes here.
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${PRODUCTNAME}"
  ${EndIf}
!macroend
